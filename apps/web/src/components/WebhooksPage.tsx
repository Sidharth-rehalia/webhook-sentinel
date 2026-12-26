import { Code2, RefreshCw, RotateCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import type { WebhookEvent, WebhookReplay } from "../types/api";
import { ReplayControl } from "./ReplayControl";
import { StatusBadge } from "./StatusBadge";
import { WebhookDrawer } from "./WebhookDrawer";

function formatPayloadPreview(payload: unknown): string {
  try {
    const str = JSON.stringify(payload);
    return str.length > 72 ? `${str.slice(0, 72)}...` : str;
  } catch {
    return "{}";
  }
}

export function WebhooksPage() {
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<WebhookEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [quickReplayingId, setQuickReplayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const loadWebhooks = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);
        const data = await api.getWebhooks({
          search: debouncedSearch || undefined,
          limit: 50,
        });
        setEvents(data);
        setSelectedEvent((prev) =>
          prev ? data.find((item) => item.id === prev.id) ?? prev : null
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load webhook events");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch]
  );

  useEffect(() => {
    void loadWebhooks(false);
  }, [loadWebhooks]);

  const handleReplayComplete = useCallback((eventId: string, replay: WebhookReplay) => {
    setEvents((prev) =>
      prev.map((item) =>
        item.id === eventId ? { ...item, replays: [replay, ...item.replays] } : item
      )
    );
    setSelectedEvent((prev) =>
      prev && prev.id === eventId ? { ...prev, replays: [replay, ...prev.replays] } : prev
    );
  }, []);

  const handleQuickReplay = async (event: WebhookEvent) => {
    if (!event.targetUrl) {
      setSelectedEvent(event);
      return;
    }
    try {
      setQuickReplayingId(event.id);
      setError(null);
      const replay = await api.replayWebhook(event.id);
      handleReplayComplete(event.id, replay);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to replay webhook");
    } finally {
      setQuickReplayingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by slug, event ID, or JSON payload..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-slate-500 sm:inline">
            POST <code className="text-slate-300">/api/hooks/:slug</code>
          </span>
          <button
            type="button"
            onClick={() => void loadWebhooks(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadWebhooks(false)}
            className="rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        {loading && events.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-800/60" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            {debouncedSearch
              ? `No webhooks matched "${debouncedSearch}".`
              : "No webhook events captured yet. Send a POST request to /api/hooks/demo."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Slug</th>
                  <th className="px-4 py-3 font-medium">Payload Preview</th>
                  <th className="px-4 py-3 font-medium">Latest Replay</th>
                  <th className="px-4 py-3 font-medium">Received</th>
                  <th className="px-5 py-3 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {events.map((event) => {
                  const latestReplay = event.replays[0];
                  return (
                    <tr
                      key={event.id}
                      onClick={() => setSelectedEvent(event)}
                      className="cursor-pointer transition-colors hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                            {event.method}
                          </span>
                          <span className="font-medium text-white">{event.slug}</span>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">{event.id}</p>
                      </td>

                      <td className="px-4 py-3.5">
                        <code className="block max-w-sm truncate rounded bg-slate-950/70 px-2 py-1 font-mono text-xs text-slate-300">
                          {formatPayloadPreview(event.payload)}
                        </code>
                      </td>

                      <td className="px-4 py-3.5">
                        {latestReplay ? (
                          <div className="flex items-center gap-2">
                            <StatusBadge status={latestReplay.status} />
                            {latestReplay.latencyMs !== null && (
                              <span className="font-mono text-xs text-slate-400">
                                {latestReplay.latencyMs}ms
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Not replayed</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {new Date(event.receivedAt).toLocaleString()}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={quickReplayingId === event.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleQuickReplay(event);
                            }}
                            title={
                              event.targetUrl
                                ? `Quick replay to ${event.targetUrl}`
                                : "Set target URL to replay"
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-60"
                          >
                            <RotateCw
                              className={`h-3.5 w-3.5 ${
                                quickReplayingId === event.id ? "animate-spin" : ""
                              }`}
                            />
                            Replay
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEvent(event);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            View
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

      <WebhookDrawer
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        replaySlot={
          selectedEvent ? (
            <ReplayControl event={selectedEvent} onReplayComplete={handleReplayComplete} />
          ) : undefined
        }
      />
    </div>
  );
}
