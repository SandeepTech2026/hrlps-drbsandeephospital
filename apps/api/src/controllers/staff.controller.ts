import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import prisma from '../config/db';
import { Role, Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { revokeAllForUser } from '../services/token.service';

/**
 * Staff directory
 * -----------------------------------------------------------------------------
 * Unified CRUD over the User model for the four operational roles (Doctor,
 * Receptionist, Pharmacist, Lab Technician). SUPER_ADMIN accounts are
 * intentionally out of scope here — they're created via /api/auth/users so
 * this surface can never be used to mint another owner-level account.
 */

const STAFF_ROLES: Role[] = [Role.DOCTOR, Role.RECEPTIONIST, Role.PHARMACIST, Role.LAB_TECHNICIAN];

const PUBLIC_SELECT = {
  id: true,
  username: true,
  fullName: true,
  email: true,
  phone: true,
  specialization: true,
  registrationNumber: true,
  role: true,
  branchId: true,
  departmentId: true,
  isDeleted: true,
  createdAt: true,
  branch: { select: { id: true, name: true, code: true } },
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

/** A doctor's medical council registration number, printed on prescriptions. Empty text clears it. */
function cleanRegistrationNumber(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, 60);
  return text || null;
}

function isValidRole(role: unknown): role is Role {
  return typeof role === 'string' && STAFF_ROLES.includes(role as Role);
}

export const listStaff = async (req: Request, res: Response) => {
  try {
    const { role, departmentId, branchId, search, status = 'active', page = '1', pageSize = '20' } = req.query;

    const where: Prisma.UserWhereInput = { 
      role: { in: STAFF_ROLES },
      hospitalId: req.user!.hospitalId,
    };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;
    // status === 'all' -> no filter

    if (isValidRole(role)) where.role = role;
    if (typeof departmentId === 'string' && departmentId) where.departmentId = departmentId;
    if (typeof branchId === 'string' && branchId) where.branchId = branchId;

    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { username: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ];
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const sizeNum = Math.min(100, Math.max(1, parseInt(String(pageSize), 10) || 20));

    const [data, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: PUBLIC_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
      }),
      prisma.user.count({ where }),
    ]);

    res.json({ data, total, page: pageNum, pageSize: sizeNum });
  } catch (error) {
    console.error('[staff.list] error', error);
    res.status(500).json({ error: 'Failed to load staff' });
  }
};

export const getStaff = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findFirst({
      where: { 
        id: String(req.params.id), 
        role: { in: STAFF_ROLES },
        hospitalId: req.user!.hospitalId,
      },
      select: PUBLIC_SELECT,
    });
    if (!user) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load staff member' });
  }
};

export const createStaff = async (req: Request, res: Response) => {
  try {
    const { username, password, role, fullName, email, phone, specialization, registrationNumber, branchId, departmentId } = req.body;

    if (!username || !password || !role) {
      res.status(400).json({ error: 'username, password and role are required' });
      return;
    }
    // The full name is what is printed on receipts, prescriptions and bills
    // and shown in reports. Without it only the sign-in name could be shown.
    if (typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'Full name is required' });
      return;
    }
    if (!isValidRole(role)) {
      res.status(400).json({ error: `role must be one of: ${STAFF_ROLES.join(', ')}` });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      res.status(400).json({ error: 'Username already exists' });
      return;
    }
    if (email) {
      const emailTaken = await prisma.user.findUnique({ where: { email } });
      if (emailTaken) {
        res.status(400).json({ error: 'Email already in use' });
        return;
      }
    }

    const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));

    const created = await prisma.user.create({
      data: {
        username,
        passwordHash,
        role,
        fullName: fullName.trim(),
        email: email || null,
        phone: phone || null,
        specialization: specialization || null,
        registrationNumber: cleanRegistrationNumber(registrationNumber),
        branchId: branchId || null,
        departmentId: departmentId || null,
        hospitalId: req.user!.hospitalId,
      },
      select: PUBLIC_SELECT,
    });

    await logAudit(req.user!.userId, 'CREATE_STAFF', 'STAFF', null, created, req.ip);

    res.status(201).json(created);
  } catch (error) {
    console.error('[staff.create] error', error);
    res.status(500).json({ error: 'Failed to create staff member' });
  }
};

export const updateStaff = async (req: Request, res: Response) => {
  try {
    const existing = await prisma.user.findFirst({
      where: { 
        id: String(req.params.id), 
        role: { in: STAFF_ROLES },
        hospitalId: req.user!.hospitalId,
      },
      select: PUBLIC_SELECT,
    });
    if (!existing) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    const { role, fullName, email, phone, specialization, registrationNumber, branchId, departmentId } = req.body;

    if (fullName !== undefined && (typeof fullName !== 'string' || !fullName.trim())) {
      res.status(400).json({ error: 'Full name is required' });
      return;
    }

    if (role !== undefined && !isValidRole(role)) {
      res.status(400).json({ error: `role must be one of: ${STAFF_ROLES.join(', ')}` });
      return;
    }
    if (email && email !== existing.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email } });
      if (emailTaken) {
        res.status(400).json({ error: 'Email already in use' });
        return;
      }
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(role !== undefined && { role }),
        ...(fullName !== undefined && { fullName: fullName.trim() }),
        ...(registrationNumber !== undefined && { registrationNumber: cleanRegistrationNumber(registrationNumber) }),
        ...(email !== undefined && { email: email || null }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(specialization !== undefined && { specialization: specialization || null }),
        ...(branchId !== undefined && { branchId: branchId || null }),
        ...(departmentId !== undefined && { departmentId: departmentId || null }),
      },
      select: PUBLIC_SELECT,
    });

    await logAudit(req.user!.userId, 'UPDATE_STAFF', 'STAFF', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[staff.update] error', error);
    res.status(500).json({ error: 'Failed to update staff member' });
  }
};

export const deactivateStaff = async (req: Request, res: Response) => {
  try {
    if (req.user!.userId === String(req.params.id)) {
      res.status(400).json({ error: 'You cannot deactivate your own account' });
      return;
    }

    const existing = await prisma.user.findFirst({
      where: { 
        id: String(req.params.id), 
        role: { in: STAFF_ROLES },
        hospitalId: req.user!.hospitalId,
      },
    });
    if (!existing) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: { isDeleted: true },
      select: PUBLIC_SELECT,
    });

    // Deactivation must end any live sessions immediately, not just block new logins.
    await revokeAllForUser(existing.id);

    await logAudit(req.user!.userId, 'DEACTIVATE_STAFF', 'STAFF', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[staff.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate staff member' });
  }
};

export const reactivateStaff = async (req: Request, res: Response) => {
  try {
    const existing = await prisma.user.findFirst({
      where: { 
        id: String(req.params.id), 
        role: { in: STAFF_ROLES },
        hospitalId: req.user!.hospitalId,
      },
    });
    if (!existing) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: { isDeleted: false },
      select: PUBLIC_SELECT,
    });

    await logAudit(req.user!.userId, 'REACTIVATE_STAFF', 'STAFF', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[staff.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate staff member' });
  }
};

export const resetStaffPassword = async (req: Request, res: Response) => {
  try {
    const existing = await prisma.user.findFirst({
      where: { 
        id: String(req.params.id), 
        role: { in: STAFF_ROLES },
        hospitalId: req.user!.hospitalId,
      },
    });
    if (!existing) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    // Admin-forced reset: generate a strong temporary password if the caller
    // didn't supply one, so the admin always has something to hand off.
    const newPassword: string = req.body.newPassword || crypto.randomBytes(9).toString('base64url');
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, await bcrypt.genSalt(10));
    await prisma.user.update({ where: { id: existing.id }, data: { passwordHash } });

    // Force re-login everywhere so the old password can't keep a session alive.
    await revokeAllForUser(existing.id);

    await logAudit(req.user!.userId, 'RESET_STAFF_PASSWORD', 'STAFF', null, { userId: existing.id }, req.ip);

    res.json({ message: 'Password reset', temporaryPassword: newPassword });
  } catch (error) {
    console.error('[staff.resetPassword] error', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
};
