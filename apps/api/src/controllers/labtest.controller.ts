import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma, ServiceType } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { isNonNegativeNumber } from '../utils/validation';

/**
 * Lab test catalog: the one list of lab tests.
 *
 * Every test has a billable Service of type LAB_TEST (LabTest.serviceId).
 * Doctors order that service and the lab bills it, so a test added, renamed,
 * repriced or switched off here changes what can be ordered and what is
 * charged. Lab tests cannot be edited from the Services list
 * (services.controller.ts refuses), so the two can never disagree.
 */

/**
 * Keeps the billable service of a lab test in step with the test: the same
 * name, price and active state. Doctors order, and the lab bills, from the
 * service, so this is what makes the Lab Tests list the single list.
 */
async function syncService(tx: Prisma.TransactionClient, test: { id: string; hospitalId: string; serviceId: string | null; name: string; price: Prisma.Decimal; isActive: boolean; isDeleted: boolean }) {
  const data = { name: test.name, price: test.price, isActive: test.isActive, isDeleted: test.isDeleted };
  if (test.serviceId) {
    await tx.service.update({ where: { id: test.serviceId }, data });
    return;
  }
  const service = await tx.service.create({ data: { ...data, hospitalId: test.hospitalId, type: ServiceType.LAB_TEST } });
  await tx.labTest.update({ where: { id: test.id }, data: { serviceId: service.id } });
}

export const listLabTests = async (req: Request, res: Response) => {
  try {
    const { status = 'active', category, search } = req.query;
    const where: Prisma.LabTestWhereInput = { hospitalId: req.user!.hospitalId };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;

    if (typeof category === 'string' && category) where.category = category;

    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }];
    }

    const labTests = await prisma.labTest.findMany({ where, orderBy: { name: 'asc' } });
    res.json(labTests);
  } catch (error) {
    console.error('[labtest.list] error', error);
    res.status(500).json({ error: 'Failed to load lab tests' });
  }
};

export const createLabTest = async (req: Request, res: Response) => {
  try {
    const { code, name, category, sampleType, unit, normalRange, price, turnaroundHours } = req.body;
    if (!code || !name || price === undefined) {
      res.status(400).json({ error: 'code, name and price are required' });
      return;
    }

    const existing = await prisma.labTest.findUnique({ where: { code } });
    if (existing) {
      res.status(400).json({ error: 'Lab test code already exists' });
      return;
    }

    if (!isNonNegativeNumber(price)) {
      res.status(400).json({ error: 'price must be a number that is zero or more' });
      return;
    }
    const hospitalId = req.user!.hospitalId;

    // The test and the service it is ordered and billed as are created
    // together, so a test on this list can always be ordered by the doctor.
    const created = await prisma.$transaction(async (tx) => {
      const service = await tx.service.create({ data: { hospitalId, name, type: ServiceType.LAB_TEST, price } });
      return tx.labTest.create({
        data: {
          hospitalId,
          serviceId: service.id,
          code,
          name,
          category: category || null,
          sampleType: sampleType || null,
          unit: unit || null,
          normalRange: normalRange || null,
          price,
          turnaroundHours: turnaroundHours ?? null,
        },
      });
    });

    await logAudit(req.user!.userId, 'CREATE_LABTEST', 'LABORATORY', null, created, req.ip);

    res.status(201).json(created);
  } catch (error) {
    console.error('[labtest.create] error', error);
    res.status(500).json({ error: 'Failed to create lab test' });
  }
};

export const updateLabTest = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.labTest.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Lab test not found' });
      return;
    }

    const { code, name, category, sampleType, unit, normalRange, price, turnaroundHours } = req.body;

    if (code && code !== existing.code) {
      const codeTaken = await prisma.labTest.findUnique({ where: { code } });
      if (codeTaken) {
        res.status(400).json({ error: 'Lab test code already exists' });
        return;
      }
    }

    if (price !== undefined && !isNonNegativeNumber(price)) {
      res.status(400).json({ error: 'price must be a number that is zero or more' });
      return;
    }
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      res.status(400).json({ error: 'name is required' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const test = await tx.labTest.update({
        where: { id },
        data: {
          ...(code !== undefined && { code }),
          ...(name !== undefined && { name }),
          ...(category !== undefined && { category: category || null }),
          ...(sampleType !== undefined && { sampleType: sampleType || null }),
          ...(unit !== undefined && { unit: unit || null }),
          ...(normalRange !== undefined && { normalRange: normalRange || null }),
          ...(price !== undefined && { price }),
          ...(turnaroundHours !== undefined && { turnaroundHours: turnaroundHours || null }),
        },
      });
      await syncService(tx, test);
      return test;
    });

    await logAudit(req.user!.userId, 'UPDATE_LABTEST', 'LABORATORY', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[labtest.update] error', error);
    res.status(500).json({ error: 'Failed to update lab test' });
  }
};

export const deactivateLabTest = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.labTest.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Lab test not found' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const test = await tx.labTest.update({ where: { id }, data: { isDeleted: true, isActive: false } });
      await syncService(tx, test);
      return test;
    });

    await logAudit(req.user!.userId, 'DEACTIVATE_LABTEST', 'LABORATORY', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[labtest.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate lab test' });
  }
};

export const reactivateLabTest = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.labTest.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Lab test not found' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const test = await tx.labTest.update({ where: { id }, data: { isDeleted: false, isActive: true } });
      await syncService(tx, test);
      return test;
    });

    await logAudit(req.user!.userId, 'REACTIVATE_LABTEST', 'LABORATORY', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[labtest.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate lab test' });
  }
};
