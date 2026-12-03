/**
 * Token service
 * -----------------------------------------------------------------------------
 * Access tokens : short-lived JWTs carrying { userId, role, permissions }.
 * Refresh tokens: opaque random strings. Only the SHA-256 hash is persisted, so
 *                 a database leak cannot be replayed. Refresh tokens rotate on
 *                 every use and support reuse detection.
 */
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../config/db';
import { Role } from '@prisma/client';
import { WILDCARD } from '../rbac/permissions';
import { JWT_SECRET } from '../config/env';

const ACCESS_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);

export interface AccessPayload {
  userId: string;
  role: Role;
  hospitalId: string;
  permissions: string[];
}

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
}

/**
 * Resolve a role's *current* granted permission keys from the database.
 * SUPER_ADMIN is a hardcoded wildcard — it never reads RolePermission, so an
 * admin can never accidentally lock themselves out via the Roles &
 * Permissions screen.
 */
export async function resolvePermissions(role: Role): Promise<string[]> {
  if (role === 'SUPER_ADMIN') return [WILDCARD];

  const grants = await prisma.rolePermission.findMany({
    where: { role },
    select: { permission: { select: { key: true } } },
  });
  return grants.map((g) => g.permission.key);
}

export async function signAccessToken(userId: string, role: Role, hospitalId: string): Promise<string> {
  const payload: AccessPayload = {
    userId,
    role,
    hospitalId,
    permissions: await resolvePermissions(role),
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TTL as any });
}

const STAFF_ROLES = new Set<string>(Object.values(Role));

/**
 * Verify a STAFF access token. The signature alone is not enough: patient
 * portal tokens are signed with the same secret, so a token is only accepted
 * here when its role is one of the staff roles. Anything else (a patient
 * token, a malformed payload) is rejected as invalid.
 */
export function verifyAccessToken(token: string): AccessPayload {
  const payload = jwt.verify(token, JWT_SECRET);
  if (
    typeof payload !== 'object' ||
    payload === null ||
    typeof (payload as AccessPayload).userId !== 'string' ||
    !STAFF_ROLES.has(String((payload as AccessPayload).role))
  ) {
    throw new jwt.JsonWebTokenError('Not a staff access token');
  }
  return payload as AccessPayload;
}

/** Patient portal tokens. Kept separate so they can never pass as staff. */
export interface PatientAccessPayload {
  patientId: string;
  role: 'PATIENT';
}

export function signPatientToken(patientId: string): string {
  const payload: PatientAccessPayload = { patientId, role: 'PATIENT' };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '2h', audience: 'patient-portal' });
}

export function verifyPatientToken(token: string): PatientAccessPayload {
  const payload = jwt.verify(token, JWT_SECRET, { audience: 'patient-portal' });
  if (
    typeof payload !== 'object' ||
    payload === null ||
    (payload as PatientAccessPayload).role !== 'PATIENT' ||
    typeof (payload as PatientAccessPayload).patientId !== 'string'
  ) {
    throw new jwt.JsonWebTokenError('Not a patient portal token');
  }
  return payload as PatientAccessPayload;
}

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

/**
 * Issue a fresh refresh token for a user and persist its hash.
 * Returns the RAW token — the only time it exists in plaintext.
 */
export async function issueRefreshToken(userId: string, meta: RequestMeta = {}): Promise<string> {
  const raw = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      tokenHash: sha256(raw),
      userId,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
  });

  return raw;
}

export interface RotationResult {
  userId: string;
  role: Role;
  accessToken: string;
  refreshToken: string;
}

/**
 * Validate a presented refresh token and rotate it:
 *  - unknown / expired  -> null (caller returns 401)
 *  - already revoked    -> REUSE: revoke the whole family, return null
 *  - valid              -> revoke old, mint new, link the rotation chain
 */
export async function rotateRefreshToken(
  rawToken: string,
  meta: RequestMeta = {}
): Promise<RotationResult | null> {
  const tokenHash = sha256(rawToken);
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record) return null;

  // Reuse of a previously-rotated token => likely theft. Revoke every active
  // token for this user.
  if (record.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return null;
  }

  if (record.expiresAt < new Date()) return null;
  if (!record.user || record.user.isDeleted) return null;

  const user = record.user;
  const newRaw = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  const created = await prisma.refreshToken.create({
    data: {
      tokenHash: sha256(newRaw),
      userId: user.id,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
  });

  await prisma.refreshToken.update({
    where: { id: record.id },
    data: { revokedAt: new Date(), replacedBy: created.id },
  });

  return {
    userId: user.id,
    role: user.role,
    accessToken: await signAccessToken(user.id, user.role, user.hospitalId!),
    refreshToken: newRaw,
  };
}

/** Revoke a single refresh token (logout on this device). No-op if unknown. */
export async function revokeRefreshToken(rawToken: string): Promise<void> {
  const tokenHash = sha256(rawToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Revoke every active refresh token for a user (logout everywhere). */
export async function revokeAllForUser(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
