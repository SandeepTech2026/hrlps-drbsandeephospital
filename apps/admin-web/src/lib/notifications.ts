import { api } from "./api";
import { CatalogStatus } from "./catalogs";

export type NotificationChannel = "SMS" | "WHATSAPP" | "EMAIL";
export const NOTIFICATION_CHANNELS: NotificationChannel[] = ["SMS", "WHATSAPP", "EMAIL"];

export interface NotificationTemplateRecord {
  id: string;
  name: string;
  key: string;
  channel: NotificationChannel;
  subject: string | null;
  body: string;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface TemplatePayload {
  name?: string;
  key?: string;
  channel?: NotificationChannel;
  subject?: string;
  body?: string;
}

export async function fetchTemplates(status: CatalogStatus = "active", search = "", channel = ""): Promise<NotificationTemplateRecord[]> {
  const res = await api.get<NotificationTemplateRecord[]>("/notifications/templates", { params: { status, search, channel } });
  return res.data;
}
export async function createTemplateRecord(payload: TemplatePayload) {
  return (await api.post<NotificationTemplateRecord>("/notifications/templates", payload)).data;
}
export async function updateTemplateRecord(id: string, payload: TemplatePayload) {
  return (await api.put<NotificationTemplateRecord>(`/notifications/templates/${id}`, payload)).data;
}
export async function deactivateTemplateRecord(id: string) {
  return (await api.post<NotificationTemplateRecord>(`/notifications/templates/${id}/deactivate`, {})).data;
}
export async function reactivateTemplateRecord(id: string) {
  return (await api.post<NotificationTemplateRecord>(`/notifications/templates/${id}/reactivate`, {})).data;
}

/* ------------------------------------ Logs (read-only) ---------------------------- */

export interface NotificationLogRecord {
  id: string;
  channel: NotificationChannel;
  message: string;
  status: "SENT" | "FAILED";
  sentAt: string;
  patient: { id: string; patientCode: string; firstName: string; lastName: string };
}

export interface NotificationLogParams {
  channel?: NotificationChannel | "";
  status?: "SENT" | "FAILED" | "";
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface NotificationLogListResponse {
  data: NotificationLogRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchNotificationLogs(params: NotificationLogParams): Promise<NotificationLogListResponse> {
  const res = await api.get<NotificationLogListResponse>("/notifications/logs", { params });
  return res.data;
}
