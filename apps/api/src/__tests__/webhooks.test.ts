import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindUnique = vi.fn();
const mockReplayCreate = vi.fn();

vi.mock("../lib/prisma", () => ({
  prisma: {
    webhookEvent: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    webhookReplay: {
      create: (...args: unknown[]) => mockReplayCreate(...args),
    },
  },
}));

import { createWebhooksRouter } from "../routes/webhooks";

const sampleEvent = {
  id: "wh_sample_1",
  slug: "github-push",
  headers: {
    host: "localhost:4000",
    "content-type": "application/json",
    "x-github-event": "push",
  },
  payload: { ref: "refs/heads/main" },
  targetUrl: "https://example.com/default-target",
};

describe("POST /api/webhooks/:id/replay", () => {
  beforeEach(() => {
    mockFindUnique.mockReset();
    mockReplayCreate.mockReset();
  });

  it("replays to override URL, strips hop-by-hop headers, and logs SUCCESS", async () => {
    mockFindUnique.mockResolvedValue(sampleEvent);
    mockReplayCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "rep_1",
      ...data,
    }));

    const mockFetch = vi.fn().mockResolvedValue(
      new Response('{"received":true}', { status: 200 })
    );

    const app = express();
    app.use(express.json());
    app.use("/api/webhooks", createWebhooksRouter(mockFetch as unknown as typeof fetch));

    const res = await request(app)
      .post("/api/webhooks/wh_sample_1/replay")
      .send({ targetUrl: "https://override.example.com/hook" });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("SUCCESS");
    expect(res.body.data.responseStatus).toBe(200);
    expect(res.body.data.nextRetryAt).toBeNull();

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe("https://override.example.com/hook");
    expect(calledInit.headers).not.toHaveProperty("host");
    expect(calledInit.headers["x-webhook-sentinel-replay"]).toBe("true");
    expect(calledInit.headers["x-webhook-sentinel-event-id"]).toBe("wh_sample_1");
  });

  it("logs FAILED and schedules nextRetryAt on non-2xx upstream response", async () => {
    mockFindUnique.mockResolvedValue(sampleEvent);
    mockReplayCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "rep_2",
      ...data,
    }));

    const mockFetch = vi.fn().mockResolvedValue(new Response("boom", { status: 502 }));

    const app = express();
    app.use(express.json());
    app.use("/api/webhooks", createWebhooksRouter(mockFetch as unknown as typeof fetch));

    const res = await request(app).post("/api/webhooks/wh_sample_1/replay").send({});

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("FAILED");
    expect(res.body.data.responseStatus).toBe(502);
    expect(res.body.data.nextRetryAt).toBeTruthy();
  });

  it("returns 404 when webhook event does not exist", async () => {
    mockFindUnique.mockResolvedValue(null);
    const mockFetch = vi.fn();

    const app = express();
    app.use(express.json());
    app.use("/api/webhooks", createWebhooksRouter(mockFetch as unknown as typeof fetch));

    const res = await request(app).post("/api/webhooks/missing/replay").send({});

    expect(res.status).toBe(404);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when neither override nor stored targetUrl is available", async () => {
    mockFindUnique.mockResolvedValue({ ...sampleEvent, targetUrl: null });
    const mockFetch = vi.fn();

    const app = express();
    app.use(express.json());
    app.use("/api/webhooks", createWebhooksRouter(mockFetch as unknown as typeof fetch));

    const res = await request(app).post("/api/webhooks/wh_sample_1/replay").send({});

    expect(res.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
