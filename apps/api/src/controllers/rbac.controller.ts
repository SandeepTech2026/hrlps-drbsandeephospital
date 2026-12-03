import { Request, Response } from 'express';
import prisma from '../config/db';
import { Role } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { WILDCARD } from '../rbac/permissions';

/**
 * Roles & Permissions management. This is the runtime, database-backed
 * counterpart to the ROLE_PERMISSIONS defaults in rbac/permissions.ts —
 * signAccessToken() reads exactly what's persisted here, so changes made
 * through this API take effect for new logins immediately and for existing
 * sessions on their next token refresh (≤ access-token TTL).
 */

const EDITABLE_ROLES: Role[] = ['DOCTOR', 'RECEPTIONIST', 'PHARMACIST', 'LAB_TECHNICIAN'];

export const listPermissionCatalog = async (_req: Request, res: Response) => {
  try {
    const permissions = await prisma.permission.findMany({
      select: { id: true, key: true, module: true, description: true },
      orderBy: [{ module: 'asc' }, { key: 'asc' }],
    });
    res.json(permissions);
  } catch (error) {
    console.error('[rbac.catalog] error', error);
    res.status(500).json({ error: 'Failed to load permission catalog' });
  }
};

export const getRoleMatrix = async (_req: Request, res: Response) => {
  try {
    const [allPermissions, grants] = await Promise.all([
      prisma.permission.findMany({ select: { id: true, key: true } }),
      prisma.rolePermission.findMany({ select: { role: true, permission: { select: { key: true } } } }),
    ]);

    const matrix: Record<string, string[]> = {};
    for (const role of Object.values(Role)) matrix[role] = [];

    if (matrix.SUPER_ADMIN) matrix.SUPER_ADMIN = [WILDCARD];
    for (const g of grants) {
      if (g.role === 'SUPER_ADMIN') continue; // always the wildcard, not enumerated
      matrix[g.role].push(g.permission.key);
    }

    res.json({ matrix, editableRoles: EDITABLE_ROLES, totalPermissions: allPermissions.length });
  } catch (error) {
    console.error('[rbac.matrix] error', error);
    res.status(500).json({ error: 'Failed to load role permission matrix' });
  }
};

export const updateRolePermissions = async (req: Request, res: Response) => {
  try {
    const role = req.params.role as Role;
    if (!EDITABLE_ROLES.includes(role)) {
      res.status(400).json({
        error: role === 'SUPER_ADMIN' ? 'SUPER_ADMIN always has full access and cannot be edited' : 'Unknown role',
      });
      return;
    }

    const { permissionKeys } = req.body as { permissionKeys?: string[] };
    if (!Array.isArray(permissionKeys)) {
      res.status(400).json({ error: 'permissionKeys must be an array of permission keys' });
      return;
    }

    const catalog = await prisma.permission.findMany({ where: { key: { in: permissionKeys } }, select: { id: true, key: true } });
    const foundKeys = new Set(catalog.map((p) => p.key));
    const unknown = permissionKeys.filter((k) => !foundKeys.has(k));
    if (unknown.length) {
      res.status(400).json({ error: `Unknown permission keys: ${unknown.join(', ')}` });
      return;
    }

    const before = await prisma.rolePermission.findMany({
      where: { role },
      select: { permission: { select: { key: true } } },
    });
    const beforeKeys = before.map((b) => b.permission.key).sort();
    const afterKeys = [...permissionKeys].sort();

    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { role } }),
      prisma.rolePermission.createMany({
        data: catalog.map((p) => ({ role, permissionId: p.id })),
        skipDuplicates: true,
      }),
    ]);

    await logAudit(req.user!.userId, 'UPDATE_ROLE_PERMISSIONS', 'RBAC', { role, permissions: beforeKeys }, { role, permissions: afterKeys }, req.ip);

    res.json({ role, permissions: afterKeys });
  } catch (error) {
    console.error('[rbac.updateRole] error', error);
    res.status(500).json({ error: 'Failed to update role permissions' });
  }
};
