import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma, QueueStatus } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { transitionQueueStatus } from '../services/queue.service';

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfTomorrow = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

/** Live front-desk queue — read-only. Reception never transitions status directly. */
export const listQueue = async (req: Request, res: Response) => {
  try {
    const { status, doctorId } = req.query;
    const now = new Date();

    const where: Prisma.QueueEntryWhereInput = {
      isDeleted: false,
      hospitalId: req.user!.hospitalId,
      queuedAt: { gte: startOfDay(now), lt: startOfTomorrow(now) },
    };

    if (typeof status === 'string' && status in QueueStatus) {
      where.status = status as QueueStatus;
    } else {
      // Default view excludes terminal states so the board only shows active work.
      where.status = { notIn: [QueueStatus.COMPLETED, QueueStatus.CANCELLED] };
    }

    if (typeof doctorId === 'string' && doctorId) where.doctorId = doctorId;

    const entries = await prisma.queueEntry.findMany({
      where,
      orderBy: { queuedAt: 'asc' },
      include: {
        patient: { select: { id: true, patientCode: true, firstName: true, lastName: true, mobile: true } },
        doctor: { select: { id: true, username: true, fullName: true, specialization: true } },
        opVisit: { select: { id: true, opNumber: true, status: true } },
      },
    });

    res.json(entries);
  } catch (error) {
    console.error('[queue.list] error', error);
    res.status(500).json({ error: 'Failed to load queue' });
  }
};

/** DOCTOR marks a waiting/in-consultation patient as skipped (e.g. stepped out) — a terminal state parallel to CANCELLED. */
export const skipQueueEntry = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const entry = await prisma.queueEntry.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!entry || entry.isDeleted) {
      res.status(404).json({ error: 'Queue entry not found' });
      return;
    }
    if (req.user!.role === 'DOCTOR' && entry.doctorId && entry.doctorId !== req.user!.userId) {
      res.status(403).json({ error: 'Not your patient' });
      return;
    }
    const skippable: QueueStatus[] = [QueueStatus.WAITING, QueueStatus.WITH_DOCTOR];
    if (!skippable.includes(entry.status)) {
      res.status(400).json({ error: `Cannot skip from queue status ${entry.status}` });
      return;
    }

    const updated = await transitionQueueStatus(entry.id, QueueStatus.SKIPPED);
    await logAudit(req.user!.userId, 'QUEUE_ENTRY_SKIPPED', 'DOCTOR_CONSULTATION', { status: entry.status }, { status: 'SKIPPED' }, req.ip, req.headers['user-agent']);
    res.json(updated);
  } catch (error) {
    console.error('[queue.skip] error', error);
    res.status(500).json({ error: 'Failed to skip queue entry' });
  }
};
