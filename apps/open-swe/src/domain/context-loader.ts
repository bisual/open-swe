import { createLogger, LogLevel } from "../utils/logger.js";
import { laravelApiClient } from "../adapters/laravel-api-client.js";

const logger = createLogger(LogLevel.INFO, "Context-Loader");

export interface DomainContext {
  summary: string;
  constraints: unknown[];
  chunks: unknown[];
}

export class ContextLoader {
  static async loadDomainContext(
    projectId: number,
    taskDescription?: string
  ): Promise<DomainContext> {
    try {
      logger.info("Loading domain context", { projectId, taskDescription });

      const context = await laravelApiClient.getDomainContext(
        projectId,
        taskDescription
      );

      logger.info("Domain context loaded", {
        projectId,
        chunksCount: context.chunks.length,
      });

      return context;
    } catch (error) {
      logger.error("Failed to load domain context", { error, projectId });
      // Return empty context on error
      return {
        summary: "",
        constraints: [],
        chunks: [],
      };
    }
  }
}

