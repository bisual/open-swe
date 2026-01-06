import { createLogger, LogLevel } from "../utils/logger.js";
import { laravelApiClient } from "../adapters/laravel-api-client.js";

const logger = createLogger(LogLevel.INFO, "Review-Context-Loader");

export interface ReviewContext {
  review_standards: string[];
  checklist: string[];
  focus_areas: string[];
  examples: unknown[];
}

export class ReviewContextLoader {
  static async loadReviewContext(
    projectId: number,
    reviewType?: string
  ): Promise<ReviewContext> {
    try {
      logger.info("Loading review context", { projectId, reviewType });

      const context = await laravelApiClient.getReviewContext(
        projectId,
        reviewType
      );

      logger.info("Review context loaded", { projectId });

      return context;
    } catch (error) {
      logger.error("Failed to load review context", { error, projectId });
      // Return empty context on error
      return {
        review_standards: [],
        checklist: [],
        focus_areas: [],
        examples: [],
      };
    }
  }
}

