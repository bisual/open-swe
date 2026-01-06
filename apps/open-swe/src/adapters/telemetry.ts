import { createLogger, LogLevel } from "../utils/logger.js";
import { laravelApiClient } from "./laravel-api-client.js";

const logger = createLogger(LogLevel.INFO, "Telemetry");

interface TelemetryData {
  action: string;
  duration: number;
  tokens: number;
  model: string;
  cost: number;
  currency: string;
  taskAllocations: Array<{
    project_task_id: number;
    duration: number;
    tokens: number;
    cost: number;
    description: string;
  }>;
}

export class TelemetryService {
  static async record(
    executionId: number,
    data: TelemetryData
  ): Promise<void> {
    try {
      logger.info("Recording telemetry", { executionId, action: data.action });

      await laravelApiClient.recordTelemetry(executionId, {
        action: data.action,
        telemetry: {
          duration: data.duration,
          tokens: data.tokens,
          model: data.model,
          cost: data.cost,
          currency: data.currency,
        },
        task_allocations: data.taskAllocations,
      });

      logger.info("Telemetry recorded successfully", { executionId });
    } catch (error) {
      logger.error("Failed to record telemetry", { error, executionId });
      // Don't throw - telemetry failures shouldn't break execution
    }
  }
}

