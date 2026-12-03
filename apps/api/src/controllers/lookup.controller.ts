import { Request, Response } from 'express';
import prisma from '../config/db';

/**
 * Read-only catalog lookups for populating selects (staff form, future
 * appointment/lab-test screens). Full Department/Branch CRUD management
 * lands in a later increment — this is intentionally list-only.
 */

export const listDepartments = async (req: Request, res: Response) => {
  try {
    const departments = await prisma.department.findMany({
      where: { isDeleted: false, isActive: true, hospitalId: req.user!.hospitalId },
      select: { id: true, name: true, code: true, branchId: true },
      orderBy: { name: 'asc' },
    });
    res.json(departments);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load departments' });
  }
};

export const listBranches = async (req: Request, res: Response) => {
  try {
    const branches = await prisma.branch.findMany({
      where: { isDeleted: false, isActive: true, hospitalId: req.user!.hospitalId },
      select: { id: true, name: true, code: true, isPrimary: true },
      orderBy: { name: 'asc' },
    });
    res.json(branches);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load branches' });
  }
};
