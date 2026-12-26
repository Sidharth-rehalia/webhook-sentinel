import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Server,
  Webhook,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../lib/api";
import type { OverviewData } from "../types/api";

const WINDOWS = [
  { label: "1h", hours: 1 },
  { label: "6h", hours: 6 },
  { label: "24h", hours: 24 },
  { label: "7d", hours: 168 },
];

export function OverviewPage() {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);
        const overview = await api.getOverview(hours);
        setData(overview);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard overview");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hours]
  );

  useEffect(() => {
    void loadOverview(false);
    const interval = window.setInterval(() => void loadOverview(true), 30_000);
    return () => window.clearInterval(interval);
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60"
            />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1">
          {WINDOWS.map((win) => (
            <button
              key={win.hours}
              type="button"
              onClick={() => setHours(win.hours)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                hours === win.hours
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:text-slate-100"
              }`}
            >
              {win.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadOverview(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadOverview(false)}
            className="rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {data && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Uptime ({hours}h)
                </span>
                <Activity className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums text-white">
                {data.checks.uptimePercentage.toFixed(2)}%
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {data.checks.total} checks recorded
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Avg Latency
                </span>
                <Clock className="h-4 w-4 text-sky-400" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums text-white">
                {data.checks.avgLatencyMs}
                <span className="ml-1 text-base font-normal text-slate-400">ms</span>
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Mean response time
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Endpoints Up
                </span>
                <Server className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums text-white">
                {data.endpoints.up}
                <span className="ml-1 text-base font-normal text-slate-400">
                  / {data.endpoints.total}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {data.endpoints.down > 0 ? (
                  <span className="text-rose-400">{data.endpoints.down} down</span>
                ) : (
                  <span className="text-emerald-400">All active healthy</span>
                )}
                {data.endpoints.paused > 0 ? ` · ${data.endpoints.paused} paused` : ""}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Open Incidents
                </span>
                <AlertTriangle
                  className={`h-4 w-4 ${
                    data.incidents.open > 0 ? "text-rose-400" : "text-emerald-400"
                  }`}
                />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums text-white">
                {data.incidents.open}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                <Webhook className="h-3.5 w-3.5 text-amber-400" />
                {data.webhooks.received} webhooks · {data.webhooks.replays} replays
              </p>
            </div>
          </div>

          {/* Latency Chart */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Latency Trend</h2>
                <p className="text-xs text-slate-400">
                  Average response time grouped in 5-minute buckets
                </p>
              </div>
              {data.webhooks.failedReplays > 0 && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                  {data.webhooks.failedReplays} failed replay(s)
                </span>
              )}
            </div>

            {data.latencySeries.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-800 text-sm text-slate-400">
                No check history available for this window yet.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.latencySeries}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#64748b"
                      tick={{ fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                      unit="ms"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                        color: "#f1f5f9",
                      }}
                      formatter={(value: number) => [`${value} ms`, "Avg Latency"]}
                      labelFormatter={(label: string) => `Time: ${label}`}
                    />
                    <Area
                      type="monotone"
                      dataKey="avgLatencyMs"
                      stroke="#10b981"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#latencyFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Recent Incidents */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="text-sm font-semibold text-white">Recent Incidents</h2>
            <p className="text-xs text-slate-400">
              Automatically opened after 2 consecutive failures and resolved on recovery
            </p>

            {data.incidents.recent.length === 0 ? (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-950/50 p-4 text-sm text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                No incidents recorded yet.
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-800/80">
                {data.incidents.recent.map((incident) => {
                  const isOpen = incident.status === "OPEN";
                  return (
                    <div
                      key={incident.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              isOpen
                                ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30"
                                : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                            }`}
                          >
                            {incident.status}
                          </span>
                          <span className="truncate text-sm font-medium text-white">
                            {incident.endpoint?.name ?? incident.endpointId}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-400">
                          {incident.reason ?? "Consecutive health check failures"}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-500">
                        {new Date(incident.startedAt).toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
