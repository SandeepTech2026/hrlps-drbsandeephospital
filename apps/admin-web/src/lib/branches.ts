import { api } from "./api";
import { CatalogStatus } from "./catalogs";

export interface BranchRecord {
  id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface BranchPayload {
  name?: string;
  code?: string;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  isPrimary?: boolean;
}

export async function fetchBranchesDirectory(status: CatalogStatus = "active", search = ""): Promise<BranchRecord[]> {
  const res = await api.get<BranchRecord[]>("/branches", { params: { status, search } });
  return res.data;
}
export async function createBranchRecord(payload: BranchPayload) {
  return (await api.post<BranchRecord>("/branches", payload)).data;
}
export async function updateBranchRecord(id: string, payload: BranchPayload) {
  return (await api.put<BranchRecord>(`/branches/${id}`, payload)).data;
}
export async function deactivateBranchRecord(id: string) {
  return (await api.post<BranchRecord>(`/branches/${id}/deactivate`, {})).data;
}
export async function reactivateBranchRecord(id: string) {
  return (await api.post<BranchRecord>(`/branches/${id}/reactivate`, {})).data;
}
