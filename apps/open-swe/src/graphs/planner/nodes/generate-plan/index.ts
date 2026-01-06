import { v4 as uuidv4 } from "uuid";
import { isAIMessage, ToolMessage } from "@langchain/core/messages";
import { createSessionPlanToolFields } from "../../../../tools/index.js";
import { GraphConfig } from "@openswe/shared/open-swe/types";
import {
  loadModel,
  supportsParallelToolCallsParam,
} from "../../../../utils/llms/index.js";
import { LLMTask } from "@openswe/shared/open-swe/llm-task";
import {
  PlannerGraphState,
  PlannerGraphUpdate,
} from "@openswe/shared/open-swe/planner/types";
import { formatUserRequestPrompt } from "../../../../utils/user-request.js";
import {
  formatFollowupMessagePrompt,
  isFollowupRequest,
} from "../../utils/followup.js";
import { stopSandbox } from "../../../../utils/sandbox.js";
import { z } from "zod";
import { formatCustomRulesPrompt } from "../../../../utils/custom-rules.js";
import { getScratchpad } from "../../utils/scratchpad-notes.js";
import {
  SCRATCHPAD_PROMPT,
  SYSTEM_PROMPT,
  CUSTOM_FRAMEWORK_PROMPT,
} from "./prompt.js";
import { shouldUseCustomFramework } from "../../../../utils/should-use-custom-framework.js";
import { DO_NOT_RENDER_ID_PREFIX } from "@openswe/shared/constants";
import { filterMessagesWithoutContent } from "../../../../utils/message/content.js";
import { getModelManager } from "../../../../utils/llms/model-manager.js";
import { trackCachePerformance } from "../../../../utils/caching.js";
import { isLocalMode } from "@openswe/shared/open-swe/local-mode";
import { laravelApiClient } from "../../../../adapters/laravel-api-client.js";
import { createLogger, LogLevel } from "../../../../utils/logger.js";

const logger = createLogger(LogLevel.INFO, "GeneratePlan");
import { laravelApiClient } from "../../../../adapters/laravel-api-client.js";
import { createLogger, LogLevel } from "../../../../utils/logger.js";

const logger = createLogger(LogLevel.INFO, "GeneratePlan");

function formatSystemPrompt(
  state: PlannerGraphState,
  config: GraphConfig,
): string {
  // It's a followup if there's more than one human message.
  const isFollowup = isFollowupRequest(state.taskPlan, state.proposedPlan);
  const scratchpad = getScratchpad(state.messages)
    .map((n) => `- ${n}`)
    .join("\n");
  return SYSTEM_PROMPT.replace(
    "{FOLLOWUP_MESSAGE_PROMPT}",
    isFollowup
      ? "\n" +
          formatFollowupMessagePrompt(state.taskPlan, state.proposedPlan) +
          "\n\n"
      : "",
  )
    .replace("{USER_REQUEST_PROMPT}", formatUserRequestPrompt(state.messages))
    .replaceAll("{CUSTOM_RULES}", formatCustomRulesPrompt(state.customRules))
    .replaceAll(
      "{SCRATCHPAD}",
      scratchpad.length
        ? SCRATCHPAD_PROMPT.replace("{SCRATCHPAD}", scratchpad)
        : "",
    )
    .replace(
      "{ADDITIONAL_INSTRUCTIONS}",
      shouldUseCustomFramework(config) ? CUSTOM_FRAMEWORK_PROMPT : "",
    );
}

export async function generatePlan(
  state: PlannerGraphState,
  config: GraphConfig,
): Promise<PlannerGraphUpdate> {
  const model = await loadModel(config, LLMTask.PLANNER);
  const modelManager = getModelManager();
  const modelName = modelManager.getModelNameForTask(config, LLMTask.PLANNER);
  const modelSupportsParallelToolCallsParam = supportsParallelToolCallsParam(
    config,
    LLMTask.PLANNER,
  );
  const sessionPlanTool = createSessionPlanToolFields();
  const modelWithTools = model.bindTools([sessionPlanTool], {
    tool_choice: sessionPlanTool.name,
    ...(modelSupportsParallelToolCallsParam
      ? {
          parallel_tool_calls: false,
        }
      : {}),
  });

  let optionalToolMessage: ToolMessage | undefined;
  const lastMessage = state.messages[state.messages.length - 1];
  if (isAIMessage(lastMessage) && lastMessage.tool_calls?.[0]) {
    const lastMessageToolCall = lastMessage.tool_calls?.[0];
    optionalToolMessage = new ToolMessage({
      id: uuidv4(),
      tool_call_id: lastMessageToolCall.id ?? "",
      name: lastMessageToolCall.name,
      content: "Tool call not executed. Max actions reached.",
    });
  }

  const inputMessages = filterMessagesWithoutContent([
    ...state.messages,
    ...(optionalToolMessage ? [optionalToolMessage] : []),
  ]);
  if (!inputMessages.length) {
    throw new Error("No messages to process.");
  }

  const response = await modelWithTools
    .withConfig({ tags: ["nostream"] })
    .invoke([
      {
        role: "system",
        content: formatSystemPrompt(state, config),
      },
      ...inputMessages,
    ]);

  // Filter out empty plans
  response.tool_calls = response.tool_calls?.map((tc) => {
    if (tc.id === sessionPlanTool.name) {
      return {
        ...tc,
        args: {
          ...tc.args,
          plan: (tc.args as z.infer<typeof sessionPlanTool.schema>).plan.filter(
            (p) => p.length > 0,
          ),
        },
      };
    }
    return tc;
  });

  const toolCall = response.tool_calls?.[0];
  if (!toolCall) {
    throw new Error("Failed to generate plan");
  }

  let newSessionId: string | undefined;
  if (state.sandboxSessionId && !isLocalMode(config)) {
    // Stop before returning, as the next step will be to interrupt the graph.
    newSessionId = await stopSandbox(state.sandboxSessionId);
  }

  const proposedPlanArgs = toolCall.args as z.infer<
    typeof sessionPlanTool.schema
  >;

  // Helper function to detect if a plan step needs design
  const detectNeedsDesign = (planItem: string[]): boolean => {
    const designKeywords = [
      'design',
      'ui',
      'ux',
      'interface',
      'mockup',
      'wireframe',
      'prototype',
      'visual',
      'layout',
      'diseño',
      'interfaz',
      'mockup',
      'wireframe',
      'prototipo',
      'visual',
    ];
    const planText = planItem.join(" ").toLowerCase();
    return designKeywords.some(keyword => planText.includes(keyword));
  };

  // Send plan to Laravel if laravel_execution_id is available
  const laravelExecutionId = config.configurable?.laravel_execution_id;
  if (laravelExecutionId && typeof laravelExecutionId === "string") {
    try {
      const planSteps = proposedPlanArgs.plan.map((planItem, index) => ({
        title: planItem[0] || `Step ${index + 1}`,
        description: planItem.join("\n"),
        order: index + 1,
        needs_design: detectNeedsDesign(planItem),
      }));

      // Get existing plan version or start at 1
      const existingVersion = state.proposedPlan?.length ? 1 : 1; // Simplified - should track version properly

      await laravelApiClient.sendPlan(parseInt(laravelExecutionId, 10), {
        plan_data: {
          steps: planSteps,
        },
        plan_markdown: proposedPlanArgs.plan
          .map((item, idx) => `${idx + 1}. ${item.join("\n")}`)
          .join("\n\n"),
        version: existingVersion,
        constraints: state.customRules ? { custom_rules: state.customRules } : undefined,
      });

      logger.info("Plan sent to Laravel", {
        laravelExecutionId,
        stepsCount: planSteps.length,
      });
    } catch (error) {
      logger.error("Failed to send plan to Laravel", { error });
      // Don't fail the plan generation if Laravel notification fails
    }
  }

  const toolResponse = new ToolMessage({
    id: `${DO_NOT_RENDER_ID_PREFIX}${uuidv4()}`,
    tool_call_id: toolCall.id ?? "",
    content: "Successfully saved plan.",
    name: sessionPlanTool.name,
  });

  return {
    messages: [response, toolResponse],
    proposedPlanTitle: proposedPlanArgs.title,
    proposedPlan: proposedPlanArgs.plan,
    ...(newSessionId && { sandboxSessionId: newSessionId }),
    tokenData: trackCachePerformance(response, modelName),
  };
}
