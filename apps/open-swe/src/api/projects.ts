import { Hono } from "hono";
import { createLogger, LogLevel } from "../utils/logger.js";
import { ExecutionManager } from "../domain/execution-manager.js";

const logger = createLogger(LogLevel.INFO, "Projects-API");

export const projectsRouter = new Hono();

const executionManager = new ExecutionManager();

projectsRouter.post("/:id/agentic-conversation", async (c) => {
  try {
    const projectId = parseInt(c.req.param("id"), 10);
    const body = await c.req.json();
    logger.info("Starting agentic conversation", { projectId, question: body.question });

    // Create a general conversation execution
    const result = await executionManager.createExecution({
      project_id: projectId,
      type: "general_conversation",
      task_description: body.question,
      metadata: body.metadata,
      laravel_execution_id: body.laravel_execution_id,
    });

    // The agent's response will be sent via events to Laravel
    // For now, return the execution details
    // Laravel will receive the agent's response through the event stream
    return c.json({
      execution_id: result.execution_id,
      thread_id: result.thread_id,
      laravel_execution_id: result.laravel_execution_id || null,
      status: result.status,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error("Error in conversation", { error });
    return c.json(
      {
        error: "Failed to process conversation",
        message: error instanceof Error ? error.message : String(error),
      },
      500
    );
  }
});

