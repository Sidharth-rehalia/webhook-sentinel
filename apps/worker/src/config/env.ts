import "dotenv/config";

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  WORKER_POLL_INTERVAL_MS: Number(process.env.WORKER_POLL_INTERVAL_MS ?? 10_000),
  REQUEST_TIMEOUT_MS: Number(process.env.REQUEST_TIMEOUT_MS ?? 8_000),
  MAX_REPLAY_RETRIES: Number(process.env.MAX_REPLAY_RETRIES ?? 3),
};
