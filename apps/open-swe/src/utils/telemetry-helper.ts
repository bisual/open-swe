import { ModelTokenData } from "@openswe/shared/open-swe/types";
import { GraphConfig } from "@openswe/shared/open-swe/types";
import { TelemetryService } from "../adapters/telemetry.js";
import { createLogger, LogLevel } from "./logger.js";
import { calculateCostSavings } from "@openswe/shared/caching";

const logger = createLogger(LogLevel.INFO, "TelemetryHelper");

/**
 * Calculate total cost from token data
 */
function calculateCostFromTokenData(
  tokenData: ModelTokenData[],
  model: string
): number {
  // Use the shared cost calculation
  let totalCost = 0;
  for (const data of tokenData) {
    const costSavings = calculateCostSavings({
      cacheCreationInputTokens: data.cacheCreationInputTokens,
      cacheReadInputTokens: data.cacheReadInputTokens,
      inputTokens: data.inputTokens,
      outputTokens: data.outputTokens,
    });
    totalCost += costSavings.totalCost;
  }
  return totalCost;
}

/**
 * Calculate total tokens from token data
 */
function calculateTotalTokens(tokenData: ModelTokenData[]): number {
  let total = 0;
  for (const data of tokenData) {
    total +=
      data.cacheCreationInputTokens +
      data.cacheReadInputTokens +
      data.inputTokens +
      data.outputTokens;
  }
  return total;
}

/**
 * Get Laravel execution ID from config
 */
function getLaravelExecutionId(config: GraphConfig): number | null {
  const laravelExecutionId = config.configurable?.laravel_execution_id;
  if (typeof laravelExecutionId === "string") {
    return parseInt(laravelExecutionId, 10);
  }
  if (typeof laravelExecutionId === "number") {
    return laravelExecutionId;
  }
  return null;
}

/**
 * Get project task IDs from config or state
 */
function getProjectTaskIds(config: GraphConfig): number[] {
  // This should be passed from the execution input
  // For now, return empty array - will be populated from state
  return [];
}

/**
 * Record telemetry after an LLM action
 */
export async function recordTelemetryAfterAction(
  action: string,
  tokenData: ModelTokenData[] | undefined,
  model: string,
  config: GraphConfig,
  startTime: number,
  description?: string,
  projectTaskIds?: number[]
): Promise<void> {
  const laravelExecutionId = getLaravelExecutionId(config);
  if (!laravelExecutionId) {
    logger.debug("No Laravel execution ID, skipping telemetry", { action });
    return;
  }

  if (!tokenData || tokenData.length === 0) {
    logger.debug("No token data, skipping telemetry", { action });
    return;
  }

  const duration = Date.now() - startTime;
  const totalTokens = calculateTotalTokens(tokenData);
  const totalCost = calculateCostFromTokenData(tokenData, model);

  // Allocate cost to tasks if provided
  const taskAllocations = (projectTaskIds || []).map((taskId) => ({
    project_task_id: taskId,
    duration: Math.floor(duration / (projectTaskIds?.length || 1)),
    tokens: Math.floor(totalTokens / (projectTaskIds?.length || 1)),
    cost: totalCost / (projectTaskIds?.length || 1),
    description: description || action,
  }));

  // If no tasks, create a single allocation
  if (taskAllocations.length === 0) {
    taskAllocations.push({
      project_task_id: 0, // Will be handled by Laravel
      duration,
      tokens: totalTokens,
      cost: totalCost,
      description: description || action,
    });
  }

  await TelemetryService.record(laravelExecutionId, {
    action,
    duration,
    tokens: totalTokens,
    model,
    cost: totalCost,
    currency: "USD",
    taskAllocations,
  });
}

