import { Hono } from "hono";
import { createLogger, LogLevel } from "../utils/logger.js";
import { ExecutionManager } from "../domain/execution-manager.js";

const logger = createLogger(LogLevel.INFO, "ProjectAgenticExecutions-API");

export const projectAgenticExecutionsRouter = new Hono();

const executionManager = new ExecutionManager();

projectAgenticExecutionsRouter.post("/", async (c) => {
  try {
    const body = await c.req.json();
    logger.info("Creating project agentic execution", { type: body.type });

    const result = await executionManager.createExecution({
      project_id: body.project_id,
      type: body.type,
      laravel_execution_id: body.laravel_execution_id,
      task_description: body.task_description,
      project_task_ids: body.project_task_ids,
      project_agentic_plan_id: body.project_agentic_plan_id,
      repositories: body.repositories,
      reviewed_execution_id: body.reviewed_execution_id,
      metadata: body.metadata,
    });

    return c.json({
      execution_id: result.execution_id,
      laravel_execution_id: result.laravel_execution_id || null,
      status: result.status,
      type: body.type,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error("Error creating execution", { error });
    return c.json(
      {
        error: "Failed to create execution",
        message: error instanceof Error ? error.message : String(error),
      },
      500
    );
  }
});

projectAgenticExecutionsRouter.get("/:id", async (c) => {
  try {
    const id = c.req.param("id");
    logger.info("Getting execution status", { id });

    const status = await executionManager.getExecutionStatus(id);

    return c.json({
      execution_id: id,
      status: status.status,
      progress: status.progress,
      created_at: status.created_at,
      updated_at: status.updated_at,
    });
  } catch (error) {
    logger.error("Error getting execution", { error });
    return c.json(
      {
        error: "Failed to get execution",
        message: error instanceof Error ? error.message : String(error),
      },
      500
    );
  }
});

projectAgenticExecutionsRouter.post("/:id/answer", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json();
    logger.info("Answering clarification", { id, question_id: body.question_id });

    const result = await executionManager.answerClarification(
      id,
      body.question_id || "user_message",
      body.answer
    );

    return c.json(result);
  } catch (error) {
    logger.error("Error answering", { error });
    return c.json(
      {
        error: "Failed to process answer",
        message: error instanceof Error ? error.message : String(error),
      },
      500
    );
  }
});

projectAgenticExecutionsRouter.get("/:id/reviews", async (c) => {
  try {
    const id = c.req.param("id");
    logger.info("Getting reviews", { id });

    // TODO: Implement reviews retrieval

    return c.json({
      execution_id: id,
      reviews: [],
    });
  } catch (error) {
    logger.error("Error getting reviews", { error });
    return c.json({ error: "Failed to get reviews" }, 500);
  }
});

