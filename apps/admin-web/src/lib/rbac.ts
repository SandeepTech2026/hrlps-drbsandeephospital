import { api } from "./api";

export interface PermissionEntry {
  id: string;
  key: string;
  module: string;
  description: string | null;
}

export interface RoleMatrixResponse {
  matrix: Record<string, string[]>;
  editableRoles: string[];
  totalPermissions: number;
}

export async function fetchPermissionCatalog(): Promise<PermissionEntry[]> {
  const res = await api.get<PermissionEntry[]>("/rbac/permissions");
  return res.data;
}

export async function fetchRoleMatrix(): Promise<RoleMatrixResponse> {
  const res = await api.get<RoleMatrixResponse>("/rbac/matrix");
  return res.data;
}

export async function updateRolePermissionsApi(role: string, permissionKeys: string[]): Promise<{ role: string; permissions: string[] }> {
  const res = await api.put(`/rbac/roles/${role}`, { permissionKeys });
  return res.data;
}
