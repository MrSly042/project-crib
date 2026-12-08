import type { Tool } from "../types";

interface ActionPanelProps {
  tool: Tool | null;
  loading: boolean;
  message: string | null;
  onCheckout: () => void;
  onReturn: () => void;
}

export function ActionPanel({
  tool,
  loading,
  message,
  onCheckout,
  onReturn,
}: ActionPanelProps) {
  if (!tool) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
        Scan or enter a barcode to check out or return a tool.
      </div>
    );
  }

  const isOut = tool.status === "checked_out";

  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">Selected</p>
      <h2 className="text-xl font-bold">{tool.name}</h2>
      <p className="font-mono text-sm text-amber-400">{tool.barcode}</p>

      {tool.technician && (
        <p className="mt-2 text-sm text-slate-400">
          Held by <span className="text-slate-200">{tool.technician.name}</span>
          {tool.checked_out_at && (
            <span className="block text-xs">
              Since {new Date(tool.checked_out_at).toLocaleString()}
            </span>
          )}
        </p>
      )}

      {message && (
        <p className="mt-3 rounded-lg bg-slate-800 px-3 py-2 text-sm text-amber-200">
          {message}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!isOut ? (
          <button
            type="button"
            disabled={loading}
            onClick={onCheckout}
            className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50"
          >
            Check out
          </button>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={onReturn}
            className="flex-1 rounded-xl bg-sky-600 px-4 py-3 text-sm font-semibold hover:bg-sky-500 disabled:opacity-50"
          >
            Return to crib
          </button>
        )}
      </div>
    </div>
  );
}
