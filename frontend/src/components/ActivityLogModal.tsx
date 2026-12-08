import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { ActivityLog } from "../types";

interface ActivityLogModalProps {
  open: boolean;
  onClose: () => void;
}

const FILTERS = [
  { id: "", label: "All" },
  { id: "checkout", label: "Checkouts" },
  { id: "return", label: "Returns" },
  { id: "transfer", label: "Transfers" },
  { id: "nudge", label: "Nudges" },
] as const;

function actionStyle(action: string) {
  switch (action) {
    case "checkout":
      return "bg-orange-500/20 text-orange-300";
    case "return":
      return "bg-emerald-500/20 text-emerald-300";
    case "transfer":
      return "bg-sky-500/20 text-sky-300";
    case "nudge":
      return "bg-violet-500/20 text-violet-300";
    case "overdue_sim":
      return "bg-fuchsia-500/20 text-fuchsia-300";
    default:
      return "bg-slate-700 text-slate-300";
  }
}

function formatStamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { date: "—", time: "—", relative: "" };
  }
  return {
    date: date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    time: date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }),
    relative: relativeTime(date),
  };
}

function relativeTime(date: Date) {
  const delta = Date.now() - date.getTime();
  const minutes = Math.round(delta / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function ActivityLogModal({ open, onClose }: ActivityLogModalProps) {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .listLogs(50, filter || undefined)
      .then((rows) => {
        if (!cancelled) setLogs(rows);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Could not load logs");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, filter]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const title = useMemo(
    () => `Last ${logs.length || 50} tool logs`,
    [logs.length],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-log-title"
        className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div>
            <h2
              id="activity-log-title"
              className="text-sm font-semibold uppercase tracking-wide text-amber-400"
            >
              {title}
            </h2>
            <p className="text-xs text-slate-500">
              Dates, times, and names stored in the crib database.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            Close
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-800 px-4 py-2">
          {FILTERS.map((item) => (
            <button
              key={item.id || "all"}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filter === item.id
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
          {loading && (
            <p className="text-sm text-slate-400">Loading activity…</p>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
          {!loading && !error && logs.length === 0 && (
            <p className="text-sm text-slate-400">
              No logs yet. Check a tool out or return one to start the trail.
            </p>
          )}
          <ol className="space-y-2">
            {logs.map((log) => {
              const stamp = formatStamp(log.created_at);
              return (
                <li
                  key={log.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${actionStyle(log.action)}`}
                      >
                        {log.action.replace("_", " ")}
                      </span>
                      <span className="text-sm font-medium text-slate-100">
                        {log.actor_name || "Crib"}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">{stamp.relative}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-300">{log.detail}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {stamp.date} · {stamp.time}
                    <span className="ml-2 font-mono text-slate-600">
                      {log.barcode}
                    </span>
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
