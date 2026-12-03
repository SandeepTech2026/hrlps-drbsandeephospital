import { api } from "./api";

export type CatalogStatus = "active" | "inactive" | "all";

/* ---------------------------------- Departments --------------------------------- */

export interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  description: string | null;
  branchId: string | null;
  headDoctorId: string | null;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  branch: { id: string; name: string } | null;
  headDoctor: { id: string; username: string; fullName: string | null } | null;
}

export interface DepartmentPayload {
  name?: string;
  code?: string;
  description?: string;
  branchId?: string;
  headDoctorId?: string;
}

export async function fetchDepartments(status: CatalogStatus = "active", search = ""): Promise<DepartmentRecord[]> {
  const res = await api.get<DepartmentRecord[]>("/departments", { params: { status, search } });
  return res.data;
}
export async function createDepartment(payload: DepartmentPayload) {
  return (await api.post<DepartmentRecord>("/departments", payload)).data;
}
export async function updateDepartment(id: string, payload: DepartmentPayload) {
  return (await api.put<DepartmentRecord>(`/departments/${id}`, payload)).data;
}
export async function deactivateDepartment(id: string) {
  return (await api.post<DepartmentRecord>(`/departments/${id}/deactivate`, {})).data;
}
export async function reactivateDepartment(id: string) {
  return (await api.post<DepartmentRecord>(`/departments/${id}/reactivate`, {})).data;
}

/* ----------------------------------- Services ------------------------------------ */

export type ServiceType = "OP_CONSULTATION" | "LAB_TEST" | "PROCEDURE" | "SCAN" | "OTHER_CHARGE";

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  OP_CONSULTATION: "OP Consultation",
  LAB_TEST: "Lab Test",
  PROCEDURE: "Procedure",
  SCAN: "Scan",
  OTHER_CHARGE: "Other Charge",
};

export interface ServiceRecord {
  id: string;
  name: string;
  type: ServiceType;
  price: number;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface ServicePayload {
  name?: string;
  type?: ServiceType;
  price?: number;
}

export async function fetchServices(status: CatalogStatus = "active", search = "", type = ""): Promise<ServiceRecord[]> {
  const res = await api.get<ServiceRecord[]>("/services", { params: { status, search, type } });
  return res.data;
}
export async function createService(payload: ServicePayload) {
  return (await api.post<ServiceRecord>("/services", payload)).data;
}
export async function updateServiceRecord(id: string, payload: ServicePayload) {
  return (await api.put<ServiceRecord>(`/services/${id}`, payload)).data;
}
export async function deactivateService(id: string) {
  return (await api.post<ServiceRecord>(`/services/${id}/deactivate`, {})).data;
}
export async function reactivateService(id: string) {
  return (await api.post<ServiceRecord>(`/services/${id}/reactivate`, {})).data;
}

/* ----------------------------------- Lab Tests ------------------------------------ */

export interface LabTestRecord {
  id: string;
  code: string;
  name: string;
  category: string | null;
  sampleType: string | null;
  unit: string | null;
  normalRange: string | null;
  price: number;
  turnaroundHours: number | null;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface LabTestPayload {
  code?: string;
  name?: string;
  category?: string;
  sampleType?: string;
  unit?: string;
  normalRange?: string;
  price?: number;
  turnaroundHours?: number;
}

export async function fetchLabTests(status: CatalogStatus = "active", search = ""): Promise<LabTestRecord[]> {
  const res = await api.get<LabTestRecord[]>("/labtests", { params: { status, search } });
  return res.data;
}
export async function createLabTest(payload: LabTestPayload) {
  return (await api.post<LabTestRecord>("/labtests", payload)).data;
}
export async function updateLabTestRecord(id: string, payload: LabTestPayload) {
  return (await api.put<LabTestRecord>(`/labtests/${id}`, payload)).data;
}
export async function deactivateLabTest(id: string) {
  return (await api.post<LabTestRecord>(`/labtests/${id}/deactivate`, {})).data;
}
export async function reactivateLabTest(id: string) {
  return (await api.post<LabTestRecord>(`/labtests/${id}/reactivate`, {})).data;
}

/* ----------------------------------- Medicines ------------------------------------ */

export interface MedicineRecord {
  id: string;
  medicineCode: string | null;
  name: string;
  category: string | null;
  manufacturer: string | null;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  reorderLevel: number | null;
  batchNumber: string;
  expiryDate: string;
  supplierId: string | null;
  status: string | null;
  isDeleted: boolean;
  createdAt: string;
  supplierRel: { id: string; supplierName: string } | null;
}

export interface MedicineListResponse {
  data: MedicineRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MedicinePayload {
  name?: string;
  category?: string;
  manufacturer?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  stockQuantity?: number;
  reorderLevel?: number;
  batchNumber?: string;
  expiryDate?: string;
  supplierId?: string;
}

export interface CreateMedicinePayload {
  name: string;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  batchNumber: string;
  expiryDate: string;
}

export async function fetchMedicinesDirectory(params: {
  status?: CatalogStatus;
  search?: string;
  category?: string;
  page?: number;
  pageSize?: number;
}): Promise<MedicineListResponse> {
  const res = await api.get<MedicineListResponse>("/inventory/medicines/directory", { params });
  return res.data;
}
export async function createMedicine(payload: CreateMedicinePayload) {
  return (await api.post<MedicineRecord>("/inventory/medicines", payload)).data;
}
export async function updateMedicineRecord(id: string, payload: MedicinePayload) {
  return (await api.put<MedicineRecord>(`/inventory/medicines/${id}`, payload)).data;
}
export async function deactivateMedicine(id: string) {
  return (await api.post<MedicineRecord>(`/inventory/medicines/${id}/deactivate`, {})).data;
}
export async function reactivateMedicine(id: string) {
  return (await api.post<MedicineRecord>(`/inventory/medicines/${id}/reactivate`, {})).data;
}
