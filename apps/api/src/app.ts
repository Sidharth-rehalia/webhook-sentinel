import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { endpointsRouter } from "./routes/endpoints";
import { healthRouter } from "./routes/health";
import { hooksRouter } from "./routes/hooks";
import { checksRouter, overviewRouter } from "./routes/overview";
import { webhooksRouter } from "./routes/webhooks";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));

  app.get("/", (_req: Request, res: Response) => {
    res.json({
      service: "webhook-sentinel-api",
      status: "running",
      environment: env.NODE_ENV,
    });
  });

  app.use("/health", healthRouter);
  app.use("/api/endpoints", endpointsRouter);
  app.use("/api/hooks", hooksRouter);
  app.use("/api/webhooks", webhooksRouter);
  app.use("/api/overview", overviewRouter);
  app.use("/api/checks", checksRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Not Found" });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error("[api] unhandled error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  });

  return app;
}
