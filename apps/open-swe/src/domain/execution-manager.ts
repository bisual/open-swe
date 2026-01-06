import { v4 as uuidv4 } from "uuid";
import { createLangGraphClient } from "../utils/langgraph-client.js";
import { createLogger, LogLevel } from "../utils/logger.js";
import { LaravelApiClient } from "../adapters/laravel-api-client.js";
import { executionMonitor } from "./execution-monitor.js";

const logger = createLogger(LogLevel.INFO, "ExecutionManager");

// Graph IDs from langgraph.json
const PLANNER_GRAPH_ID = "planner";
const PROGRAMMER_GRAPH_ID = "programmer";
const REVIEWER_GRAPH_ID = "reviewer";
const MANAGER_GRAPH_ID = "manager";

export interface ExecutionInput {
  project_id: number;
  type: "plan" | "build" | "review" | "debug_and_propose" | "general_conversation" | "product_design";
  laravel_execution_id?: number;
  task_description?: string;
  project_task_ids?: number[];
  project_agentic_plan_id?: number;
  repositories?: Array<{
    owner: string;
    repo: string;
    source_branch: string;
    new_branch_name?: string;
    target_branch?: string;
    github_token: string;
    application_id: number;
  }>;
  reviewed_execution_id?: number;
  metadata?: {
    user_id?: number;
    webhook_url?: string;
    project_phase_epic_id?: number;
  };
}

export interface ExecutionResult {
  execution_id: string;
  thread_id: string;
  run_id: string;
  status: string;
  laravel_execution_id?: number;
}

export class ExecutionManager {
  private laravelClient: LaravelApiClient;

  constructor() {
    this.laravelClient = new LaravelApiClient();
  }

  async createExecution(input: ExecutionInput): Promise<ExecutionResult> {
    const threadId = uuidv4();
    const executionId = `openswe_exec_${threadId}`;

    logger.info("Creating execution", {
      type: input.type,
      threadId,
      laravelExecutionId: input.laravel_execution_id,
    });

    try {
      // Determine which graph to use based on type
      const graphId = this.getGraphIdForType(input.type);

      // Prepare input for LangGraph based on type
      const langGraphInput = await this.prepareLangGraphInput(input);

      // Create LangGraph client
      const client = createLangGraphClient();

      // Create the run in LangGraph
      const run = await client.runs.create(threadId, graphId, {
        input: langGraphInput,
        config: {
          recursion_limit: 400,
          configurable: {
            // Add project-specific config here
            project_id: input.project_id.toString(),
            laravel_execution_id: input.laravel_execution_id?.toString(),
            ...(input.project_task_ids && {
              project_task_ids: input.project_task_ids,
            }),
            ...(input.repositories?.[0]?.github_token && {
              github_token: input.repositories[0].github_token,
            }),
          },
        },
        ifNotExists: "create",
        streamResumable: true,
        streamMode: ["updates", "messages"] as any,
      });

      // Notify Laravel about the execution creation
      try {
        await this.laravelClient.sendEvent({
          project_agentic_execution_id: input.laravel_execution_id!,
          event_type: "task_started",
          event_data: {
            execution_id: executionId,
            thread_id: threadId,
            run_id: run.run_id,
            status: "pending",
          },
        });
      } catch (error) {
        logger.error("Failed to notify Laravel", { error });
        // Don't fail the execution if Laravel notification fails
      }

      // Start monitoring this execution for progress updates
      if (input.laravel_execution_id) {
        executionMonitor.startMonitoring(
          executionId,
          threadId,
          run.run_id,
          input.laravel_execution_id
        );
      }

      return {
        execution_id: executionId,
        thread_id: threadId,
        run_id: run.run_id,
        status: "pending",
        laravel_execution_id: input.laravel_execution_id,
      };
    } catch (error) {
      logger.error("Error creating execution", {
        error: error instanceof Error ? error.message : String(error),
        type: input.type,
      });

      // Notify Laravel about the failure
      if (input.laravel_execution_id) {
        try {
          await this.laravelClient.sendEvent({
            project_agentic_execution_id: input.laravel_execution_id,
            event_type: "task_failed",
            event_data: {
              execution_id: executionId,
              error: error instanceof Error ? error.message : String(error),
            },
          });
        } catch (laravelError) {
          logger.error("Failed to notify Laravel about failure", { error: laravelError });
        }
      }

      throw error;
    }
  }

  async getExecutionStatus(executionId: string): Promise<any> {
    // Extract thread ID from execution ID
    const threadId = executionId.replace("openswe_exec_", "");

    try {
      const client = createLangGraphClient();
      const thread = await client.threads.get(threadId);

      // Get the latest run
      const runs = await client.runs.list(threadId, { limit: 1 });
      const latestRun = runs.runs?.[0];

      return {
        execution_id: executionId,
        thread_id: threadId,
        status: latestRun?.status || "unknown",
        progress: this.calculateProgress(latestRun),
        created_at: thread.created_at,
        updated_at: latestRun?.updated_at || thread.updated_at,
      };
    } catch (error) {
      logger.error("Error getting execution status", {
        error: error instanceof Error ? error.message : String(error),
        executionId,
      });
      throw error;
    }
  }

  async answerClarification(executionId: string, questionId: string, answer: string): Promise<any> {
    const threadId = executionId.replace("openswe_exec_", "");

    try {
      const client = createLangGraphClient();

      // Resume the run with the answer
      // This is a simplified version - in reality, you'd need to handle interrupts properly
      const runs = await client.runs.list(threadId, { limit: 1 });
      const latestRun = runs.runs?.[0];

      if (!latestRun) {
        throw new Error("No run found for execution");
      }

      // Update the thread with the answer
      await client.threads.update(threadId, {
        values: {
          clarification_answer: answer,
          clarification_question_id: questionId,
        },
      });

      return {
        execution_id: executionId,
        status: "resumed",
        message: "Answer received, execution resumed",
      };
    } catch (error) {
      logger.error("Error answering clarification", {
        error: error instanceof Error ? error.message : String(error),
        executionId,
      });
      throw error;
    }
  }

  private getGraphIdForType(type: ExecutionInput["type"]): string {
    switch (type) {
      case "plan":
        return PLANNER_GRAPH_ID;
      case "build":
        return PROGRAMMER_GRAPH_ID;
      case "review":
        return REVIEWER_GRAPH_ID;
      case "debug_and_propose":
      case "general_conversation":
      case "product_design":
        return MANAGER_GRAPH_ID;
      default:
        return MANAGER_GRAPH_ID;
    }
  }

  private async prepareLangGraphInput(input: ExecutionInput): Promise<any> {
    // Load domain context from Laravel
    let domainContext = null;
    try {
      domainContext = await this.laravelClient.getDomainContext(
        input.project_id,
        input.task_description
      );
    } catch (error) {
      logger.warn("Failed to load domain context", { error });
    }

    // Prepare input based on type
    switch (input.type) {
      case "plan":
        return {
          messages: [
            {
              role: "user",
              content: input.task_description || "Generate a plan",
            },
          ],
          targetRepository: input.repositories?.[0]
            ? `${input.repositories[0].owner}/${input.repositories[0].repo}`
            : undefined,
          branchName: input.repositories?.[0]?.new_branch_name,
          domainContext,
          metadata: input.metadata,
        };

      case "build":
        return {
          messages: [
            {
              role: "user",
              content: `Build tasks: ${input.project_task_ids?.join(", ")}`,
            },
          ],
          targetRepository: input.repositories?.[0]
            ? `${input.repositories[0].owner}/${input.repositories[0].repo}`
            : undefined,
          branchName: input.repositories?.[0]?.new_branch_name,
          sourceBranch: input.repositories?.[0]?.source_branch,
          targetBranch: input.repositories?.[0]?.target_branch,
          domainContext,
          projectTaskIds: input.project_task_ids,
          metadata: input.metadata,
        };

      case "review":
        return {
          messages: [
            {
              role: "user",
              content: `Review execution: ${input.reviewed_execution_id}`,
            },
          ],
          reviewedExecutionId: input.reviewed_execution_id,
          domainContext,
          metadata: input.metadata,
        };

      default:
        return {
          messages: [
            {
              role: "user",
              content: input.task_description || "General conversation",
            },
          ],
          domainContext,
          metadata: input.metadata,
        };
    }
  }

  private calculateProgress(run: any): number {
    if (!run) return 0;
    if (run.status === "success") return 100;
    if (run.status === "failure") return 0;
    // This is a simplified calculation - in reality, you'd track actual progress
    return 50;
  }
}

