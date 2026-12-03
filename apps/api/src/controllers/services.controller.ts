import { Request, Response } from 'express';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { ServiceType, Prisma } from '@prisma/client';
import { isNonNegativeNumber } from '../utils/validation';

// Lab tests carry extra details (code, sample, normal range) and are kept on
// the Lab Tests list, which creates and updates their service row itself.
const LAB_TEST_MESSAGE = 'Lab tests are added and changed on the Lab Tests list.';

export const addService = async (req: Request, res: Response) => {
  try {
    const { name, type, price } = req.body;

    if (type === ServiceType.LAB_TEST) {
      res.status(400).json({ error: LAB_TEST_MESSAGE, code: 'MANAGED_AS_LAB_TEST' });
      return;
    }
    if (typeof name !== 'string' || !name.trim() || !Object.values(ServiceType).includes(type) || !isNonNegativeNumber(price)) {
      res.status(400).json({ error: 'name, a valid type and a price of zero or more are required' });
      return;
    }

    const service = await prisma.service.create({
      data: {
        hospitalId: req.user!.hospitalId,
        name,
        type: type as ServiceType,
        price
      }
    });

    await logAudit(
      req.user!.userId,
      'ADD_SERVICE',
      'SERVICES_CATALOG',
      null,
      service,
      req.ip as string
    );

    res.status(201).json(service);
  } catch (error) {
    res.status(500).json({ error: 'Failed to add service' });
  }
};

// Kept as a flat array (no pagination wrapper) — consultations/lab pages
// across every role app depend on iterating this directly.
export const getServices = async (req: Request, res: Response) => {
  try {
    const { status = 'active', type, search } = req.query;
    const where: Prisma.ServiceWhereInput = { hospitalId: req.user!.hospitalId };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;
    // status === 'all' -> no filter

    if (typeof type === 'string' && type) where.type = type as ServiceType;
    if (typeof search === 'string' && search.trim()) {
      where.name = { contains: search.trim(), mode: 'insensitive' };
    }

    const services = await prisma.service.findMany({
      where,
      orderBy: { name: 'asc' }
    });
    res.json(services);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch services' });
  }
};

export const updateService = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.service.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    if (existing.type === ServiceType.LAB_TEST) {
      res.status(400).json({ error: LAB_TEST_MESSAGE, code: 'MANAGED_AS_LAB_TEST' });
      return;
    }

    const { name, type, price } = req.body;
    if (type === ServiceType.LAB_TEST) {
      res.status(400).json({ error: LAB_TEST_MESSAGE, code: 'MANAGED_AS_LAB_TEST' });
      return;
    }
    if (price !== undefined && !isNonNegativeNumber(price)) {
      res.status(400).json({ error: 'price must be a number that is zero or more' });
      return;
    }

    const updated = await prisma.service.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type: type as ServiceType }),
        ...(price !== undefined && { price }),
      },
    });

    await logAudit(req.user!.userId, 'UPDATE_SERVICE', 'SERVICES_CATALOG', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[service.update] error', error);
    res.status(500).json({ error: 'Failed to update service' });
  }
};

export const deactivateService = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.service.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    if (existing.type === ServiceType.LAB_TEST) {
      res.status(400).json({ error: LAB_TEST_MESSAGE, code: 'MANAGED_AS_LAB_TEST' });
      return;
    }

    const updated = await prisma.service.update({
      where: { id },
      data: { isDeleted: true, isActive: false },
    });

    await logAudit(req.user!.userId, 'DEACTIVATE_SERVICE', 'SERVICES_CATALOG', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[service.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate service' });
  }
};

export const reactivateService = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.service.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    if (existing.type === ServiceType.LAB_TEST) {
      res.status(400).json({ error: LAB_TEST_MESSAGE, code: 'MANAGED_AS_LAB_TEST' });
      return;
    }

    const updated = await prisma.service.update({
      where: { id },
      data: { isDeleted: false, isActive: true },
    });

    await logAudit(req.user!.userId, 'REACTIVATE_SERVICE', 'SERVICES_CATALOG', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[service.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate service' });
  }
};

export const updateServicePrice = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { price } = req.body;

    const oldService = await prisma.service.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!oldService) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    if (oldService.type === ServiceType.LAB_TEST) {
      res.status(400).json({ error: LAB_TEST_MESSAGE, code: 'MANAGED_AS_LAB_TEST' });
      return;
    }

    const updated = await prisma.service.update({
      where: { id: id as string },
      data: { price }
    });

    await logAudit(
      req.user!.userId,
      'UPDATE_SERVICE_PRICE',
      'SERVICES_CATALOG',
      { price: oldService.price },
      { price },
      req.ip as string
    );

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update service' });
  }
};
