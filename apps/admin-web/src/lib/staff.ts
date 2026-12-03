import { api } from "./api";

export type StaffRole = "DOCTOR" | "RECEPTIONIST" | "PHARMACIST" | "LAB_TECHNICIAN";

export const ROLE_LABELS: Record<StaffRole, string> = {
  DOCTOR: "Doctor",
  RECEPTIONIST: "Receptionist",
  PHARMACIST: "Pharmacist",
  LAB_TECHNICIAN: "Lab Technician",
};

export const STAFF_ROLES: StaffRole[] = ["DOCTOR", "RECEPTIONIST", "PHARMACIST", "LAB_TECHNICIAN"];

export interface StaffMember {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  specialization: string | null;
  /** A doctor's medical council registration number, printed on prescriptions. */
  registrationNumber?: string | null;
  role: StaffRole;
  branchId: string | null;
  departmentId: string | null;
  isDeleted: boolean;
  createdAt: string;
  branch: { id: string; name: string; code: string } | null;
  department: { id: string; name: string; code: string } | null;
}

export interface StaffListParams {
  role?: StaffRole | "";
  departmentId?: string;
  status?: "active" | "inactive" | "all";
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface StaffListResponse {
  data: StaffMember[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  branchId: string | null;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  isPrimary: boolean;
}

export async function fetchStaff(params: StaffListParams): Promise<StaffListResponse> {
  const res = await api.get<StaffListResponse>("/staff", { params });
  return res.data;
}

export interface CreateStaffPayload {
  username: string;
  password: string;
  role: StaffRole;
  fullName?: string;
  email?: string;
  phone?: string;
  specialization?: string;
  registrationNumber?: string;
  branchId?: string;
  departmentId?: string;
}

export async function createStaffMember(payload: CreateStaffPayload): Promise<StaffMember> {
  const res = await api.post<StaffMember>("/staff", payload);
  return res.data;
}

export interface UpdateStaffPayload {
  role?: StaffRole;
  fullName?: string;
  email?: string;
  phone?: string;
  specialization?: string;
  registrationNumber?: string;
  branchId?: string;
  departmentId?: string;
}

export async function updateStaffMember(id: string, payload: UpdateStaffPayload): Promise<StaffMember> {
  const res = await api.put<StaffMember>(`/staff/${id}`, payload);
  return res.data;
}

export async function deactivateStaffMember(id: string): Promise<StaffMember> {
  const res = await api.post<StaffMember>(`/staff/${id}/deactivate`, {});
  return res.data;
}

export async function reactivateStaffMember(id: string): Promise<StaffMember> {
  const res = await api.post<StaffMember>(`/staff/${id}/reactivate`, {});
  return res.data;
}

export async function resetStaffPassword(id: string): Promise<{ message: string; temporaryPassword: string }> {
  const res = await api.post(`/staff/${id}/reset-password`, {});
  return res.data;
}

export async function fetchDepartments(): Promise<Department[]> {
  const res = await api.get<Department[]>("/lookups/departments");
  return res.data;
}

export async function fetchBranches(): Promise<Branch[]> {
  const res = await api.get<Branch[]>("/lookups/branches");
  return res.data;
}
