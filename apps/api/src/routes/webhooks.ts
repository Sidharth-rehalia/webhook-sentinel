import { ReplayStatus } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";

const MAX_RESPONSE_BODY_BYTES = 10_000;
const INITIAL_RETRY_DELAY_MS = 30_000;

const STRIPPED_HEADERS = new Set([
  "host",
  "content-length",
  "connection",
  "accept-encoding",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
  "x-sentinel-target-url",
]);

const replaySchema = z.object({
  targetUrl: z
    .string()
    .url("Must be a valid URL")
    .refine((val) => val.startsWith("http://") || val.startsWith("https://"), {
      message: "targetUrl must use http:// or https://",
    })
    .optional(),
  timeoutMs: z.number().int().min(1000).max(30000).default(8000),
});

function buildForwardHeaders(rawHeaders: unknown, eventId: string): Record<string, string> {
  const headers: Record<string, string> = {};

  if (rawHeaders && typeof rawHeaders === "object" && !Array.isArray(rawHeaders)) {
    for (const [key, value] of Object.entries(rawHeaders as Record<string, unknown>)) {
      if (typeof value === "string" && !STRIPPED_HEADERS.has(key.toLowerCase())) {
        headers[key] = value;
      }
    }
  }

  headers["content-type"] = headers["content-type"] ?? "application/json";
  headers["x-webhook-sentinel-replay"] = "true";
  headers["x-webhook-sentinel-event-id"] = eventId;

  return headers;
}

function truncateBody(text: string): string {
  if (text.length <= MAX_RESPONSE_BODY_BYTES) {
    return text;
  }
  return `${text.slice(0, MAX_RESPONSE_BODY_BYTES)}\n... [truncated]`;
}

export function createWebhooksRouter(fetchImpl: typeof fetch = fetch) {
  const router = Router();

  router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const slug = typeof req.query.slug === "string" ? req.query.slug.trim() : undefined;
      const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
      const rawLimit = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 50;

      const events = await prisma.webhookEvent.findMany({
        where: slug ? { slug } : undefined,
        orderBy: { receivedAt: "desc" },
        take: search ? Math.min(limit * 3, 200) : limit,
        include: {
          replays: {
            take: 5,
            orderBy: { replayedAt: "desc" },
          },
        },
      });

      const filtered = search
        ? events
            .filter((event) => {
              const haystack = `${event.slug} ${event.id} ${JSON.stringify(event.payload)}`.toLowerCase();
              return haystack.includes(search);
            })
            .slice(0, limit)
        : events;

      res.json({ data: filtered });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await prisma.webhookEvent.findUnique({
        where: { id: req.params.id },
        include: {
          replays: {
            orderBy: { replayedAt: "desc" },
          },
        },
      });

      if (!event) {
        res.status(404).json({ error: "Webhook event not found" });
        return;
      }

      res.json({ data: event });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/replay", async (req: Request, res: Response, next: NextFunction) => {
    const parsed = replaySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const event = await prisma.webhookEvent.findUnique({
        where: { id: req.params.id },
      });

      if (!event) {
        res.status(404).json({ error: "Webhook event not found" });
        return;
      }

      const targetUrl = parsed.data.targetUrl ?? event.targetUrl;
      if (!targetUrl) {
        res.status(400).json({
          error: "No targetUrl configured for this event. Provide targetUrl in the request body.",
        });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), parsed.data.timeoutMs);
      const start = Date.now();

      let status: ReplayStatus = ReplayStatus.FAILED;
      let responseStatus: number | null = null;
      let responseBody: string | null = null;
      let errorMessage: string | null = null;
      let latencyMs: number;

      try {
        const upstreamRes = await fetchImpl(targetUrl, {
          method: "POST",
          headers: buildForwardHeaders(event.headers, event.id),
          body: JSON.stringify(event.payload),
          signal: controller.signal,
        });

        latencyMs = Date.now() - start;
        responseStatus = upstreamRes.status;
        responseBody = truncateBody(await upstreamRes.text());

        if (upstreamRes.ok) {
          status = ReplayStatus.SUCCESS;
        } else {
          errorMessage = `Target responded with HTTP ${upstreamRes.status}`;
        }
      } catch (err) {
        latencyMs = Date.now() - start;
        if (err instanceof Error && err.name === "AbortError") {
          errorMessage = `Request timed out after ${parsed.data.timeoutMs}ms`;
        } else {
          errorMessage = err instanceof Error ? err.message : "Replay request failed";
        }
      } finally {
        clearTimeout(timeout);
      }

      const replay = await prisma.webhookReplay.create({
        data: {
          webhookEventId: event.id,
          targetUrl,
          status,
          responseStatus,
          responseBody,
          latencyMs,
          errorMessage,
          attemptCount: 1,
          maxAttempts: 3,
          nextRetryAt:
            status === ReplayStatus.FAILED ? new Date(Date.now() + INITIAL_RETRY_DELAY_MS) : null,
        },
      });

      res.status(201).json({ data: replay });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const webhooksRouter = createWebhooksRouter();
