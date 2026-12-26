import type { EndpointStatus, ReplayStatus } from "../types/api";

type BadgeStatus = EndpointStatus | ReplayStatus;

const STYLES: Record<BadgeStatus, { container: string; dot: string; label: string }> = {
  UP: {
    container: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    label: "UP",
  },
  DOWN: {
    container: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    label: "DOWN",
  },
  UNKNOWN: {
    container: "border-slate-600/50 bg-slate-700/30 text-slate-300",
    dot: "bg-slate-400",
    label: "UNKNOWN",
  },
  PAUSED: {
    container: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    label: "PAUSED",
  },
  SUCCESS: {
    container: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    label: "SUCCESS",
  },
  FAILED: {
    container: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    label: "FAILED",
  },
  PENDING: {
    container: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400 animate-pulse",
    label: "PENDING",
  },
};

export function StatusBadge({ status }: { status: BadgeStatus }) {
  const style = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${style.container}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}
