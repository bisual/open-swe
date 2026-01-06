import { createLogger, LogLevel } from "../utils/logger.js";

const logger = createLogger(LogLevel.INFO, "Laravel-API-Client");

const LARAVEL_API_URL = process.env.LARAVEL_API_URL || "http://localhost:8000";
const OPENSWE_API_KEY = process.env.OPENSWE_API_KEY || "";

interface DomainContext {
  summary: string;
  constraints: unknown[];
  chunks: unknown[];
}

interface ReviewContext {
  review_standards: string[];
  checklist: string[];
  focus_areas: string[];
  examples: unknown[];
}

export class LaravelApiClient {
  private async request(
    method: string,
    path: string,
    body?: unknown
  ): Promise<Response> {
    const url = `${LARAVEL_API_URL}${path}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENSWE_API_KEY}`,
    };

    const options: RequestInit = {
      method,
      headers,
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    logger.info("Making request to Laravel", { method, path });

    const response = await fetch(url, options);

    if (!response.ok) {
      logger.error("Laravel API request failed", {
        status: response.status,
        path,
      });
      throw new Error(`Laravel API request failed: ${response.statusText}`);
    }

    return response;
  }

  async getDomainContext(
    projectId: number,
    taskDescription?: string,
    limit = 50
  ): Promise<DomainContext> {
    const params = new URLSearchParams({
      limit: limit.toString(),
    });

    if (taskDescription) {
      params.append("task_description", taskDescription);
    }

    const response = await this.request(
      "GET",
      `/api/webhooks/openswe/projects/${projectId}/domain-context?${params.toString()}`
    );

    return response.json();
  }

  async getDomainContextChunks(
    projectId: number,
    filters: { department?: string; source_type?: string } = {},
    limit = 50
  ): Promise<unknown[]> {
    const params = new URLSearchParams({
      limit: limit.toString(),
    });

    if (filters.department) {
      params.append("department", filters.department);
    }

    if (filters.source_type) {
      params.append("source_type", filters.source_type);
    }

    const response = await this.request(
      "GET",
      `/api/webhooks/openswe/projects/${projectId}/domain-context/chunks?${params.toString()}`
    );

    const data = await response.json();
    return data.chunks || [];
  }

  async getReviewContext(
    projectId: number,
    reviewType?: string
  ): Promise<ReviewContext> {
    const params = new URLSearchParams();

    if (reviewType) {
      params.append("review_type", reviewType);
    }

    const response = await this.request(
      "GET",
      `/api/webhooks/openswe/projects/${projectId}/review-context?${params.toString()}`
    );

    return response.json();
  }

  async recordTelemetry(
    executionId: number,
    telemetryData: {
      action: string;
      telemetry: {
        duration: number;
        tokens: number;
        model: string;
        cost: number;
        currency: string;
      };
      task_allocations: Array<{
        project_task_id: number;
        duration: number;
        tokens: number;
        cost: number;
        description: string;
      }>;
    }
  ): Promise<void> {
    await this.request(
      "POST",
      `/api/webhooks/openswe/project-agentic-executions/${executionId}/telemetry`,
      telemetryData
    );
  }

  async sendEvent(
    eventData: {
      project_agentic_execution_id: number;
      event_type: string;
      event_data?: unknown;
      interaction_data?: unknown;
    }
  ): Promise<void> {
    await this.request("POST", "/api/webhooks/openswe/events", eventData);
  }

  async getGithubToken(applicationId: number): Promise<string> {
    const response = await this.request(
      "GET",
      `/api/webhooks/openswe/applications/${applicationId}/github-token`
    );

    const data = await response.json();
    return data.token;
  }

  async sendPlan(
    executionId: number,
    planData: {
      plan_data: {
        steps: Array<{
          title: string;
          description: string;
          order: number;
          needs_design: boolean;
        }>;
      };
      plan_markdown: string;
      version: number;
      constraints?: unknown;
    }
  ): Promise<void> {
    await this.request(
      "POST",
      `/api/webhooks/openswe/project-agentic-executions/${executionId}/plan`,
      planData
    );
  }
}

export const laravelApiClient = new LaravelApiClient();

