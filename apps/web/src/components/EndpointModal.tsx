import { X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import type { Endpoint, EndpointPayload, HttpMethod } from "../types/api";

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];

interface EndpointModalProps {
  open: boolean;
  initialEndpoint: Endpoint | null;
  onClose: () => void;
  onSave: (payload: EndpointPayload, existingId?: string) => Promise<void>;
}

interface FieldErrors {
  name?: string;
  url?: string;
  expectedStatus?: string;
  intervalSeconds?: string;
  timeoutMs?: string;
  headers?: string;
}

export function EndpointModal({ open, initialEndpoint, onClose, onSave }: EndpointModalProps) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [method, setMethod] = useState<HttpMethod>("GET");
  const [expectedStatus, setExpectedStatus] = useState("200");
  const [intervalSeconds, setIntervalSeconds] = useState("60");
  const [timeoutMs, setTimeoutMs] = useState("8000");
  const [headersJson, setHeadersJson] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (initialEndpoint) {
      setName(initialEndpoint.name);
      setUrl(initialEndpoint.url);
      setMethod(initialEndpoint.method);
      setExpectedStatus(String(initialEndpoint.expectedStatus));
      setIntervalSeconds(String(initialEndpoint.intervalSeconds));
      setTimeoutMs(String(initialEndpoint.timeoutMs));
      setHeadersJson(
        initialEndpoint.headers ? JSON.stringify(initialEndpoint.headers, null, 2) : ""
      );
      setIsActive(initialEndpoint.isActive);
    } else {
      setName("");
      setUrl("");
      setMethod("GET");
      setExpectedStatus("200");
      setIntervalSeconds("60");
      setTimeoutMs("8000");
      setHeadersJson("");
      setIsActive(true);
    }

    setFieldErrors({});
    setSubmitError(null);
  }, [open, initialEndpoint]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const validateAndBuild = (): EndpointPayload | null => {
    const errors: FieldErrors = {};

    const trimmedName = name.trim();
    if (!trimmedName) errors.name = "Name is required";
    else if (trimmedName.length > 120) errors.name = "Name must be 120 characters or fewer";

    const trimmedUrl = url.trim();
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        errors.url = "URL must start with http:// or https://";
      }
    } catch {
      errors.url = "Enter a valid URL (e.g. https://api.example.com/health)";
    }

    const statusNum = Number(expectedStatus);
    if (!Number.isInteger(statusNum) || statusNum < 100 || statusNum > 599) {
      errors.expectedStatus = "Must be an HTTP status between 100 and 599";
    }

    const intervalNum = Number(intervalSeconds);
    if (!Number.isInteger(intervalNum) || intervalNum < 15 || intervalNum > 3600) {
      errors.intervalSeconds = "Must be between 15 and 3600 seconds";
    }

    const timeoutNum = Number(timeoutMs);
    if (!Number.isInteger(timeoutNum) || timeoutNum < 1000 || timeoutNum > 30000) {
      errors.timeoutMs = "Must be between 1000 and 30000 ms";
    }

    let parsedHeaders: Record<string, string> | null = null;
    if (headersJson.trim()) {
      try {
        const raw = JSON.parse(headersJson);
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
          errors.headers = 'Headers must be a JSON object (e.g. {"Authorization":"Bearer ..."})';
        } else {
          const allStrings = Object.values(raw).every((v) => typeof v === "string");
          if (!allStrings) {
            errors.headers = "All header values must be strings";
          } else {
            parsedHeaders = raw as Record<string, string>;
          }
        }
      } catch {
        errors.headers = "Invalid JSON syntax";
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return null;

    return {
      name: trimmedName,
      url: trimmedUrl,
      method,
      expectedStatus: statusNum,
      intervalSeconds: intervalNum,
      timeoutMs: timeoutNum,
      headers: parsedHeaders,
      isActive,
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const payload = validateAndBuild();
    if (!payload) return;

    try {
      setSubmitting(true);
      await onSave(payload, initialEndpoint?.id);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        const mapped: FieldErrors = {};
        for (const [key, messages] of Object.entries(err.details)) {
          if (messages?.[0]) {
            mapped[key as keyof FieldErrors] = messages[0];
          }
        }
        setFieldErrors(mapped);
        setSubmitError(err.message);
      } else {
        setSubmitError(err instanceof Error ? err.message : "Failed to save endpoint");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="text-base font-semibold text-white">
            {initialEndpoint ? "Edit Endpoint" : "Add Monitored Endpoint"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          {submitError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {submitError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Production API Health"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-300">URL</label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.example.com/health"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              {fieldErrors.url && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.url}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Expected Status
              </label>
              <input
                type="number"
                value={expectedStatus}
                onChange={(e) => setExpectedStatus(e.target.value)}
                min={100}
                max={599}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
              {fieldErrors.expectedStatus && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.expectedStatus}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Interval (sec)
              </label>
              <input
                type="number"
                value={intervalSeconds}
                onChange={(e) => setIntervalSeconds(e.target.value)}
                min={15}
                max={3600}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
              {fieldErrors.intervalSeconds && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.intervalSeconds}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Timeout (ms)
              </label>
              <input
                type="number"
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                min={1000}
                max={30000}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
              {fieldErrors.timeoutMs && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.timeoutMs}</p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Custom Headers (optional JSON)
            </label>
            <textarea
              rows={3}
              value={headersJson}
              onChange={(e) => setHeadersJson(e.target.value)}
              placeholder='{"x-api-key": "secret"}'
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            {fieldErrors.headers && (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.headers}</p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
            />
            Active (include in scheduled health checks)
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : initialEndpoint
                  ? "Save Changes"
                  : "Create Endpoint"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
