import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Checkout, Technician, Tool } from "../types";

export function useCrib() {
  const [tools, setTools] = useState<Tool[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [active, setActive] = useState<Checkout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTechId, setSelectedTechId] = useState<number | "">("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, techs, checkouts] = await Promise.all([
        api.listTools(),
        api.listTechnicians(),
        api.activeCheckouts(),
      ]);
      setTools(t);
      setTechnicians(techs);
      setActive(checkouts);
      setSelectedTechId((prev) =>
        prev === "" && techs.length ? techs[0].id : prev,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const checkout = async (barcode: string) => {
    if (selectedTechId === "") throw new Error("Select a technician first");
    await api.checkout(barcode, selectedTechId);
    await refresh();
  };

  const returnTool = async (barcode: string) => {
    await api.returnTool(barcode);
    await refresh();
  };

  const transfer = async (barcode: string, technicianId: number) => {
    await api.transfer(barcode, technicianId);
    await refresh();
  };

  return {
    tools,
    technicians,
    active,
    loading,
    error,
    selectedTechId,
    setSelectedTechId,
    refresh,
    checkout,
    returnTool,
    transfer,
  };
}
