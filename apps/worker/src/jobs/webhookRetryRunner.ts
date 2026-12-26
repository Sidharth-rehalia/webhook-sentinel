import { ReplayStatus } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";

const BASE_BACKOFF_MS = 30_000;
const MAX_BACKOFF_MS = 15 * 60_000;
const MAX_RESPONSE_BODY_BYTES = 10_000;
const BATCH_SIZE = 25;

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

export function calculateBackoffMs(attemptCount: number, baseDelayMs = BASE_BACKOFF_MS): number {
  const exponent = Math.max(attemptCount - 1, 0);
  return Math.min(baseDelayMs * 2 ** exponent, MAX_BACKOFF_MS);
}

function buildForwardHeaders(
  rawHeaders: unknown,
  eventId: string,
  attempt: number
): Record<string, string> {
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
  headers["x-webhook-sentinel-attempt"] = String(attempt);

  return headers;
}

function truncateBody(text: string): string {
  if (text.length <= MAX_RESPONSE_BODY_BYTES) return text;
  return `${text.slice(0, MAX_RESPONSE_BODY_BYTES)}\n... [truncated]`;
}

export async function processDueWebhookRetries(
  now = new Date(),
  fetchImpl: typeof fetch = fetch
): Promise<{ processed: number; succeeded: number; failed: number; exhausted: number }> {
  const candidates = await prisma.webhookReplay.findMany({
    where: {
      status: ReplayStatus.FAILED,
      nextRetryAt: { lte: now },
    },
    include: {
      webhookEvent: true,
    },
    orderBy: { nextRetryAt: "asc" },
    take: BATCH_SIZE,
  });

  const dueReplays = candidates.filter(
    (replay) => replay.attemptCount < Math.min(replay.maxAttempts, env.MAX_REPLAY_RETRIES)
  );

  if (dueReplays.length === 0) {
    return { processed: 0, succeeded: 0, failed: 0, exhausted: 0 };
  }

  let succeeded = 0;
  let failed = 0;
  let exhausted = 0;

  for (const replay of dueReplays) {
    const nextAttempt = replay.attemptCount + 1;
    const maxAttempts = Math.min(replay.maxAttempts, env.MAX_REPLAY_RETRIES);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), env.REQUEST_TIMEOUT_MS);
    const start = Date.now();

    let status: ReplayStatus = ReplayStatus.FAILED;
    let responseStatus: number | null = null;
    let responseBody: string | null = null;
    let errorMessage: string | null = null;
    let latencyMs = 0;

    try {
      const response = await fetchImpl(replay.targetUrl, {
        method: "POST",
        headers: buildForwardHeaders(
          replay.webhookEvent.headers,
          replay.webhookEvent.id,
          nextAttempt
        ),
        body: JSON.stringify(replay.webhookEvent.payload),
        signal: controller.signal,
      });

      latencyMs = Date.now() - start;
      responseStatus = response.status;
      responseBody = truncateBody(await response.text());

      if (response.ok) {
        status = ReplayStatus.SUCCESS;
      } else {
        errorMessage = `Target responded with HTTP ${response.status}`;
      }
    } catch (err) {
      latencyMs = Date.now() - start;
      errorMessage =
        err instanceof Error && err.name === "AbortError"
          ? `Request timed out after ${env.REQUEST_TIMEOUT_MS}ms`
          : err instanceof Error
            ? err.message
            : "Replay retry failed";
    } finally {
      clearTimeout(timeout);
    }

    const hasRetriesRemaining = status === ReplayStatus.FAILED && nextAttempt < maxAttempts;
    const nextRetryAt = hasRetriesRemaining
      ? new Date(now.getTime() + calculateBackoffMs(nextAttempt))
      : null;

    await prisma.webhookReplay.update({
      where: { id: replay.id },
      data: {
        status,
        responseStatus,
        responseBody,
        latencyMs,
        errorMessage,
        attemptCount: nextAttempt,
        nextRetryAt,
        replayedAt: now,
      },
    });

    if (status === ReplayStatus.SUCCESS) {
      succeeded += 1;
      console.log(
        `[replay-retry] SUCCESS replay=${replay.id} attempt=${nextAttempt}/${maxAttempts} latency=${latencyMs}ms`
      );
    } else if (hasRetriesRemaining) {
      failed += 1;
      console.warn(
        `[replay-retry] FAILED replay=${replay.id} attempt=${nextAttempt}/${maxAttempts} nextRetryAt=${nextRetryAt?.toISOString()} error="${errorMessage}"`
      );
    } else {
      exhausted += 1;
      console.error(
        `[replay-retry] EXHAUSTED replay=${replay.id} after ${nextAttempt} attempts error="${errorMessage}"`
      );
    }
  }

  return { processed: dueReplays.length, succeeded, failed, exhausted };
}
