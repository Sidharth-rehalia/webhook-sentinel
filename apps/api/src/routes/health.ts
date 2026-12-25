import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";

type HealthChecker = () => Promise<unknown>;

export function createHealthRouter(checkDb: HealthChecker = () => prisma.$queryRaw`SELECT 1`) {
  const router = Router();

  router.get("/", async (_req: Request, res: Response) => {
    const start = Date.now();
    try {
      await checkDb();
      const dbLatencyMs = Date.now() - start;

      res.status(200).json({
        status: "ok",
        database: "connected",
        dbLatencyMs,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Database connectivity check failed";

      res.status(503).json({
        status: "degraded",
        database: "disconnected",
        error: message,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}

export const healthRouter = createHealthRouter();
