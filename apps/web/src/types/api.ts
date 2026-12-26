export type EndpointStatus = "UP" | "DOWN" | "UNKNOWN" | "PAUSED";
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
export type IncidentStatus = "OPEN" | "RESOLVED";
export type ReplayStatus = "PENDING" | "SUCCESS" | "FAILED";

export interface HealthResponse {
  status: "ok" | "degraded";
  database: "connected" | "disconnected";
  dbLatencyMs?: number;
  uptimeSeconds: number;
  timestamp: string;
  error?: string;
}

export interface CheckRecord {
  id: string;
  endpointId: string;
  statusCode: number | null;
  latencyMs: number;
  success: boolean;
  errorMessage: string | null;
  checkedAt: string;
  endpoint?: {
    id: string;
    name: string;
    url: string;
  };
}

export interface IncidentRecord {
  id: string;
  endpointId: string;
  status: IncidentStatus;
  reason: string | null;
  startedAt: string;
  resolvedAt: string | null;
  endpoint?: {
    id: string;
    name: string;
    url: string;
    status: EndpointStatus;
  };
}

export interface Endpoint {
  id: string;
  name: string;
  url: string;
  method: HttpMethod;
  headers: Record<string, string> | null;
  expectedStatus: number;
  intervalSeconds: number;
  timeoutMs: number;
  isActive: boolean;
  status: EndpointStatus;
  consecutiveFailures: number;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
  checks?: CheckRecord[];
  _count?: {
    incidents: number;
  };
}

export interface EndpointPayload {
  name: string;
  url: string;
  method: HttpMethod;
  headers?: Record<string, string> | null;
  expectedStatus: number;
  intervalSeconds: number;
  timeoutMs: number;
  isActive: boolean;
}

export interface WebhookReplay {
  id: string;
  webhookEventId: string;
  targetUrl: string;
  status: ReplayStatus;
  responseStatus: number | null;
  responseBody: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  replayedAt: string;
  updatedAt: string;
}

export interface WebhookEvent {
  id: string;
  slug: string;
  sourceIp: string | null;
  method: string;
  headers: Record<string, string>;
  query: Record<string, unknown> | null;
  payload: unknown;
  targetUrl: string | null;
  receivedAt: string;
  replays: WebhookReplay[];
}

export interface LatencyPoint {
  timestamp: string;
  label: string;
  avgLatencyMs: number;
  successCount: number;
  failureCount: number;
}

export interface OverviewData {
  windowHours: number;
  endpoints: {
    total: number;
    up: number;
    down: number;
    paused: number;
    unknown: number;
  };
  checks: {
    total: number;
    uptimePercentage: number;
    avgLatencyMs: number;
  };
  incidents: {
    open: number;
    recent: IncidentRecord[];
  };
  webhooks: {
    received: number;
    replays: number;
    failedReplays: number;
  };
  latencySeries: LatencyPoint[];
}
