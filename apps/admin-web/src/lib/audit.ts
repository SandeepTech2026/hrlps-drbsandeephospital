import { api } from "./api";

export interface AuditLogRecord {
  id: string;
  action: string;
  module: string;
  oldValue: string | null;
  newValue: string | null;
  timestamp: string;
  ipAddress: string | null;
  user: { id: string; username: string; role: string } | null;
}

export interface AuditLogParams {
  module?: string;
  action?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogListResponse {
  data: AuditLogRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditFacets {
  modules: string[];
  actions: string[];
}

export async function fetchAuditLogs(params: AuditLogParams): Promise<AuditLogListResponse> {
  const res = await api.get<AuditLogListResponse>("/audit-logs", { params });
  return res.data;
}

export async function fetchAuditFacets(): Promise<AuditFacets> {
  const res = await api.get<AuditFacets>("/audit-logs/facets");
  return res.data;
}

/** Authenticated blob download — the API requires a Bearer token, which a
 * plain navigation/window.open can't attach. */
export async function downloadAuditLogsCsv(params: AuditLogParams): Promise<void> {
  const res = await api.get("/audit-logs/export", { params, responseType: "blob" });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
