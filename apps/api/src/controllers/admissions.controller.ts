import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { HttpError, isHttpError } from '../utils/http-error';

export const admitPatient = async (req: Request, res: Response) => {
  try {
    const { patientId, admittingDoctorId, reasonForAdmission, bedId, expectedDischargeDate, recommendationId } = req.body;

    const bed = await prisma.bed.findUnique({ where: { id: bedId, isDeleted: false } });
    if (!bed || bed.status !== 'AVAILABLE') {
      res.status(400).json({ error: 'Selected bed is not available' });
      return;
    }

    let recommendation = null;
    if (recommendationId) {
      recommendation = await prisma.admissionRecommendation.findUnique({ where: { id: recommendationId } });
      if (!recommendation || recommendation.status !== 'PENDING') {
        res.status(400).json({ error: 'Admission recommendation is not pending' });
        return;
      }
    }

    const count = await prisma.admission.count();
    const admissionNumber = `IP-2026${String(count + 1).padStart(5, '0')}`;

    const admission = await prisma.$transaction(async (tx) => {
      const newAdm = await tx.admission.create({
        data: {
          admissionNumber,
          patientId,
          admittingDoctorId,
          reasonForAdmission,
          bedId,
          expectedDischargeDate: expectedDischargeDate ? new Date(expectedDischargeDate) : null
        }
      });

      // Claim the bed only while it is still AVAILABLE. The earlier check above
      // is a fast, friendly failure; this conditional update is the one that
      // makes it impossible for two admissions to take the same bed.
      const claimed = await tx.bed.updateMany({
        where: { id: bedId, isDeleted: false, status: 'AVAILABLE' },
        data: { status: 'OCCUPIED' }
      });
      if (claimed.count !== 1) {
        throw new HttpError(409, 'Selected bed is no longer available', 'BED_UNAVAILABLE');
      }

      if (recommendation) {
        await tx.admissionRecommendation.update({
          where: { id: recommendation.id },
          data: { status: 'ADMITTED', admissionId: newAdm.id },
        });
      }

      return newAdm;
    });

    await logAudit(req.user!.userId, 'ADMIT_PATIENT', 'ADMISSIONS', null, admission, req.ip as string);

    res.status(201).json(admission);
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[admissions.admit] error', error);
    res.status(500).json({ error: 'Failed to admit patient' });
  }
};

export const getAdmissionRecommendations = async (req: Request, res: Response) => {
  try {
    const { status = 'PENDING' } = req.query;
    const recommendations = await prisma.admissionRecommendation.findMany({
      where: { isDeleted: false, ...(status !== 'all' ? { status: status as any } : {}) },
      include: {
        patient: { select: { id: true, patientCode: true, firstName: true, lastName: true, mobile: true } },
        consultation: { select: { id: true, diagnosis: true, doctor: { select: { username: true, fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(recommendations);
  } catch (error) {
    console.error('[admissions.recommendations] error', error);
    res.status(500).json({ error: 'Failed to fetch admission recommendations' });
  }
};

export const getAdmissions = async (req: Request, res: Response) => {
  try {
    const admissions = await prisma.admission.findMany({
      where: { isDeleted: false },
      include: {
        patient: true,
        bed: { include: { room: true } }
      },
      orderBy: { admissionDate: 'desc' }
    });
    res.json(admissions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch admissions' });
  }
};

export const transferBed = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { newBedId } = req.body;

    const admission = await prisma.admission.findUnique({ where: { id, isDeleted: false } });
    if (!admission || admission.status === 'DISCHARGED') {
      res.status(400).json({ error: 'Invalid admission' });
      return;
    }

    const newBed = await prisma.bed.findUnique({ where: { id: newBedId, isDeleted: false } });
    if (!newBed || newBed.status !== 'AVAILABLE') {
      res.status(400).json({ error: 'Selected bed is not available' });
      return;
    }

    const oldBedId = admission.bedId;

    await prisma.$transaction(async (tx) => {
      // Claim the new bed first, and only while it is still AVAILABLE, so two
      // transfers (or a transfer and an admission) cannot land on one bed.
      const claimed = await tx.bed.updateMany({
        where: { id: newBedId, isDeleted: false, status: 'AVAILABLE' },
        data: { status: 'OCCUPIED' }
      });
      if (claimed.count !== 1) {
        throw new HttpError(409, 'Selected bed is no longer available', 'BED_UNAVAILABLE');
      }
      await tx.bed.update({ where: { id: oldBedId }, data: { status: 'AVAILABLE' } });
      await tx.admission.update({ where: { id }, data: { bedId: newBedId } });
    });

    await logAudit(req.user!.userId, 'TRANSFER_BED', 'ADMISSIONS', { oldBedId }, { newBedId }, req.ip as string);

    res.json({ message: 'Patient transferred successfully' });
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[admissions.transfer] error', error);
    res.status(500).json({ error: 'Failed to transfer patient' });
  }
};

export const dischargePatient = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { paymentMode } = req.body;

    const admission = await prisma.admission.findUnique({ 
      where: { id, isDeleted: false },
      include: { bed: { include: { room: true } } }
    });

    if (!admission || admission.status === 'DISCHARGED') {
      res.status(400).json({ error: 'Invalid or already discharged admission' });
      return;
    }

    const now = new Date();
    const msPerDay = 1000 * 60 * 60 * 24;
    const daysAdmitted = Math.max(1, Math.ceil((now.getTime() - admission.admissionDate.getTime()) / msPerDay));
    const totalAmount = daysAdmitted * num(admission.bed.room.dailyCharge);

    const count = await prisma.dischargeBill.count();
    const billNumber = `DIS-2026${String(count + 1).padStart(5, '0')}`;

    const discharge = await prisma.$transaction(async (tx) => {
      await tx.admission.update({
        where: { id },
        data: { status: 'DISCHARGED', dischargeDate: now }
      });

      await tx.bed.update({
        where: { id: admission.bedId },
        data: { status: 'AVAILABLE' }
      });

      const bill = await tx.dischargeBill.create({
        data: {
          billNumber,
          patientId: admission.patientId,
          admissionId: id,
          totalAmount,
          paymentMode: paymentMode || 'CASH',
          status: 'PAID'
        }
      });

      const txn = await tx.transaction.count();
      await tx.transaction.create({
        data: {
          transactionNumber: `TXN-${String(txn + 1).padStart(6, '0')}`,
          category: 'Admission Revenue',
          amount: totalAmount,
          paymentMode: paymentMode || 'CASH',
          sourceModule: 'ADMISSIONS'
        }
      });

      return bill;
    });

    await logAudit(req.user!.userId, 'DISCHARGE_PATIENT', 'ADMISSIONS', { admissionId: id }, discharge, req.ip as string);

    res.json({ message: 'Patient discharged successfully', bill: discharge });
  } catch (error) {
    console.error('[admissions.discharge] error', error);
    res.status(500).json({ error: 'Failed to discharge patient' });
  }
};

export const downloadDischargeBillPDF = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const admission = await prisma.admission.findUnique({
      where: { id: id as string },
      include: { patient: true, dischargeBill: true },
    });

    if (!admission || !admission.dischargeBill) {
      res.status(404).json({ error: 'Discharge bill not found' });
      return;
    }

    const { generateDischargeBillPDF } = await import('../services/pdf.service');
    const { getHospitalProfile, hospitalAddressLine } = await import('../services/hospital.service');
    const hospital = await getHospitalProfile(req.user?.hospitalId);
    const pdfBuffer = await generateDischargeBillPDF({
      hospital: hospital && { ...hospital, addressLine: hospitalAddressLine(hospital) },
      billNumber: admission.dischargeBill.billNumber,
      billDate: admission.dischargeBill.createdAt,
      patientName: `${admission.patient.firstName} ${admission.patient.lastName}`,
      patientCode: admission.patient.patientCode,
      patientMobile: admission.patient.mobile,
      admissionNumber: admission.admissionNumber,
      admissionDate: admission.admissionDate,
      dischargeDate: admission.dischargeDate,
      reasonForAdmission: admission.reasonForAdmission,
      totalAmount: admission.dischargeBill.totalAmount,
      paymentMode: admission.dischargeBill.paymentMode,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=discharge-bill-${admission.dischargeBill.billNumber}.pdf`);
    res.send(pdfBuffer);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate discharge bill PDF' });
  }
};