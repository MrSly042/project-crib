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
