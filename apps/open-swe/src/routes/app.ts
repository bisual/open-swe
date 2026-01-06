import { Hono } from "hono";
import { unifiedWebhookHandler } from "./github/unified-webhook.js";
import { projectAgenticExecutionsRouter } from "../api/project-agentic-executions.js";
import { projectsRouter } from "../api/projects.js";
import { healthRouter } from "../api/health.js";

export const app = new Hono();

app.post("/webhooks/github", unifiedWebhookHandler);

// OpenSWE API endpoints
app.route("/api/project-agentic-executions", projectAgenticExecutionsRouter);
app.route("/api/projects", projectsRouter);
app.route("/api/health", healthRouter);
