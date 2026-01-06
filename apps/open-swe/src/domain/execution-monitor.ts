import { createLangGraphClient } from "../utils/langgraph-client.js";
import { createLogger, LogLevel } from "../utils/logger.js";
import { LaravelApiClient } from "../adapters/laravel-api-client.js";

const logger = createLogger(LogLevel.INFO, "ExecutionMonitor");

interface ExecutionStatus {
  execution_id: string;
  thread_id: string;
  run_id: string;
  status: string;
  progress: number;
  last_status?: string;
}

export class ExecutionMonitor {
  private laravelClient: LaravelApiClient;
  private monitoredExecutions: Map<string, ExecutionStatus> = new Map();
  private pollingInterval: NodeJS.Timeout | null = null;
  private readonly POLLING_INTERVAL_MS = 5000; // Poll every 5 seconds

  constructor() {
    this.laravelClient = new LaravelApiClient();
  }

  /**
   * Start monitoring an execution
   */
  startMonitoring(executionId: string, threadId: string, runId: string, laravelExecutionId: number): void {
    this.monitoredExecutions.set(executionId, {
      execution_id: executionId,
      thread_id: threadId,
      run_id: runId,
      status: "pending",
      progress: 0,
      last_status: "pending",
    });

    // Start polling if not already started
    if (!this.pollingInterval) {
      this.startPolling();
    }

    logger.info("Started monitoring execution", {
      executionId,
      threadId,
      laravelExecutionId,
    });
  }

  /**
   * Stop monitoring an execution
   */
  stopMonitoring(executionId: string): void {
    this.monitoredExecutions.delete(executionId);

    // Stop polling if no executions are being monitored
    if (this.monitoredExecutions.size === 0 && this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
      logger.info("Stopped polling - no active executions");
    }
  }

  /**
   * Start polling for execution status updates
   */
  private startPolling(): void {
    this.pollingInterval = setInterval(async () => {
      await this.checkAllExecutions();
    }, this.POLLING_INTERVAL_MS);

    logger.info("Started execution polling", {
      interval: this.POLLING_INTERVAL_MS,
    });
  }

  /**
   * Check all monitored executions for status changes
   */
  private async checkAllExecutions(): Promise<void> {
    const executions = Array.from(this.monitoredExecutions.entries());

    for (const [executionId, executionStatus] of executions) {
      try {
        await this.checkExecutionStatus(executionId, executionStatus);
      } catch (error) {
        logger.error("Error checking execution status", {
          executionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /**
   * Check a single execution's status and send events if changed
   */
  private async checkExecutionStatus(
    executionId: string,
    currentStatus: ExecutionStatus
  ): Promise<void> {
    const client = createLangGraphClient();
    const thread = await client.threads.get(currentStatus.thread_id);
    const runs = await client.runs.list(currentStatus.thread_id, { limit: 1 });
    const latestRun = runs.runs?.[0];

    if (!latestRun) {
      return;
    }

    const newStatus = latestRun.status;
    const newProgress = this.calculateProgress(latestRun);

    // Check if status changed
    if (newStatus !== currentStatus.status || newProgress !== currentStatus.progress) {
      logger.info("Execution status changed", {
        executionId,
        oldStatus: currentStatus.status,
        newStatus,
        oldProgress: currentStatus.progress,
        newProgress,
      });

      // Update stored status
      currentStatus.status = newStatus;
      currentStatus.progress = newProgress;
      currentStatus.last_status = currentStatus.status;

      // Extract laravel_execution_id from config if available
      const laravelExecutionId = this.extractLaravelExecutionId(latestRun.config);

      if (laravelExecutionId) {
        // Send progress event
        await this.sendProgressEvent(laravelExecutionId, {
          status: newStatus,
          progress: newProgress,
          execution_id: executionId,
          thread_id: currentStatus.thread_id,
          run_id: latestRun.run_id,
        });

        // Send completion event if finished
        if (newStatus === "success" || newStatus === "failure") {
          await this.sendCompletionEvent(laravelExecutionId, {
            status: newStatus,
            execution_id: executionId,
            error: newStatus === "failure" ? latestRun.error : undefined,
          });

          // Stop monitoring completed executions
          this.stopMonitoring(executionId);
        }
      }
    }
  }

  /**
   * Calculate progress percentage based on run status
   */
  private calculateProgress(run: any): number {
    if (!run) return 0;
    if (run.status === "success") return 100;
    if (run.status === "failure") return 0;
    if (run.status === "pending") return 0;
    if (run.status === "running") return 50; // Simplified - could be more sophisticated
    return 0;
  }

  /**
   * Extract laravel_execution_id from run config
   */
  private extractLaravelExecutionId(config: any): number | null {
    const laravelExecutionId = config?.configurable?.laravel_execution_id;
    if (typeof laravelExecutionId === "string") {
      return parseInt(laravelExecutionId, 10);
    }
    if (typeof laravelExecutionId === "number") {
      return laravelExecutionId;
    }
    return null;
  }

  /**
   * Send progress event to Laravel
   */
  private async sendProgressEvent(
    laravelExecutionId: number,
    data: {
      status: string;
      progress: number;
      execution_id: string;
      thread_id: string;
      run_id: string;
    }
  ): Promise<void> {
    try {
      await this.laravelClient.sendEvent({
        project_agentic_execution_id: laravelExecutionId,
        event_type: "task_progress",
        event_data: data,
      });
    } catch (error) {
      logger.error("Failed to send progress event", { error, laravelExecutionId });
    }
  }

  /**
   * Send completion event to Laravel
   */
  private async sendCompletionEvent(
    laravelExecutionId: number,
    data: {
      status: string;
      execution_id: string;
      error?: string;
    }
  ): Promise<void> {
    try {
      const eventType = data.status === "success" ? "task_completed" : "task_failed";
      await this.laravelClient.sendEvent({
        project_agentic_execution_id: laravelExecutionId,
        event_type: eventType,
        event_data: data,
      });
    } catch (error) {
      logger.error("Failed to send completion event", { error, laravelExecutionId });
    }
  }
}

// Singleton instance
export const executionMonitor = new ExecutionMonitor();

