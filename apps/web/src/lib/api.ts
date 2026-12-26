import type {
  CheckRecord,
  Endpoint,
  EndpointPayload,
  HealthResponse,
  OverviewData,
  WebhookEvent,
  WebhookReplay,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  details?: Record<string, string[]>;

  constructor(message: string, status: number, details?: Record<string, string[]>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      body?.error ?? `Request failed with HTTP ${response.status}`,
      response.status,
      body?.details
    );
  }

  return body as T;
}

export const api = {
  getHealth: () => request<HealthResponse>("/health"),

  getOverview: (hours = 24) =>
    request<{ data: OverviewData }>(`/api/overview?hours=${hours}`).then((r) => r.data),

  getChecks: (params: { endpointId?: string; limit?: number; hours?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.endpointId) query.set("endpointId", params.endpointId);
    if (params.limit) query.set("limit", String(params.limit));
    if (params.hours) query.set("hours", String(params.hours));
    const qs = query.toString();
    return request<{ data: CheckRecord[] }>(`/api/checks${qs ? `?${qs}` : ""}`).then((r) => r.data);
  },

  getEndpoints: () => request<{ data: Endpoint[] }>("/api/endpoints").then((r) => r.data),

  createEndpoint: (payload: EndpointPayload) =>
    request<{ data: Endpoint }>("/api/endpoints", {
      method: "POST",
      body: JSON.stringify(payload),
    }).then((r) => r.data),

  updateEndpoint: (id: string, payload: Partial<EndpointPayload>) =>
    request<{ data: Endpoint }>(`/api/endpoints/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }).then((r) => r.data),

  deleteEndpoint: (id: string) =>
    request<void>(`/api/endpoints/${id}`, { method: "DELETE" }),

  getWebhooks: (params: { slug?: string; search?: string; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.slug) query.set("slug", params.slug);
    if (params.search) query.set("search", params.search);
    if (params.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return request<{ data: WebhookEvent[] }>(`/api/webhooks${qs ? `?${qs}` : ""}`).then(
      (r) => r.data
    );
  },

  getWebhook: (id: string) =>
    request<{ data: WebhookEvent }>(`/api/webhooks/${id}`).then((r) => r.data),

  replayWebhook: (id: string, body: { targetUrl?: string; timeoutMs?: number } = {}) =>
    request<{ data: WebhookReplay }>(`/api/webhooks/${id}/replay`, {
      method: "POST",
      body: JSON.stringify(body),
    }).then((r) => r.data),
};
