import { api } from "./api";

export interface PatientRecord {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  mobile: string;
  address: string;
  emergencyContact: string | null;
  branchId: string | null;
  isDeleted: boolean;
  createdAt: string;
  branch: { id: string; name: string } | null;
}

export interface PatientListParams {
  search?: string;
  gender?: string;
  branchId?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
  pageSize?: number;
}

export interface PatientListResponse {
  data: PatientRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PatientFormPayload {
  firstName?: string;
  lastName?: string;
  gender?: string;
  dateOfBirth?: string;
  mobile?: string;
  address?: string;
  emergencyContact?: string;
  branchId?: string;
}

export async function fetchPatients(params: PatientListParams): Promise<PatientListResponse> {
  const res = await api.get<PatientListResponse>("/patients/directory", { params });
  return res.data;
}

export async function fetchPatientById(id: string): Promise<any> {
  const res = await api.get(`/patients/${id}`);
  return res.data;
}

export async function updatePatientRecord(id: string, payload: PatientFormPayload): Promise<PatientRecord> {
  const res = await api.put<PatientRecord>(`/patients/${id}`, payload);
  return res.data;
}

export async function deactivatePatientRecord(id: string): Promise<PatientRecord> {
  const res = await api.post<PatientRecord>(`/patients/${id}/deactivate`, {});
  return res.data;
}

export async function reactivatePatientRecord(id: string): Promise<PatientRecord> {
  const res = await api.post<PatientRecord>(`/patients/${id}/reactivate`, {});
  return res.data;
}

/**
 * Downloads the filtered patient directory as CSV. Uses the authenticated
 * axios client (blob response) rather than window.open, since the API
 * requires a Bearer token that a plain navigation can't attach.
 */
export async function downloadPatientsCsv(params: PatientListParams): Promise<void> {
  const res = await api.get("/patients/export", { params, responseType: "blob" });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `patients-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
