import { useCallback, useState } from "react";
import { api } from "./api/client";
import { ActionPanel } from "./components/ActionPanel";
import { BarcodeScanner } from "./components/BarcodeScanner";
import { DevTools } from "./components/DevTools";
import { ToolList } from "./components/ToolList";
import { useCrib } from "./hooks/useCrib";
import type { Tool } from "./types";

export default function App() {
  const crib = useCrib();
  const [selected, setSelected] = useState<Tool | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const resolveBarcode = useCallback(async (barcode: string) => {
    setFlash(null);
    try {
      const tool = await api.getTool(barcode);
      setSelected(tool);
    } catch {
      setSelected(null);
      setFlash(`No tool found for barcode ${barcode}`);
    }
  }, []);

  const handleCheckout = async () => {
    if (!selected) return;
    setActionLoading(true);
    setFlash(null);
    try {
      await crib.checkout(selected.barcode);
      setFlash(`Checked out: ${selected.name}`);
      const updated = await api.getTool(selected.barcode);
      setSelected(updated);
    } catch (e) {
      setFlash(e instanceof Error ? e.message : "Checkout failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReturn = async () => {
    if (!selected) return;
    setActionLoading(true);
    setFlash(null);
    try {
      await crib.returnTool(selected.barcode);
      setFlash(`Returned: ${selected.name}`);
      const updated = await api.getTool(selected.barcode);
      setSelected(updated);
    } catch (e) {
      setFlash(e instanceof Error ? e.message : "Return failed");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-8 border-b border-slate-800 pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-500">
          Project CRIB
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Tool Crib Tracker
        </h1>
        <p className="mt-1 max-w-xl text-sm text-slate-400">
          Barcode check-in/out for field crews. Overdue tools trigger a 48-hour SMS
          nudge via the secure cron endpoint.
        </p>
      </header>

      {crib.error && (
        <div className="mb-4 rounded-xl border border-red-800 bg-red-950/50 px-4 py-3 text-sm text-red-300">
          {crib.error} — is the Flask API running on port 5000?
        </div>
      )}

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="text-sm text-slate-400" htmlFor="tech-select">
          Technician
        </label>
        <select
          id="tech-select"
          value={crib.selectedTechId}
          onChange={(e) =>
            crib.setSelectedTechId(Number(e.target.value) || "")
          }
          className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm sm:max-w-xs"
        >
          {crib.technicians.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <BarcodeScanner onScan={resolveBarcode} />
          <ActionPanel
            tool={selected}
            loading={actionLoading || crib.loading}
            message={flash}
            onCheckout={handleCheckout}
            onReturn={handleReturn}
          />
          <DevTools onRefresh={crib.refresh} />
        </div>
        <ToolList tools={crib.tools} />
      </div>

      {crib.active.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">
            Active checkouts
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {crib.active.map((c) => (
              <li
                key={c.id}
                className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm"
              >
                <span className="font-medium">{c.tool?.name}</span>
                <span className="text-slate-500"> — {c.technician?.name}</span>
                <span className="block text-xs text-orange-400">
                  {c.hours_out?.toFixed(1)}h out
                  {c.nudge_sent_at ? " · nudge sent" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
