import { useState } from "react";
import type { Tool } from "../types";
import { ActivityLogModal } from "./ActivityLogModal";

interface ToolListProps {
  tools: Tool[];
}

function statusBadge(status: Tool["status"]) {
  return status === "checked_out"
    ? "bg-orange-500/20 text-orange-300"
    : "bg-emerald-500/20 text-emerald-300";
}

export function ToolList({ tools }: ToolListProps) {
  const [logOpen, setLogOpen] = useState(false);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-700 bg-slate-900/80 p-4">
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
      <div className="mt-auto flex justify-end pt-4">
        <button
          type="button"
          onClick={() => setLogOpen(true)}
          className="text-xs text-amber-400/90 underline-offset-2 hover:text-amber-300 hover:underline"
        >
          Activity log
        </button>
      </div>
      <ActivityLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </div>
  );
}
