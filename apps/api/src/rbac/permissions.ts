/**
 * RBAC catalog
 * -----------------------------------------------------------------------------
 * Single source of truth for the permission keys the system understands and the
 * default permission set granted to each built-in Role.
 *
 * Permission keys follow `resource:action`. SUPER_ADMIN is granted the wildcard
 * `*` — the middleware short-circuits on it so we never have to enumerate every
 * permission for the owner.
 *
 * ROLE_PERMISSIONS below is the *default* grant set, used only to seed the
 * Permission + RolePermission tables on first run (see seed-rbac.ts). Live
 * authorization does NOT read this object — signAccessToken() resolves a
 * role's current permissions from the database (see token.service.ts's
 * resolvePermissions), so changes made through the Roles & Permissions
 * screen take effect without a code change or redeploy.
 */
import { Role } from '@prisma/client';

export const WILDCARD = '*';

type Action = 'read' | 'create' | 'update' | 'delete' | 'manage';

interface ResourceDef {
  resource: string;
  module: string;
  actions: Action[];
}

// Resources the Super Admin module governs. `manage` is a coarse grant used for
// operational resources where finer CRUD split adds little value today.
const RESOURCES: ResourceDef[] = [
  { resource: 'dashboard', module: 'DASHBOARD', actions: ['read'] },
  { resource: 'patient', module: 'PATIENT', actions: ['read', 'create', 'update', 'delete'] },
  // Unified resource for the staff directory (doctors, receptionists,
  // pharmacists, lab technicians) — one CRUD surface, not one per role.
  { resource: 'staff', module: 'STAFF', actions: ['read', 'create', 'update', 'delete'] },
  { resource: 'department', module: 'DEPARTMENT', actions: ['read', 'manage'] },
  { resource: 'medicine', module: 'PHARMACY', actions: ['read', 'create', 'update', 'delete'] },
  { resource: 'inventory', module: 'PHARMACY', actions: ['read', 'update', 'manage'] },
  { resource: 'labtest', module: 'LABORATORY', actions: ['read', 'create', 'update', 'delete'] },
  { resource: 'labresult', module: 'LABORATORY', actions: ['read', 'create', 'update'] },
  { resource: 'service', module: 'CATALOG', actions: ['read', 'create', 'update', 'delete'] },
  { resource: 'operation', module: 'OPERATIONS', actions: ['read', 'manage'] },
  { resource: 'appointment', module: 'APPOINTMENTS', actions: ['read', 'create', 'update', 'delete'] },
  { resource: 'billing', module: 'FINANCE', actions: ['read', 'create'] },
  // Setting or changing a selling/purchase price. Deliberately granted to no
  // role by default: only the owner (wildcard) can change prices until the
  // owner grants this key to someone on the Roles & Permissions screen.
  { resource: 'pricing', module: 'FINANCE', actions: ['manage'] },
  { resource: 'report', module: 'REPORTS', actions: ['read'] },
  { resource: 'role', module: 'RBAC', actions: ['read', 'manage'] },
  { resource: 'permission', module: 'RBAC', actions: ['read', 'manage'] },
  { resource: 'branch', module: 'BRANCH', actions: ['read', 'manage'] },
  // The hospital's own name, address and registration numbers as printed on
  // receipts, prescriptions and bills. Granted to no role by default: only
  // the owner (wildcard) can change them. Every signed-in user can read them.
  { resource: 'hospital', module: 'SETTINGS', actions: ['manage'] },
  { resource: 'notification', module: 'NOTIFICATIONS', actions: ['read', 'manage'] },
  { resource: 'audit', module: 'AUDIT', actions: ['read'] },
  { resource: 'user', module: 'USER_MANAGEMENT', actions: ['read', 'create', 'update', 'delete'] },
  // Front-desk queue. `update` is reserved for doctor (re)assignment only —
  // every other status transition (WITH_DOCTOR, COMPLETED, ...) is system-
  // driven from other modules and has no HTTP route at all, so no permission
  // key is needed for those.
  { resource: 'queue', module: 'QUEUE', actions: ['read', 'create', 'update'] },
  // Doctor consultation workspace. Reception/Pharmacy/Lab/Patient read the
  // same underlying rows through their own dedicated endpoints (queue,
  // pending-prescriptions, pending-lab-orders, patient-history) rather than
  // this resource, matching the module's read-only-elsewhere requirement.
  { resource: 'consultation', module: 'CONSULTATION', actions: ['read', 'create', 'update'] },
];

export interface PermissionDef {
  key: string;
  module: string;
  description: string;
}

/** Flattened catalog of every concrete permission key. */
export const PERMISSIONS: PermissionDef[] = RESOURCES.flatMap((r) =>
  r.actions.map((action) => ({
    key: `${r.resource}:${action}`,
    module: r.module,
    description: `${action[0].toUpperCase()}${action.slice(1)} ${r.resource}`,
  }))
);

const ALL_KEYS = PERMISSIONS.map((p) => p.key);
const keysFor = (resources: string[]) =>
  ALL_KEYS.filter((k) => resources.includes(k.split(':')[0]));

/**
 * Default permission grants per built-in role.
 * SUPER_ADMIN uses the wildcard; others get a curated subset.
 */
export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  [Role.SUPER_ADMIN]: [WILDCARD],

  [Role.DOCTOR]: [
    'dashboard:read',
    'patient:read',
    'patient:update',
    'appointment:read',
    'appointment:update',
    'appointment:create', // follow-up / internal referral creates an Appointment row
    'queue:read',
    'queue:update', // skip / doctor-assign-self transitions on their own queue entries
    'labtest:read',
    'labresult:read',
    'labresult:create',
    'report:read',
    'service:read', // consultation screen prices lab tests off the service catalog
    'medicine:read', // prescribing screen needs medicine names/pricing
    'operation:read', // doctor-web OT screen lists/schedules surgeries
    'operation:manage',
    'staff:read', // doctor-web OT screen needs the doctor directory to pick a surgeon; also referral doctor picker
    'consultation:read',
    'consultation:create',
    'consultation:update',
  ],

  [Role.RECEPTIONIST]: [
    'dashboard:read',
    'patient:read',
    'patient:create',
    'patient:update',
    'appointment:read',
    'appointment:create',
    'appointment:update',
    'appointment:delete',
    'billing:read',
    'billing:create',
    'service:read',
    'medicine:read',
    // Read-only visibility into other departments' status, per the Reception
    // Module spec — reception can see but never mutate these.
    'labresult:read',
    'staff:read', // populates the doctor-assignment dropdown
    'branch:read',
    'department:read',
    // Front-desk queue: reception creates the initial WAITING entry (via OP
    // visit creation) and may (re)assign a doctor — nothing else.
    'queue:read',
    'queue:create',
    'queue:update',
  ],

  [Role.PHARMACIST]: [
    'dashboard:read',
    'medicine:read',
    'medicine:create',
    'medicine:update',
    'inventory:read',
    'inventory:update',
    'billing:read',
    'billing:create',
    'service:read',
  ],

  [Role.LAB_TECHNICIAN]: [
    'dashboard:read',
    'labtest:read',
    'labresult:read',
    'labresult:create',
    'labresult:update',
    'report:read',
    'service:read',
    'medicine:read',
  ],
};

/**
 * Grants that were once defaults and are now withdrawn for security reasons.
 * The seeder is additive for every role except SUPER_ADMIN, so removing a key
 * from ROLE_PERMISSIONS above does not take it away from a database that was
 * seeded earlier. Every pair listed here is actively removed on each seed.
 *
 *  - RECEPTIONIST audit:read : the audit log is the owner's control over
 *    staff; front-desk staff must not be able to read it.
 *
 * `inventory:manage` (direct stock edits) and `pricing:manage` (price edits)
 * were never defaults for non-admin roles and are enforced in
 * inventory.controller.ts.
 */
export const WITHDRAWN_GRANTS: Array<{ role: Role; key: string }> = [
  { role: Role.RECEPTIONIST, key: 'audit:read' },
];

// Guard: ensure the curated lists reference only real permission keys.
for (const [role, keys] of Object.entries(ROLE_PERMISSIONS)) {
  for (const k of keys) {
    if (k !== WILDCARD && !ALL_KEYS.includes(k)) {
      throw new Error(`ROLE_PERMISSIONS[${role}] references unknown permission "${k}"`);
    }
  }
}

/** True if the granted set satisfies the required key (wildcard-aware). */
export function hasPermission(granted: string[] | undefined, required: string): boolean {
  if (!granted) return false;
  if (granted.includes(WILDCARD)) return true;
  return granted.includes(required);
}
