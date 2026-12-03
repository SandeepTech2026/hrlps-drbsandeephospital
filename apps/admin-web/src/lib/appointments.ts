import { api } from "./api";

export type AppointmentStatus = "SCHEDULED" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

export const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  "SCHEDULED",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: "Scheduled",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked In",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No Show",
};

export const APPOINTMENT_STATUS_TONES: Record<AppointmentStatus, { text: string; bg: string; dot: string }> = {
  SCHEDULED: { text: "text-sky-500", bg: "bg-sky-500/10", dot: "bg-sky-500" },
  CONFIRMED: { text: "text-blue-500", bg: "bg-blue-500/10", dot: "bg-blue-500" },
  CHECKED_IN: { text: "text-violet-500", bg: "bg-violet-500/10", dot: "bg-violet-500" },
  COMPLETED: { text: "text-emerald-500", bg: "bg-emerald-500/10", dot: "bg-emerald-500" },
  CANCELLED: { text: "text-rose-500", bg: "bg-rose-500/10", dot: "bg-rose-500" },
  NO_SHOW: { text: "text-orange-500", bg: "bg-orange-500/10", dot: "bg-orange-500" },
};

/** Valid forward transitions from each status, used to render quick-action buttons. */
export const NEXT_STATUSES: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CHECKED_IN", "NO_SHOW", "CANCELLED"],
  CHECKED_IN: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export interface AppointmentPerson {
  id: string;
  username: string;
  fullName: string | null;
}

export interface AppointmentRecord {
  id: string;
  appointmentNumber: string;
  patientId: string;
  doctorId: string;
  departmentId: string | null;
  branchId: string | null;
  scheduledAt: string;
  durationMinutes: number;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  createdAt: string;
  patient: { id: string; patientCode: string; firstName: string; lastName: string; mobile: string };
  doctor: AppointmentPerson;
  department: { id: string; name: string } | null;
  branch: { id: string; name: string } | null;
}

export interface AppointmentListParams {
  from?: string;
  to?: string;
  doctorId?: string;
  departmentId?: string;
  status?: AppointmentStatus | "";
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AppointmentListResponse {
  data: AppointmentRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AppointmentPayload {
  patientId?: string;
  doctorId?: string;
  departmentId?: string;
  branchId?: string;
  scheduledAt?: string;
  durationMinutes?: number;
  reason?: string;
  notes?: string;
}

export async function fetchAppointments(params: AppointmentListParams): Promise<AppointmentListResponse> {
  const res = await api.get<AppointmentListResponse>("/appointments", { params });
  return res.data;
}

export async function createAppointmentRecord(payload: AppointmentPayload): Promise<AppointmentRecord> {
  return (await api.post<AppointmentRecord>("/appointments", payload)).data;
}

export async function updateAppointmentRecord(id: string, payload: AppointmentPayload): Promise<AppointmentRecord> {
  return (await api.put<AppointmentRecord>(`/appointments/${id}`, payload)).data;
}

export async function updateAppointmentStatusRecord(id: string, status: AppointmentStatus): Promise<AppointmentRecord> {
  return (await api.put<AppointmentRecord>(`/appointments/${id}/status`, { status })).data;
}
