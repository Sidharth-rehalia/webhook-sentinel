import { EndpointStatus, HttpMethod, IncidentStatus, PrismaClient, ReplayStatus } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("[seed] seeding Webhook Sentinel sample data...");

  const now = Date.now();

  const endpointSeeds = [
    {
      id: "ep_github_status",
      name: "GitHub API Status",
      url: "https://api.github.com/zen",
      method: HttpMethod.GET,
      expectedStatus: 200,
      intervalSeconds: 60,
      timeoutMs: 8000,
      isActive: true,
      status: EndpointStatus.UP,
      consecutiveFailures: 0,
      lastCheckedAt: new Date(now - 30_000),
    },
    {
      id: "ep_jsonplaceholder",
      name: "JSONPlaceholder Posts API",
      url: "https://jsonplaceholder.typicode.com/posts/1",
      method: HttpMethod.GET,
      expectedStatus: 200,
      intervalSeconds: 60,
      timeoutMs: 8000,
      isActive: true,
      status: EndpointStatus.UP,
      consecutiveFailures: 0,
      lastCheckedAt: new Date(now - 45_000),
    },
    {
      id: "ep_httpbin_ok",
      name: "HTTPBin Health Check",
      url: "https://httpbin.org/status/200",
      method: HttpMethod.GET,
      expectedStatus: 200,
      intervalSeconds: 120,
      timeoutMs: 8000,
      isActive: true,
      status: EndpointStatus.UP,
      consecutiveFailures: 0,
      lastCheckedAt: new Date(now - 60_000),
    },
    {
      id: "ep_httpbin_degraded",
      name: "Payments Sandbox (Simulated Down)",
      url: "https://httpbin.org/status/503",
      method: HttpMethod.GET,
      expectedStatus: 200,
      intervalSeconds: 60,
      timeoutMs: 8000,
      isActive: true,
      status: EndpointStatus.DOWN,
      consecutiveFailures: 3,
      lastCheckedAt: new Date(now - 20_000),
    },
  ];

  for (const endpoint of endpointSeeds) {
    await prisma.endpoint.upsert({
      where: { id: endpoint.id },
      update: {},
      create: endpoint,
    });
  }

  const existingChecks = await prisma.check.count();
  if (existingChecks === 0) {
    const checkRows = [
      // Healthy latency series across the last hour
      ...Array.from({ length: 12 }, (_, i) => ({
        endpointId: "ep_github_status",
        statusCode: 200,
        latencyMs: 110 + (i % 4) * 18,
        success: true,
        checkedAt: new Date(now - (12 - i) * 5 * 60_000),
      })),
      ...Array.from({ length: 12 }, (_, i) => ({
        endpointId: "ep_jsonplaceholder",
        statusCode: 200,
        latencyMs: 165 + (i % 5) * 24,
        success: true,
        checkedAt: new Date(now - (12 - i) * 5 * 60_000),
      })),
      ...Array.from({ length: 12 }, (_, i) => ({
        endpointId: "ep_httpbin_ok",
        statusCode: 200,
        latencyMs: 220 + (i % 3) * 35,
        success: true,
        checkedAt: new Date(now - (12 - i) * 5 * 60_000),
      })),
      // Failing checks for simulated incident
      {
        endpointId: "ep_httpbin_degraded",
        statusCode: 503,
        latencyMs: 310,
        success: false,
        errorMessage: "Expected status 200, received 503",
        checkedAt: new Date(now - 3 * 60_000),
      },
      {
        endpointId: "ep_httpbin_degraded",
        statusCode: 503,
        latencyMs: 295,
        success: false,
        errorMessage: "Expected status 200, received 503",
        checkedAt: new Date(now - 2 * 60_000),
      },
      {
        endpointId: "ep_httpbin_degraded",
        statusCode: 503,
        latencyMs: 328,
        success: false,
        errorMessage: "Expected status 200, received 503",
        checkedAt: new Date(now - 60_000),
      },
    ];

    await prisma.check.createMany({ data: checkRows });
  }

  await prisma.incident.upsert({
    where: { id: "inc_payments_sandbox_1" },
    update: {},
    create: {
      id: "inc_payments_sandbox_1",
      endpointId: "ep_httpbin_degraded",
      status: IncidentStatus.OPEN,
      reason: "Expected status 200, received 503 (3 consecutive failures)",
      startedAt: new Date(now - 2 * 60_000),
    },
  });

  await prisma.webhookEvent.upsert({
    where: { id: "wh_stripe_sample_1" },
    update: {},
    create: {
      id: "wh_stripe_sample_1",
      slug: "stripe-billing",
      sourceIp: "54.187.205.235",
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Stripe/1.0 (+https://stripe.com/docs/webhooks)",
        "stripe-signature": "t=1735000000,v1=sample_signature",
      },
      query: {},
      payload: {
        id: "evt_1SampleInvoicePaid",
        type: "invoice.paid",
        data: {
          object: {
            customer: "cus_sample_001",
            amount_paid: 4900,
            currency: "usd",
            status: "paid",
          },
        },
      },
      targetUrl: "https://httpbin.org/post",
      receivedAt: new Date(now - 10 * 60_000),
    },
  });

  await prisma.webhookEvent.upsert({
    where: { id: "wh_github_sample_1" },
    update: {},
    create: {
      id: "wh_github_sample_1",
      slug: "github-push",
      sourceIp: "140.82.115.42",
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "push",
        "x-github-delivery": "00000000-0000-0000-0000-000000000001",
      },
      query: {},
      payload: {
        ref: "refs/heads/main",
        repository: { full_name: "acme/webhook-sentinel" },
        pusher: { name: "octocat" },
        commits: [{ id: "abc1234", message: "chore: update healthcheck config" }],
      },
      targetUrl: "https://httpbin.org/post",
      receivedAt: new Date(now - 4 * 60_000),
    },
  });

  await prisma.webhookReplay.upsert({
    where: { id: "rep_stripe_sample_1" },
    update: {},
    create: {
      id: "rep_stripe_sample_1",
      webhookEventId: "wh_stripe_sample_1",
      targetUrl: "https://httpbin.org/post",
      status: ReplayStatus.SUCCESS,
      responseStatus: 200,
      responseBody: '{"ok":true}',
      latencyMs: 184,
      attemptCount: 1,
      maxAttempts: 3,
      replayedAt: new Date(now - 8 * 60_000),
    },
  });

  console.log("[seed] done.");
}

main()
  .catch((err) => {
    console.error("[seed] failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
