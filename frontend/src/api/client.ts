const API_BASE = import.meta.env.VITE_API_URL ?? "";

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string; twilio: boolean }>("/api/v1/health"),
  listTools: () => request<import("../types").Tool[]>("/api/v1/tools"),
  getTool: (barcode: string) =>
    request<import("../types").Tool>(`/api/v1/tools/${encodeURIComponent(barcode)}`),
  listTechnicians: () =>
    request<import("../types").Technician[]>("/api/v1/technicians"),
  checkout: (barcode: string, technician_id: number) =>
    request<import("../types").Checkout>("/api/v1/checkout", {
      method: "POST",
      body: JSON.stringify({ barcode, technician_id }),
    }),
  returnTool: (barcode: string) =>
    request<import("../types").Checkout>("/api/v1/return", {
      method: "POST",
      body: JSON.stringify({ barcode }),
    }),
  transfer: (barcode: string, technician_id: number) =>
    request<import("../types").Checkout>("/api/v1/transfer", {
      method: "POST",
      body: JSON.stringify({ barcode, technician_id }),
    }),
  activeCheckouts: () =>
    request<import("../types").Checkout[]>("/api/v1/checkouts/active"),
  simulateOverdue: (barcode?: string) =>
    request<{ message: string; checkout: import("../types").Checkout }>(
      "/api/v1/test/simulate-overdue",
      {
        method: "POST",
        body: JSON.stringify({ barcode: barcode ?? "CRIB-001" }),
      },
    ),
  listLogs: (limit = 50, action?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (action) params.set("action", action);
    return request<import("../types").ActivityLog[]>(`/api/v1/logs?${params}`);
  },
  triggerNudge: (cronToken: string) =>
    request<{ nudges_sent: number; checkouts: import("../types").Checkout[] }>(
      "/api/v1/cron/nudge",
      {
        method: "POST",
        headers: { "X-Cron-Token": cronToken },
      },
    ),
};
