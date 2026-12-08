import { useRef, useState } from "react";
import { api } from "../api/client";
import type { Checkout } from "../types";

interface DevToolsProps {
  onRefresh: () => void;
}

interface Status {
  kind: "ok" | "error";
  text: string;
}

function overdueMessage(checkout: Checkout | undefined): string {
  const name = checkout?.tool?.name ?? "the tool";
  const barcode = checkout?.tool?.barcode;
  return barcode
    ? `${name} (${barcode}) is now marked 50 hours overdue. Run the cron nudge to send the reminder.`
    : `${name} is now marked 50 hours overdue. Run the cron nudge to send the reminder.`;
}

function nudgeMessage(nudgesSent: number, checkouts: Checkout[]): string {
  if (nudgesSent === 0) {
    return "No overdue tools needed a reminder.";
  }
  const names = checkouts
    .map((c) => c.tool?.name)
    .filter((n): n is string => Boolean(n));
  const list = names.length ? ` for ${names.join(", ")}` : "";
  const unit = nudgesSent === 1 ? "reminder" : "reminders";
  return `Sent ${nudgesSent} ${unit}${list}. Check the Flask terminal for [MOCK SMS SENT] if Twilio is not configured.`;
}

export function DevTools({ onRefresh }: DevToolsProps) {
  const [cronToken, setCronToken] = useState("dev-cron-token-change-me");
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setStatus(null);
    if (detailsRef.current) detailsRef.current.open = true;
    try {
      const text = await fn();
      setStatus({ kind: "ok", text });
      onRefresh();
    } catch (e) {
      setStatus({
        kind: "error",
        text: e instanceof Error ? e.message : "Something went wrong",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <details
      ref={detailsRef}
      className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-sm"
    >
      <summary className="cursor-pointer font-medium text-slate-400">
        Developer tools (cron & time-travel)
      </summary>
      <div className="mt-3 space-y-3">
        <label className="block">
          <span className="text-xs text-slate-500">Cron token</span>
          <input
            value={cronToken}
            onChange={(e) => setCronToken(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 font-mono text-xs"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const result = await api.simulateOverdue("CRIB-001");
                return overdueMessage(result.checkout);
              })
            }
            className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs hover:bg-violet-600 disabled:opacity-50"
          >
            Simulate 50h overdue (CRIB-001)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const result = await api.triggerNudge(cronToken);
                return nudgeMessage(result.nudges_sent, result.checkouts ?? []);
              })
            }
            className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs hover:bg-violet-600 disabled:opacity-50"
          >
            Run cron nudge
          </button>
        </div>
        {status && (
          <p
            className={`rounded-lg px-3 py-2 text-sm ${
              status.kind === "ok"
                ? "bg-emerald-950/60 text-emerald-200"
                : "bg-red-950/60 text-red-300"
            }`}
          >
            {status.text}
          </p>
        )}
        <p className="text-xs text-slate-500">
          Open the app at http://localhost:5173/. The Flask process on port 5000 is
          the API only.
        </p>
      </div>
    </details>
  );
}
