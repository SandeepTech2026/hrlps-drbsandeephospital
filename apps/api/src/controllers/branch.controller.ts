import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';

/**
 * Branch catalog management. Distinct from GET /api/lookups/branches (a
 * lightweight active-only list used to populate selects elsewhere) — this is
 * the full CRUD surface for the Super Admin catalog screen.
 *
 * Invariant enforced here: exactly one branch is ever `isPrimary` at a time.
 * Setting a branch primary unsets it on every other branch; the current
 * primary branch cannot be deactivated (an admin must reassign primary
 * first), since the system otherwise loses its default location.
 */

const BRANCH_SELECT = {
  id: true,
  name: true,
  code: true,
  address: true,
  city: true,
  phone: true,
  email: true,
  isPrimary: true,
  isActive: true,
  isDeleted: true,
  createdAt: true,
} satisfies Prisma.BranchSelect;

export const listBranches = async (req: Request, res: Response) => {
  try {
    const { status = 'active', search } = req.query;
    const where: Prisma.BranchWhereInput = { hospitalId: req.user!.hospitalId };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;

    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }];
    }

    const branches = await prisma.branch.findMany({
      where,
      select: BRANCH_SELECT,
      orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
    });

    res.json(branches);
  } catch (error) {
    console.error('[branch.list] error', error);
    res.status(500).json({ error: 'Failed to load branches' });
  }
};

export const createBranch = async (req: Request, res: Response) => {
  try {
    const { name, code, address, city, phone, email, isPrimary } = req.body;
    if (!name || !code) {
      res.status(400).json({ error: 'name and code are required' });
      return;
    }

    const existing = await prisma.branch.findUnique({ where: { code } });
    if (existing) {
      res.status(400).json({ error: 'Branch code already exists' });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
      if (isPrimary) {
        await tx.branch.updateMany({ where: { isPrimary: true, hospitalId: req.user!.hospitalId }, data: { isPrimary: false } });
      }
      return tx.branch.create({
        data: {
          hospitalId: req.user!.hospitalId,
          name,
          code,
          address: address || null,
          city: city || null,
          phone: phone || null,
          email: email || null,
          isPrimary: !!isPrimary,
        },
        select: BRANCH_SELECT,
      });
    });

    await logAudit(req.user!.userId, 'CREATE_BRANCH', 'BRANCH', null, created, req.ip);

    res.status(201).json(created);
  } catch (error) {
    console.error('[branch.create] error', error);
    res.status(500).json({ error: 'Failed to create branch' });
  }
};

export const updateBranch = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.branch.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Branch not found' });
      return;
    }

    const { name, code, address, city, phone, email, isPrimary } = req.body;

    if (code && code !== existing.code) {
      const codeTaken = await prisma.branch.findUnique({ where: { code } });
      if (codeTaken) {
        res.status(400).json({ error: 'Branch code already exists' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (isPrimary === true && !existing.isPrimary) {
        await tx.branch.updateMany({ where: { isPrimary: true, hospitalId: req.user!.hospitalId }, data: { isPrimary: false } });
      }
      return tx.branch.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(code !== undefined && { code }),
          ...(address !== undefined && { address: address || null }),
          ...(city !== undefined && { city: city || null }),
          ...(phone !== undefined && { phone: phone || null }),
          ...(email !== undefined && { email: email || null }),
          ...(isPrimary !== undefined && { isPrimary: !!isPrimary }),
        },
        select: BRANCH_SELECT,
      });
    });

    await logAudit(req.user!.userId, 'UPDATE_BRANCH', 'BRANCH', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[branch.update] error', error);
    res.status(500).json({ error: 'Failed to update branch' });
  }
};

export const deactivateBranch = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.branch.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Branch not found' });
      return;
    }
    if (existing.isPrimary) {
      res.status(400).json({ error: 'Cannot deactivate the primary branch — assign another branch as primary first' });
      return;
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: { isDeleted: true, isActive: false },
      select: BRANCH_SELECT,
    });

    await logAudit(req.user!.userId, 'DEACTIVATE_BRANCH', 'BRANCH', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[branch.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate branch' });
  }
};

export const reactivateBranch = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.branch.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Branch not found' });
      return;
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: { isDeleted: false, isActive: true },
      select: BRANCH_SELECT,
    });

    await logAudit(req.user!.userId, 'REACTIVATE_BRANCH', 'BRANCH', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[branch.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate branch' });
  }
};
