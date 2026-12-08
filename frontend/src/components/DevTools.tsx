import { useState } from "react";
import { api } from "../api/client";

interface DevToolsProps {
  onRefresh: () => void;
}

export function DevTools({ onRefresh }: DevToolsProps) {
  const [cronToken, setCronToken] = useState("dev-cron-token-change-me");
  const [log, setLog] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    setLog(null);
    try {
      const result = await fn();
      setLog(`${label}: ${JSON.stringify(result)}`);
      onRefresh();
    } catch (e) {
      setLog(`${label} failed: ${e instanceof Error ? e.message : "error"}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-sm">
      <summary className="cursor-pointer font-medium text-slate-400">
        Developer tools (cron & time-travel)
      </summary>
      <div className="mt-3 space-y-3">
        <label className="block">
          <span className="text-xs text-slate-500">X-Cron-Token</span>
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
              run("simulate-overdue", () => api.simulateOverdue("CRIB-001"))
            }
            className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs hover:bg-violet-600 disabled:opacity-50"
          >
            Simulate 50h overdue (CRIB-001)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run("cron-nudge", () => api.triggerNudge(cronToken))
            }
            className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs hover:bg-violet-600 disabled:opacity-50"
          >
            Run cron nudge
          </button>
        </div>
        {log && (
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-2 text-xs text-slate-300">
            {log}
          </pre>
        )}
        <p className="text-xs text-slate-500">
          Check the Flask terminal for [MOCK SMS SENT] when Twilio is not configured.
        </p>
      </div>
    </details>
  );
}
