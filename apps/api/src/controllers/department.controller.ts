import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';

/**
 * Department catalog management. Distinct from GET /api/lookups/departments
 * (a lightweight active-only list used to populate selects) — this is the
 * full CRUD surface for the Super Admin catalog screen.
 */

const DEPARTMENT_SELECT = {
  id: true,
  name: true,
  code: true,
  description: true,
  branchId: true,
  headDoctorId: true,
  isActive: true,
  isDeleted: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
  headDoctor: { select: { id: true, username: true, fullName: true } },
} satisfies Prisma.DepartmentSelect;

export const listDepartments = async (req: Request, res: Response) => {
  try {
    const { status = 'active', search } = req.query;
    const where: Prisma.DepartmentWhereInput = { hospitalId: req.user!.hospitalId };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;

    if (typeof search === 'string' && search.trim()) {
      where.OR = [
        { name: { contains: search.trim(), mode: 'insensitive' } },
        { code: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    const departments = await prisma.department.findMany({
      where,
      select: DEPARTMENT_SELECT,
      orderBy: { name: 'asc' },
    });

    res.json(departments);
  } catch (error) {
    console.error('[department.list] error', error);
    res.status(500).json({ error: 'Failed to load departments' });
  }
};

export const createDepartment = async (req: Request, res: Response) => {
  try {
    const { name, code, description, branchId, headDoctorId } = req.body;
    if (!name || !code) {
      res.status(400).json({ error: 'name and code are required' });
      return;
    }

    const existing = await prisma.department.findUnique({ where: { code } });
    if (existing) {
      res.status(400).json({ error: 'Department code already exists' });
      return;
    }

    const created = await prisma.department.create({
      data: {
        hospitalId: req.user!.hospitalId,
        name,
        code,
        description: description || null,
        branchId: branchId || null,
        headDoctorId: headDoctorId || null,
      },
      select: DEPARTMENT_SELECT,
    });

    await logAudit(req.user!.userId, 'CREATE_DEPARTMENT', 'DEPARTMENT', null, created, req.ip);

    res.status(201).json(created);
  } catch (error) {
    console.error('[department.create] error', error);
    res.status(500).json({ error: 'Failed to create department' });
  }
};

export const updateDepartment = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.department.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Department not found' });
      return;
    }

    const { name, code, description, branchId, headDoctorId } = req.body;

    if (code && code !== existing.code) {
      const codeTaken = await prisma.department.findUnique({ where: { code } });
      if (codeTaken) {
        res.status(400).json({ error: 'Department code already exists' });
        return;
      }
    }

    const updated = await prisma.department.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(code !== undefined && { code }),
        ...(description !== undefined && { description: description || null }),
        ...(branchId !== undefined && { branchId: branchId || null }),
        ...(headDoctorId !== undefined && { headDoctorId: headDoctorId || null }),
      },
      select: DEPARTMENT_SELECT,
    });

    await logAudit(req.user!.userId, 'UPDATE_DEPARTMENT', 'DEPARTMENT', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[department.update] error', error);
    res.status(500).json({ error: 'Failed to update department' });
  }
};

export const deactivateDepartment = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.department.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Department not found' });
      return;
    }

    const updated = await prisma.department.update({
      where: { id },
      data: { isDeleted: true, isActive: false },
      select: DEPARTMENT_SELECT,
    });

    await logAudit(req.user!.userId, 'DEACTIVATE_DEPARTMENT', 'DEPARTMENT', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[department.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate department' });
  }
};

export const reactivateDepartment = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.department.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Department not found' });
      return;
    }

    const updated = await prisma.department.update({
      where: { id },
      data: { isDeleted: false, isActive: true },
      select: DEPARTMENT_SELECT,
    });

    await logAudit(req.user!.userId, 'REACTIVATE_DEPARTMENT', 'DEPARTMENT', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[department.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate department' });
  }
};
