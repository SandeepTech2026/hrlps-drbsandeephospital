import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma, AppointmentStatus } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { nextAppointmentNumber } from '../services/sequence.service';
import { todayIST } from '../utils/validation';

/**
 * Appointment scheduling. Unlike the catalog resources, appointments don't
 * use a soft-delete/reactivate lifecycle — cancellation is a status
 * transition (CANCELLED), not an archive, since the record stays part of
 * the patient's and doctor's schedule history either way.
 */

const APPOINTMENT_INCLUDE = {
  patient: { select: { id: true, patientCode: true, firstName: true, lastName: true, mobile: true } },
  doctor: { select: { id: true, username: true, fullName: true } },
  department: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
} satisfies Prisma.AppointmentInclude;

const VALID_STATUSES: AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

export const listAppointments = async (req: Request, res: Response) => {
  try {
    const { from, to, doctorId, departmentId, status, search, page = '1', pageSize = '50' } = req.query;
    const where: Prisma.AppointmentWhereInput = { isDeleted: false, hospitalId: req.user!.hospitalId };

    if (typeof from === 'string' && from) where.scheduledAt = { ...(where.scheduledAt as object), gte: new Date(from) };
    if (typeof to === 'string' && to) where.scheduledAt = { ...(where.scheduledAt as object), lte: new Date(to) };
    if (typeof doctorId === 'string' && doctorId) where.doctorId = doctorId;
    if (typeof departmentId === 'string' && departmentId) where.departmentId = departmentId;
    if (typeof status === 'string' && status) where.status = status as AppointmentStatus;

    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { appointmentNumber: { contains: q, mode: 'insensitive' } },
        { patient: { firstName: { contains: q, mode: 'insensitive' } } },
        { patient: { lastName: { contains: q, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const sizeNum = Math.min(200, Math.max(1, parseInt(String(pageSize), 10) || 50));

    const [data, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: APPOINTMENT_INCLUDE,
        orderBy: { scheduledAt: 'asc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
      }),
      prisma.appointment.count({ where }),
    ]);

    res.json({ data, total, page: pageNum, pageSize: sizeNum });
  } catch (error) {
    console.error('[appointment.list] error', error);
    res.status(500).json({ error: 'Failed to load appointments' });
  }
};

export const createAppointment = async (req: Request, res: Response) => {
  try {
    const { patientId, doctorId, departmentId, branchId, scheduledAt, durationMinutes, reason, notes } = req.body;

    if (!patientId || !doctorId || !scheduledAt) {
      res.status(400).json({ error: 'patientId, doctorId and scheduledAt are required' });
      return;
    }

    const [patient, doctor] = await Promise.all([
      prisma.patient.findFirst({ where: { id: patientId, hospitalId: req.user!.hospitalId } }),
      prisma.user.findFirst({ where: { id: doctorId, hospitalId: req.user!.hospitalId } }),
    ]);
    if (!patient || patient.isDeleted) {
      res.status(400).json({ error: 'Patient not found' });
      return;
    }
    if (!doctor || doctor.isDeleted || doctor.role !== 'DOCTOR') {
      res.status(400).json({ error: 'Doctor not found' });
      return;
    }

    const hospitalId = req.user!.hospitalId;
    const created = await prisma.$transaction(async (tx) => tx.appointment.create({
      data: {
        hospitalId,
        appointmentNumber: await nextAppointmentNumber(tx, hospitalId, todayIST().slice(0, 4)),
        patientId,
        doctorId,
        departmentId: departmentId || null,
        branchId: branchId || null,
        scheduledAt: new Date(scheduledAt),
        durationMinutes: durationMinutes || 15,
        reason: reason || null,
        notes: notes || null,
      },
      include: APPOINTMENT_INCLUDE,
    }));

    await logAudit(req.user!.userId, 'CREATE_APPOINTMENT', 'APPOINTMENTS', null, created, req.ip);

    res.status(201).json(created);
  } catch (error) {
    console.error('[appointment.create] error', error);
    res.status(500).json({ error: 'Failed to create appointment' });
  }
};

export const updateAppointment = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.appointment.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Appointment not found' });
      return;
    }

    const { doctorId, departmentId, branchId, scheduledAt, durationMinutes, reason, notes } = req.body;

    if (doctorId) {
      const doctor = await prisma.user.findFirst({ where: { id: doctorId, hospitalId: req.user!.hospitalId } });
      if (!doctor || doctor.isDeleted || doctor.role !== 'DOCTOR') {
        res.status(400).json({ error: 'Doctor not found' });
        return;
      }
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        ...(doctorId !== undefined && { doctorId }),
        ...(departmentId !== undefined && { departmentId: departmentId || null }),
        ...(branchId !== undefined && { branchId: branchId || null }),
        ...(scheduledAt !== undefined && { scheduledAt: new Date(scheduledAt) }),
        ...(durationMinutes !== undefined && { durationMinutes }),
        ...(reason !== undefined && { reason: reason || null }),
        ...(notes !== undefined && { notes: notes || null }),
      },
      include: APPOINTMENT_INCLUDE,
    });

    await logAudit(req.user!.userId, 'UPDATE_APPOINTMENT', 'APPOINTMENTS', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[appointment.update] error', error);
    res.status(500).json({ error: 'Failed to update appointment' });
  }
};

export const updateAppointmentStatus = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { status } = req.body;

    if (!VALID_STATUSES.includes(status)) {
      res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
      return;
    }

    const existing = await prisma.appointment.findFirst({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Appointment not found' });
      return;
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: { status },
      include: APPOINTMENT_INCLUDE,
    });

    await logAudit(req.user!.userId, 'UPDATE_APPOINTMENT_STATUS', 'APPOINTMENTS', { status: existing.status }, { status }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[appointment.updateStatus] error', error);
    res.status(500).json({ error: 'Failed to update appointment status' });
  }
};
