import { api } from "./api";

export type SurgeryStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export const SURGERY_STATUSES: SurgeryStatus[] = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export const SURGERY_STATUS_LABELS: Record<SurgeryStatus, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const SURGERY_STATUS_TONES: Record<SurgeryStatus, { text: string; bg: string }> = {
  SCHEDULED: { text: "text-sky-500", bg: "bg-sky-500/10" },
  IN_PROGRESS: { text: "text-violet-500", bg: "bg-violet-500/10" },
  COMPLETED: { text: "text-emerald-500", bg: "bg-emerald-500/10" },
  CANCELLED: { text: "text-rose-500", bg: "bg-rose-500/10" },
};

/** Valid forward transitions from each status, used to render quick-action buttons. */
export const NEXT_SURGERY_STATUSES: Record<SurgeryStatus, SurgeryStatus[]> = {
  SCHEDULED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export interface SurgeryRecord {
  id: string;
  surgeryNumber: string;
  patientId: string;
  surgeonId: string;
  surgeryType: string;
  scheduledDate: string;
  estimatedCost: number;
  status: SurgeryStatus;
  createdAt: string;
  patient: { id: string; patientCode: string; firstName: string; lastName: string; mobile: string };
  surgeon: { id: string; username: string; fullName: string | null };
}

export interface SurgeryListParams {
  status?: SurgeryStatus | "";
  surgeonId?: string;
  from?: string;
  to?: string;
  search?: string;
}

export interface SurgeryPayload {
  patientId?: string;
  surgeonId?: string;
  surgeryType?: string;
  scheduledDate?: string;
  estimatedCost?: number;
}

export async function fetchSurgeries(params: SurgeryListParams): Promise<SurgeryRecord[]> {
  const res = await api.get<SurgeryRecord[]>("/surgeries", { params });
  return res.data;
}

export async function scheduleSurgeryRecord(payload: SurgeryPayload): Promise<SurgeryRecord> {
  return (await api.post<SurgeryRecord>("/surgeries", payload)).data;
}

export async function updateSurgeryRecord(id: string, payload: SurgeryPayload): Promise<SurgeryRecord> {
  return (await api.put<SurgeryRecord>(`/surgeries/${id}`, payload)).data;
}

export async function updateSurgeryStatusRecord(id: string, status: SurgeryStatus): Promise<SurgeryRecord> {
  return (await api.put<SurgeryRecord>(`/surgeries/${id}/status`, { status })).data;
}
