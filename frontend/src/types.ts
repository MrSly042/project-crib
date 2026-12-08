export interface Technician {
  id: number;
  name: string;
  phone: string;
}

export interface Tool {
  id: number;
  barcode: string;
  name: string;
  description?: string | null;
  status: "available" | "checked_out";
  checked_out_at?: string | null;
  technician?: Technician | null;
}

export interface Checkout {
  id: number;
  tool?: Tool;
  technician?: Technician;
  checked_out_at: string;
  returned_at?: string | null;
  nudge_sent_at?: string | null;
  hours_out?: number;
}

export type ActivityAction =
  | "checkout"
  | "return"
  | "transfer"
  | "nudge"
  | "overdue_sim"
  | "registered";

export interface ActivityLog {
  id: number;
  created_at: string;
  action: ActivityAction | string;
  tool_name: string;
  barcode: string;
  actor_name?: string | null;
  detail: string;
}
