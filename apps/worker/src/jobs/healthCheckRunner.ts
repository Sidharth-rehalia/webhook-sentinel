import { EndpointStatus, type Endpoint } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { syncEndpointIncident } from "./incidentManager";

export interface HttpCheckResult {
  statusCode: number | null;
  latencyMs: number;
  success: boolean;
  errorMessage: string | null;
}

export function isEndpointDue(
  endpoint: Pick<Endpoint, "isActive" | "lastCheckedAt" | "intervalSeconds">,
  nowMs = Date.now()
): boolean {
  if (!endpoint.isActive) return false;
  if (!endpoint.lastCheckedAt) return true;
  return nowMs - endpoint.lastCheckedAt.getTime() >= endpoint.intervalSeconds * 1000;
}

function normalizeHeaders(raw: unknown): Record<string, string> {
  const headers: Record<string, string> = {
    "user-agent": "WebhookSentinel/1.0",
  };

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value === "string") {
        headers[key] = value;
      }
    }
  }

  return headers;
}

export async function executeHttpCheck(
  endpoint: Pick<Endpoint, "url" | "method" | "headers" | "expectedStatus" | "timeoutMs">,
  defaultTimeoutMs = env.REQUEST_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch
): Promise<HttpCheckResult> {
  const timeoutMs = endpoint.timeoutMs > 0 ? endpoint.timeoutMs : defaultTimeoutMs;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();

  try {
    const response = await fetchImpl(endpoint.url, {
      method: endpoint.method,
      headers: normalizeHeaders(endpoint.headers),
      redirect: "follow",
      signal: controller.signal,
    });

    const latencyMs = Date.now() - start;
    const statusCode = response.status;
    const success = statusCode === endpoint.expectedStatus;

    // Drain/cancel body to avoid keeping sockets open in Node's undici pool
    await response.body?.cancel().catch(() => undefined);

    return {
      statusCode,
      latencyMs,
      success,
      errorMessage: success
        ? null
        : `Expected status ${endpoint.expectedStatus}, received ${statusCode}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const errorMessage =
      err instanceof Error && err.name === "AbortError"
        ? `Request timed out after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : "Health check request failed";

    return {
      statusCode: null,
      latencyMs,
      success: false,
      errorMessage,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runDueHealthChecks(now = new Date()): Promise<{
  checked: number;
  succeeded: number;
  failed: number;
}> {
  const activeEndpoints = await prisma.endpoint.findMany({
    where: { isActive: true },
  });

  const dueEndpoints = activeEndpoints.filter((ep) => isEndpointDue(ep, now.getTime()));
  if (dueEndpoints.length === 0) {
    return { checked: 0, succeeded: 0, failed: 0 };
  }

  let succeeded = 0;
  let failed = 0;

  await Promise.allSettled(
    dueEndpoints.map(async (endpoint) => {
      const result = await executeHttpCheck(endpoint);
      const consecutiveFailures = result.success ? 0 : endpoint.consecutiveFailures + 1;
      const nextStatus = result.success ? EndpointStatus.UP : EndpointStatus.DOWN;

      await prisma.$transaction([
        prisma.check.create({
          data: {
            endpointId: endpoint.id,
            statusCode: result.statusCode,
            latencyMs: result.latencyMs,
            success: result.success,
            errorMessage: result.errorMessage,
            checkedAt: now,
          },
        }),
        prisma.endpoint.update({
          where: { id: endpoint.id },
          data: {
            status: nextStatus,
            consecutiveFailures,
            lastCheckedAt: now,
          },
        }),
      ]);

      await syncEndpointIncident({
        endpointId: endpoint.id,
        endpointName: endpoint.name,
        success: result.success,
        consecutiveFailures,
        errorMessage: result.errorMessage,
        now,
      });

      if (result.success) {
        succeeded += 1;
      } else {
        failed += 1;
      }

      console.log(
        `[health-check] ${endpoint.name} (${endpoint.method} ${endpoint.url}) -> ${
          result.success ? "UP" : "DOWN"
        } status=${result.statusCode ?? "ERR"} latency=${result.latencyMs}ms${
          result.errorMessage ? ` error="${result.errorMessage}"` : ""
        }`
      );
    })
  );

  console.log(
    `[health-check] checked ${dueEndpoints.length} endpoint(s): ${succeeded} up, ${failed} down`
  );

  return { checked: dueEndpoints.length, succeeded, failed };
}
