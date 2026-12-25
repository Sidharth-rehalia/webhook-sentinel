import { EndpointStatus, IncidentStatus, ReplayStatus } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";

function parseWindowHours(raw: unknown): number {
  const num = Number(raw ?? 24);
  if (!Number.isFinite(num)) return 24;
  return Math.min(Math.max(Math.trunc(num), 1), 168);
}

function parseLimit(raw: unknown, fallback = 50, max = 200): number {
  const num = Number(raw ?? fallback);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(Math.max(Math.trunc(num), 1), max);
}

function buildLatencySeries(
  checks: Array<{ checkedAt: Date; latencyMs: number; success: boolean }>
) {
  const buckets = new Map<
    string,
    { timestamp: string; label: string; totalLatency: number; count: number; successCount: number; failureCount: number }
  >();

  for (const check of checks) {
    // Group into 5-minute buckets for a smooth Recharts trend line
    const bucketMs = Math.floor(check.checkedAt.getTime() / (5 * 60_000)) * (5 * 60_000);
    const key = String(bucketMs);
    const existing = buckets.get(key);

    if (existing) {
      existing.totalLatency += check.latencyMs;
      existing.count += 1;
      if (check.success) existing.successCount += 1;
      else existing.failureCount += 1;
    } else {
      const date = new Date(bucketMs);
      buckets.set(key, {
        timestamp: date.toISOString(),
        label: date.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }),
        totalLatency: check.latencyMs,
        count: 1,
        successCount: check.success ? 1 : 0,
        failureCount: check.success ? 0 : 1,
      });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((b) => ({
      timestamp: b.timestamp,
      label: b.label,
      avgLatencyMs: Math.round(b.totalLatency / b.count),
      successCount: b.successCount,
      failureCount: b.failureCount,
    }));
}

export const overviewRouter = Router();

overviewRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const hours = parseWindowHours(req.query.hours);
    const since = new Date(Date.now() - hours * 60 * 60_000);

    const [
      statusCounts,
      openIncidents,
      recentIncidents,
      checks,
      totalWebhooks,
      totalReplays,
      failedReplays,
    ] = await Promise.all([
      prisma.endpoint.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.incident.count({
        where: { status: IncidentStatus.OPEN },
      }),
      prisma.incident.findMany({
        take: 5,
        orderBy: { startedAt: "desc" },
        include: {
          endpoint: {
            select: { id: true, name: true, url: true, status: true },
          },
        },
      }),
      prisma.check.findMany({
        where: { checkedAt: { gte: since } },
        orderBy: { checkedAt: "asc" },
        select: { checkedAt: true, latencyMs: true, success: true },
      }),
      prisma.webhookEvent.count({
        where: { receivedAt: { gte: since } },
      }),
      prisma.webhookReplay.count({
        where: { replayedAt: { gte: since } },
      }),
      prisma.webhookReplay.count({
        where: { replayedAt: { gte: since }, status: ReplayStatus.FAILED },
      }),
    ]);

    const counts: Record<EndpointStatus, number> = {
      UP: 0,
      DOWN: 0,
      UNKNOWN: 0,
      PAUSED: 0,
    };
    for (const row of statusCounts) {
      counts[row.status] = row._count._all;
    }

    const totalEndpoints = counts.UP + counts.DOWN + counts.UNKNOWN + counts.PAUSED;
    const totalChecks = checks.length;
    const successfulChecks = checks.filter((c) => c.success).length;
    const avgLatencyMs =
      totalChecks > 0
        ? Math.round(checks.reduce((sum, c) => sum + c.latencyMs, 0) / totalChecks)
        : 0;
    const uptimePercentage =
      totalChecks > 0 ? Number(((successfulChecks / totalChecks) * 100).toFixed(2)) : 100;

    res.json({
      data: {
        windowHours: hours,
        endpoints: {
          total: totalEndpoints,
          up: counts.UP,
          down: counts.DOWN,
          paused: counts.PAUSED,
          unknown: counts.UNKNOWN,
        },
        checks: {
          total: totalChecks,
          uptimePercentage,
          avgLatencyMs,
        },
        incidents: {
          open: openIncidents,
          recent: recentIncidents,
        },
        webhooks: {
          received: totalWebhooks,
          replays: totalReplays,
          failedReplays,
        },
        latencySeries: buildLatencySeries(checks),
      },
    });
  } catch (err) {
    next(err);
  }
});

export const checksRouter = Router();

checksRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const endpointId =
      typeof req.query.endpointId === "string" && req.query.endpointId.trim()
        ? req.query.endpointId.trim()
        : undefined;
    const limit = parseLimit(req.query.limit, 50, 200);
    const hasHours = req.query.hours !== undefined;
    const since = hasHours
      ? new Date(Date.now() - parseWindowHours(req.query.hours) * 60 * 60_000)
      : undefined;

    const checks = await prisma.check.findMany({
      where: {
        ...(endpointId ? { endpointId } : {}),
        ...(since ? { checkedAt: { gte: since } } : {}),
      },
      orderBy: { checkedAt: "desc" },
      take: limit,
      include: {
        endpoint: {
          select: { id: true, name: true, url: true },
        },
      },
    });

    res.json({ data: checks });
  } catch (err) {
    next(err);
  }
});
