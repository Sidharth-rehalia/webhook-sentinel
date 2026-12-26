import { Check, Copy, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { WebhookEvent } from "../types/api";
import { StatusBadge } from "./StatusBadge";

interface WebhookDrawerProps {
  event: WebhookEvent | null;
  onClose: () => void;
  replaySlot?: ReactNode;
}

type DrawerTab = "payload" | "headers" | "replays";

export function WebhookDrawer({ event, onClose, replaySlot }: WebhookDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("payload");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveTab("payload");
    setCopied(false);
  }, [event?.id]);

  useEffect(() => {
    if (!event) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [event, onClose]);

  if (!event) return null;

  const formattedPayload = JSON.stringify(event.payload, null, 2);
  const formattedHeaders = JSON.stringify(event.headers, null, 2);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in insecure contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-xl flex-col border-l border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                {event.method}
              </span>
              <h2 className="truncate text-base font-semibold text-white">{event.slug}</h2>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-slate-400">
              {event.id} · {new Date(event.receivedAt).toLocaleString()}
            </p>
            {event.sourceIp && (
              <p className="mt-0.5 text-xs text-slate-500">Source IP: {event.sourceIp}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Optional replay controls slot (wired in Commit 21) */}
        {replaySlot && <div className="border-b border-slate-800 bg-slate-950/40 px-6 py-4">{replaySlot}</div>}

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-800 px-6 pt-3">
          {(
            [
              { id: "payload", label: "Payload" },
              { id: "headers", label: "Headers" },
              { id: "replays", label: `Replays (${event.replays.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-emerald-400 text-emerald-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {(activeTab === "payload" || activeTab === "headers") && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  {activeTab === "payload" ? "JSON Body" : "Request Headers"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(activeTab === "payload" ? formattedPayload : formattedHeaders)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-100">
                {activeTab === "payload" ? formattedPayload : formattedHeaders}
              </pre>
            </div>
          )}

          {activeTab === "replays" && (
            <div className="space-y-3">
              {event.replays.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                  No replay attempts recorded for this webhook yet.
                </div>
              ) : (
                event.replays.map((replay) => (
                  <div
                    key={replay.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={replay.status} />
                        {replay.responseStatus !== null && (
                          <span className="font-mono text-xs text-slate-300">
                            HTTP {replay.responseStatus}
                          </span>
                        )}
                        {replay.latencyMs !== null && (
                          <span className="font-mono text-xs text-slate-400">
                            {replay.latencyMs} ms
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">
                        Attempt {replay.attemptCount}/{replay.maxAttempts} ·{" "}
                        {new Date(replay.replayedAt).toLocaleString()}
                      </span>
                    </div>

                    <p className="mt-2 truncate font-mono text-xs text-slate-400">
                      → {replay.targetUrl}
                    </p>

                    {replay.errorMessage && (
                      <p className="mt-2 rounded-md bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                        {replay.errorMessage}
                      </p>
                    )}

                    {replay.responseBody && (
                      <pre className="mt-2 max-h-36 overflow-auto rounded-md border border-slate-800 bg-slate-900 p-2.5 font-mono text-[11px] text-slate-300">
                        {replay.responseBody}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
