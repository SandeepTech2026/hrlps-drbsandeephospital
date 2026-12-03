/**
 * Idempotent RBAC seeder: upserts the permission catalog and applies
 * ROLE_PERMISSIONS defaults to it. For non-admin roles this is additive
 * only — it grants any default key the role doesn't already have, but never
 * revokes an existing grant. That lets a source-code change (a new default
 * permission for a role) still propagate on reseed/redeploy, while
 * protecting whatever an admin has customized via the Roles & Permissions
 * screen from being silently reverted. SUPER_ADMIN is the one exception:
 * it's always kept as a full, exact mirror of the catalog so the matrix UI
 * can render its (hardcoded, wildcard-driven) access explicitly.
 *
 * Trade-off: if an admin explicitly revokes a permission that's still
 * listed as a default for that role in ROLE_PERMISSIONS, the next reseed
 * will re-grant it (a revocation isn't distinguishable from "never seeded"
 * without a dedicated tracking column). Acceptable for now — prefer this
 * over the alternative of new default grants never landing at all.
 */
import prisma from '../config/db';
import { Role } from '@prisma/client';
import { PERMISSIONS, ROLE_PERMISSIONS, WILDCARD, WITHDRAWN_GRANTS } from './permissions';

export async function seedRbac() {
  // 1. Upsert every permission key.
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, description: p.description },
      create: { key: p.key, module: p.module, description: p.description },
    });
  }

  // 1b. Drop permissions that no longer exist in the catalog (e.g. a resource
  // was renamed/removed). RolePermission rows cascade with the delete.
  const catalogKeys = PERMISSIONS.map((p) => p.key);
  await prisma.permission.deleteMany({ where: { key: { notIn: catalogKeys } } });

  const all = await prisma.permission.findMany({ select: { id: true, key: true } });
  const idByKey = new Map(all.map((p) => [p.key, p.id]));

  // 2. Reconcile RolePermission rows per role.
  for (const role of Object.values(Role)) {
    const existing = await prisma.rolePermission.findMany({ where: { role } });
    const existingIds = new Set(existing.map((e) => e.permissionId));

    const grants = ROLE_PERMISSIONS[role] ?? [];
    // SUPER_ADMIN's wildcard is mapped to every catalog permission so the
    // matrix UI can render its access explicitly; the middleware still
    // fast-paths via the token wildcard rather than reading these rows.
    const wantedKeys = grants.includes(WILDCARD) ? all.map((p) => p.key) : grants;
    const wantedIds = new Set(wantedKeys.map((k) => idByKey.get(k)!).filter(Boolean));

    const toAdd = [...wantedIds].filter((id) => !existingIds.has(id));

    if (toAdd.length) {
      await prisma.rolePermission.createMany({
        data: toAdd.map((permissionId) => ({ role, permissionId })),
        skipDuplicates: true,
      });
    }

    // SUPER_ADMIN is an exact mirror: also drop anything that shouldn't be
    // there (e.g. a permission that was removed from the catalog). Other
    // roles are additive-only — never auto-revoke (see file-level comment).
    if (role === 'SUPER_ADMIN') {
      const toRemove = existing.filter((e) => !wantedIds.has(e.permissionId)).map((e) => e.id);
      if (toRemove.length) {
        await prisma.rolePermission.deleteMany({ where: { id: { in: toRemove } } });
      }
    }
  }

  // 3. Remove grants that have been withdrawn for security reasons. This is
  // the one case where a non-admin role loses a permission on reseed; see
  // WITHDRAWN_GRANTS in permissions.ts for the reason behind each entry.
  for (const { role, key } of WITHDRAWN_GRANTS) {
    const permissionId = idByKey.get(key);
    if (permissionId) {
      await prisma.rolePermission.deleteMany({ where: { role, permissionId } });
    }
  }

  return { permissions: PERMISSIONS.length, roles: Object.values(Role).length };
}

// Allow running standalone: `npx ts-node src/rbac/seed-rbac.ts`
if (require.main === module) {
  seedRbac()
    .then((r) => console.log(`✅ RBAC seeded: ${r.permissions} permissions across ${r.roles} roles.`))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
