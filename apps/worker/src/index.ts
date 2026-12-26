import { env } from "./config/env";
import { runDueHealthChecks } from "./jobs/healthCheckRunner";
import { processDueWebhookRetries } from "./jobs/webhookRetryRunner";
import { prisma } from "./lib/prisma";

let timer: NodeJS.Timeout | undefined;
let isShuttingDown = false;
let isTickRunning = false;

async function tick() {
  if (isTickRunning || isShuttingDown) return;
  isTickRunning = true;

  try {
    await runDueHealthChecks();
    await processDueWebhookRetries();
  } catch (err) {
    console.error("[worker] tick failed:", err);
  } finally {
    isTickRunning = false;
  }
}

async function start() {
  await prisma.$connect();
  console.log(
    `[worker] started (env=${env.NODE_ENV}, pollIntervalMs=${env.WORKER_POLL_INTERVAL_MS}, timeoutMs=${env.REQUEST_TIMEOUT_MS})`
  );

  await tick();
  timer = setInterval(() => {
    void tick();
  }, env.WORKER_POLL_INTERVAL_MS);
}

async function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[worker] received ${signal}, shutting down...`);

  if (timer) clearInterval(timer);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

void start().catch((err) => {
  console.error("[worker] failed to start:", err);
  process.exit(1);
});
