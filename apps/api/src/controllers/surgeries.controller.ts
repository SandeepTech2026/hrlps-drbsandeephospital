import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';

const SURGEON_SELECT = { id: true, username: true, fullName: true } satisfies Prisma.UserSelect;

export const scheduleSurgery = async (req: Request, res: Response) => {
  try {
    const { patientId, surgeonId, surgeryType, scheduledDate, estimatedCost } = req.body;

    const count = await prisma.surgery.count();
    const surgeryNumber = `SUR-${String(count + 1).padStart(3, '0')}`;

    const surgery = await prisma.surgery.create({
      data: {
        surgeryNumber,
        patientId,
        surgeonId,
        surgeryType,
        scheduledDate: new Date(scheduledDate),
        estimatedCost
      },
      include: { patient: true, surgeon: { select: SURGEON_SELECT } },
    });

    await logAudit(req.user!.userId, 'SCHEDULE_SURGERY', 'OT', null, surgery, req.ip as string);

    res.status(201).json(surgery);
  } catch (error) {
    res.status(500).json({ error: 'Failed to schedule surgery' });
  }
};

// Kept as a flat array (no pagination wrapper) — doctor-web's OT screen
// depends on iterating this directly. New filters are additive/opt-in.
export const getSurgeries = async (req: Request, res: Response) => {
  try {
    const { status, surgeonId, from, to, search } = req.query;
    const where: Prisma.SurgeryWhereInput = { isDeleted: false };

    if (typeof status === 'string' && status) where.status = status;
    if (typeof surgeonId === 'string' && surgeonId) where.surgeonId = surgeonId;
    if (typeof from === 'string' && from) where.scheduledDate = { ...(where.scheduledDate as object), gte: new Date(from) };
    if (typeof to === 'string' && to) where.scheduledDate = { ...(where.scheduledDate as object), lte: new Date(to) };
    if (typeof search === 'string' && search.trim()) {
      where.OR = [
        { surgeryType: { contains: search.trim(), mode: 'insensitive' } },
        { surgeryNumber: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    const surgeries = await prisma.surgery.findMany({
      where,
      include: { patient: true, surgeon: { select: SURGEON_SELECT } },
      orderBy: { scheduledDate: 'asc' }
    });
    res.json(surgeries);
  } catch (error) {
    console.error('[surgery.list] error', error);
    res.status(500).json({ error: 'Failed to fetch surgeries' });
  }
};

export const updateSurgery = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.surgery.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Surgery not found' });
      return;
    }

    const { surgeonId, surgeryType, scheduledDate, estimatedCost } = req.body;

    const updated = await prisma.surgery.update({
      where: { id },
      data: {
        ...(surgeonId !== undefined && { surgeonId }),
        ...(surgeryType !== undefined && { surgeryType }),
        ...(scheduledDate !== undefined && { scheduledDate: new Date(scheduledDate) }),
        ...(estimatedCost !== undefined && { estimatedCost }),
      },
      include: { patient: true, surgeon: { select: SURGEON_SELECT } },
    });

    await logAudit(req.user!.userId, 'UPDATE_SURGERY', 'OT', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[surgery.update] error', error);
    res.status(500).json({ error: 'Failed to update surgery' });
  }
};

export const updateSurgeryStatus = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { status } = req.body;

    const oldSurgery = await prisma.surgery.findUnique({ where: { id } });
    if (!oldSurgery) {
      res.status(404).json({ error: 'Surgery not found' });
      return;
    }

    const surgery = await prisma.surgery.update({
      where: { id },
      data: { status }
    });

    await logAudit(req.user!.userId, 'UPDATE_SURGERY_STATUS', 'OT', oldSurgery, surgery, req.ip as string);

    res.json(surgery);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update surgery status' });
  }
};
