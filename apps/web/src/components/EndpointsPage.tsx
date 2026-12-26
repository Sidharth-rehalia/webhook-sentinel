import {
  AlertTriangle,
  ExternalLink,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Endpoint, EndpointPayload } from "../types/api";
import { EndpointModal } from "./EndpointModal";
import { StatusBadge } from "./StatusBadge";

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Never";
  const diffSec = Math.max(Math.floor((Date.now() - new Date(iso).getTime()) / 1000), 0);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function EndpointsPage() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState<Endpoint | null>(null);

  const loadEndpoints = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      const data = await api.getEndpoints();
      setEndpoints(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load monitored endpoints");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadEndpoints(false);
  }, [loadEndpoints]);

  const handleToggleActive = async (endpoint: Endpoint) => {
    try {
      setBusyId(endpoint.id);
      const updated = await api.updateEndpoint(endpoint.id, { isActive: !endpoint.isActive });
      setEndpoints((prev) =>
        prev.map((item) => (item.id === endpoint.id ? { ...item, ...updated } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update endpoint");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (endpoint: Endpoint) => {
    if (!window.confirm(`Delete "${endpoint.name}" and all its check history?`)) return;
    try {
      setBusyId(endpoint.id);
      await api.deleteEndpoint(endpoint.id);
      setEndpoints((prev) => prev.filter((item) => item.id !== endpoint.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete endpoint");
    } finally {
      setBusyId(null);
    }
  };

  const handleSave = async (payload: EndpointPayload, existingId?: string) => {
    if (existingId) {
      const updated = await api.updateEndpoint(existingId, payload);
      setEndpoints((prev) =>
        prev.map((item) => (item.id === existingId ? { ...item, ...updated } : item))
      );
    } else {
      const created = await api.createEndpoint(payload);
      setEndpoints((prev) => [created, ...prev]);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-400">
            {endpoints.length} monitored endpoint{endpoints.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadEndpoints(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingEndpoint(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Endpoint
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadEndpoints(false)}
            className="rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        {loading && endpoints.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-800/60" />
            ))}
          </div>
        ) : endpoints.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No endpoints configured yet. Add one via the API or the upcoming create modal.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Endpoint</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Last Check</th>
                  <th className="px-4 py-3 font-medium">Schedule</th>
                  <th className="px-4 py-3 font-medium">Checked</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {endpoints.map((ep) => {
                  const latestCheck = ep.checks?.[0];
                  const openIncidents = ep._count?.incidents ?? 0;
                  const isBusy = busyId === ep.id;

                  return (
                    <tr key={ep.id} className="transition-colors hover:bg-slate-800/35">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-white">{ep.name}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-300">
                            {ep.method}
                          </span>
                        </div>
                        <a
                          href={ep.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 inline-flex max-w-xs items-center gap-1 truncate text-xs text-slate-400 hover:text-emerald-300"
                        >
                          <span className="truncate">{ep.url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={ep.status} />
                          {openIncidents > 0 && (
                            <span
                              title={`${openIncidents} open incident(s)`}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {openIncidents}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-slate-300">
                        {latestCheck ? (
                          <div className="flex flex-col">
                            <span
                              className={
                                latestCheck.success ? "text-emerald-300" : "text-rose-300"
                              }
                            >
                              {latestCheck.statusCode ?? "ERR"}
                            </span>
                            <span className="text-slate-400">{latestCheck.latencyMs} ms</span>
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-300">
                        <div>Every {ep.intervalSeconds}s</div>
                        <div className="text-slate-500">Expect {ep.expectedStatus}</div>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {formatRelativeTime(ep.lastCheckedAt)}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingEndpoint(ep);
                              setModalOpen(true);
                            }}
                            title="Edit endpoint"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-300 disabled:opacity-50"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(ep)}
                            title={ep.isActive ? "Pause monitoring" : "Resume monitoring"}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-amber-300 disabled:opacity-50"
                          >
                            {ep.isActive ? (
                              <Pause className="h-4 w-4" />
                            ) : (
                              <Play className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(ep)}
                            title="Delete endpoint"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-400 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EndpointModal
        open={modalOpen}
        initialEndpoint={editingEndpoint}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
