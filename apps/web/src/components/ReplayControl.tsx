import { RotateCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import type { WebhookEvent, WebhookReplay } from "../types/api";
import { StatusBadge } from "./StatusBadge";

interface ReplayControlProps {
  event: WebhookEvent;
  onReplayComplete: (eventId: string, replay: WebhookReplay) => void;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function ReplayControl({ event, onReplayComplete }: ReplayControlProps) {
  const [targetUrl, setTargetUrl] = useState(event.targetUrl ?? "");
  const [replaying, setReplaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<WebhookReplay | null>(null);

  useEffect(() => {
    setTargetUrl(event.targetUrl ?? "");
    setError(null);
    setLastResult(null);
  }, [event.id, event.targetUrl]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastResult(null);

    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setError("Enter a target URL to replay this webhook to.");
      return;
    }
    if (!isValidHttpUrl(trimmed)) {
      setError("Target URL must be a valid http:// or https:// URL.");
      return;
    }

    try {
      setReplaying(true);
      const replay = await api.replayWebhook(event.id, { targetUrl: trimmed });
      setLastResult(replay);
      onReplayComplete(event.id, replay);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to replay webhook");
    } finally {
      setReplaying(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
      <div className="flex items-center justify-between">
        <label
          htmlFor={`replay-url-${event.id}`}
          className="text-xs font-medium uppercase tracking-wide text-slate-400"
        >
          Replay Target URL
        </label>
        {event.targetUrl && targetUrl !== event.targetUrl && (
          <button
            type="button"
            onClick={() => setTargetUrl(event.targetUrl ?? "")}
            className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
          >
            Reset to default
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={`replay-url-${event.id}`}
          type="url"
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
          placeholder="https://httpbin.org/post"
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={replaying}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
        >
          <RotateCw className={`h-3.5 w-3.5 ${replaying ? "animate-spin" : ""}`} />
          {replaying ? "Replaying..." : "Replay"}
        </button>
      </div>

      {error && (
        <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
          {error}
        </p>
      )}

      {lastResult && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <StatusBadge status={lastResult.status} />
            {lastResult.responseStatus !== null && (
              <span className="font-mono text-slate-300">HTTP {lastResult.responseStatus}</span>
            )}
            {lastResult.latencyMs !== null && (
              <span className="font-mono text-slate-400">{lastResult.latencyMs} ms</span>
            )}
          </div>
          {lastResult.errorMessage ? (
            <span className="truncate text-rose-300">{lastResult.errorMessage}</span>
          ) : (
            <span className="text-emerald-300">Logged to replay history</span>
          )}
        </div>
      )}
    </form>
  );
}
