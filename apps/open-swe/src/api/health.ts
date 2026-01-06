import { Hono } from "hono";

export const healthRouter = new Hono();

healthRouter.get("/", async (c) => {
  return c.json({
    status: "healthy",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

