import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createHooksRouter } from "../routes/hooks";

describe("POST /api/hooks/:slug", () => {
  it("captures a valid webhook and returns 202 Accepted", async () => {
    const createEvent = vi.fn().mockResolvedValue({
      id: "wh_test_1",
      slug: "stripe-billing",
      receivedAt: new Date("2026-12-27T00:00:00.000Z"),
    });

    const app = express();
    app.use(express.json());
    app.use("/api/hooks", createHooksRouter({ createEvent }));

    const res = await request(app)
      .post("/api/hooks/stripe-billing")
      .set("x-sentinel-target-url", "https://example.com/hook")
      .set("x-forwarded-for", "203.0.113.10, 10.0.0.1")
      .send({ type: "invoice.paid", amount: 4900 });

    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({
      id: "wh_test_1",
      slug: "stripe-billing",
      message: "Webhook captured",
    });

    expect(createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "stripe-billing",
        sourceIp: "203.0.113.10",
        targetUrl: "https://example.com/hook",
        payload: { type: "invoice.paid", amount: 4900 },
      })
    );
  });

  it("rejects invalid targetUrl headers with 400", async () => {
    const createEvent = vi.fn();
    const app = express();
    app.use(express.json());
    app.use("/api/hooks", createHooksRouter({ createEvent }));

    const res = await request(app)
      .post("/api/hooks/stripe-billing")
      .set("x-sentinel-target-url", "ftp://invalid.example.com")
      .send({ ok: true });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/targetUrl/i);
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("rejects invalid slug characters with 400", async () => {
    const createEvent = vi.fn();
    const app = express();
    app.use(express.json());
    app.use("/api/hooks", createHooksRouter({ createEvent }));

    const res = await request(app).post("/api/hooks/bad!slug").send({ ok: true });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/slug/i);
    expect(createEvent).not.toHaveBeenCalled();
  });
});
