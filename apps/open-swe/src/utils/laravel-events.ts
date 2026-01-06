import { GraphConfig } from "@openswe/shared/open-swe/types";
import { laravelApiClient } from "../adapters/laravel-api-client.js";
import { createLogger, LogLevel } from "./logger.js";

const logger = createLogger(LogLevel.INFO, "LaravelEvents");

/**
 * Extract laravel_execution_id from graph config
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
 * Send event to Laravel if laravel_execution_id is available
 */
export async function sendLaravelEvent(
  config: GraphConfig,
  eventType: string,
  eventData?: unknown
): Promise<void> {
  const laravelExecutionId = getLaravelExecutionId(config);
  if (!laravelExecutionId) {
    return; // Not a Laravel-managed execution
  }

  try {
    await laravelApiClient.sendEvent({
      project_agentic_execution_id: laravelExecutionId,
      event_type: eventType,
      event_data: eventData,
    });
    logger.info("Sent event to Laravel", { eventType, laravelExecutionId });
  } catch (error) {
    logger.error("Failed to send event to Laravel", {
      error,
      eventType,
      laravelExecutionId,
    });
    // Don't throw - event failures shouldn't break execution
  }
}

/**
 * Send agent message to Laravel for real-time frontend updates
 */
export async function sendAgentMessage(
  config: GraphConfig,
  message: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  await sendLaravelEvent(config, "agent_message", {
    message,
    metadata: metadata || {},
  });
}

