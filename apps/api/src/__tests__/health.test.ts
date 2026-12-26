import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createHealthRouter } from "../routes/health";

function buildApp(checkDb: () => Promise<unknown>) {
  const app = express();
  app.use("/health", createHealthRouter(checkDb));
  return app;
}

describe("GET /health", () => {
  it("returns 200 and connected status when postgres responds", async () => {
    const checkDb = vi.fn().mockResolvedValue([{ "?column?": 1 }]);
    const app = buildApp(checkDb);

    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
    expect(typeof res.body.dbLatencyMs).toBe("number");
    expect(typeof res.body.uptimeSeconds).toBe("number");
    expect(checkDb).toHaveBeenCalledTimes(1);
  });

  it("returns 503 and degraded status when postgres check fails", async () => {
    const checkDb = vi.fn().mockRejectedValue(new Error("Connection refused"));
    const app = buildApp(checkDb);

    const res = await request(app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.database).toBe("disconnected");
    expect(res.body.error).toBe("Connection refused");
  });
});
