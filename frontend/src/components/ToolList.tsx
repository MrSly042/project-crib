import type { Tool } from "../types";

interface ToolListProps {
  tools: Tool[];
}

function statusBadge(status: Tool["status"]) {
  return status === "checked_out"
    ? "bg-orange-500/20 text-orange-300"
    : "bg-emerald-500/20 text-emerald-300";
}

export function ToolList({ tools }: ToolListProps) {
  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
        Inventory
      </h2>
      <ul className="space-y-2">
        {tools.map((tool) => (
          <li
            key={tool.id}
            className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-medium">{tool.name}</p>
              <p className="font-mono text-xs text-slate-500">{tool.barcode}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(tool.status)}`}
              >
                {tool.status === "checked_out" ? "Out" : "In crib"}
              </span>
              {tool.technician && (
                <span className="text-xs text-slate-400">
                  → {tool.technician.name}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
