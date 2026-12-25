import { Prisma } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";

const SLUG_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeHeaders(headers: Request["headers"]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "string") {
      result[key] = value;
    } else if (Array.isArray(value)) {
      result[key] = value.join(", ");
    }
  }
  return result;
}

function normalizeJsonValue(value: unknown): Prisma.InputJsonValue {
  if (value === undefined || value === null) {
    return {};
  }
  return value as Prisma.InputJsonValue;
}

export interface WebhookCreateInput {
  slug: string;
  sourceIp: string | null;
  method: string;
  headers: Prisma.InputJsonValue;
  query: Prisma.InputJsonValue;
  payload: Prisma.InputJsonValue;
  targetUrl: string | null;
}

export interface WebhookCreatedRecord {
  id: string;
  slug: string;
  receivedAt: Date;
}

type WebhookStore = {
  createEvent: (data: WebhookCreateInput) => Promise<WebhookCreatedRecord>;
};

const defaultStore: WebhookStore = {
  createEvent: (data) =>
    prisma.webhookEvent.create({
      data,
      select: {
        id: true,
        slug: true,
        receivedAt: true,
      },
    }),
};

export function createHooksRouter(store: WebhookStore = defaultStore) {
  const router = Router();

  router.post("/:slug", async (req: Request, res: Response, next: NextFunction) => {
    const { slug } = req.params;
    if (!SLUG_PATTERN.test(slug)) {
      res.status(400).json({
        error: "Invalid webhook slug. Use 1-80 letters, numbers, hyphens, or underscores.",
      });
      return;
    }

    const headerTarget = req.get("x-sentinel-target-url");
    const queryTarget = typeof req.query.targetUrl === "string" ? req.query.targetUrl : undefined;
    const rawTarget = headerTarget ?? queryTarget ?? null;

    if (rawTarget && !isValidHttpUrl(rawTarget)) {
      res.status(400).json({
        error: "Invalid targetUrl. Must be a valid http:// or https:// URL.",
      });
      return;
    }

    const forwardedFor = req.get("x-forwarded-for");
    const sourceIp = forwardedFor
      ? forwardedFor.split(",")[0].trim()
      : req.ip ?? req.socket.remoteAddress ?? null;

    try {
      const event = await store.createEvent({
        slug,
        sourceIp,
        method: req.method,
        headers: normalizeHeaders(req.headers),
        query: normalizeJsonValue(req.query),
        payload: normalizeJsonValue(req.body),
        targetUrl: rawTarget,
      });

      res.status(202).json({
        id: event.id,
        slug: event.slug,
        receivedAt: event.receivedAt,
        message: "Webhook captured",
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const hooksRouter = createHooksRouter();
