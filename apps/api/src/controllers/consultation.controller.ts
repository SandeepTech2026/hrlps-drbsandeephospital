import { Request, Response } from 'express';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { generatePrescriptionPDF } from '../services/pdf.service';
import { PUBLIC_VERIFY_BASE_URL } from '../config/env';
import { getHospitalProfile, hospitalAddressLine } from '../services/hospital.service';
import { doctorName } from '../utils/format';
import { nextAppointmentNumber } from '../services/sequence.service';
import { todayIST } from '../utils/validation';
import { transitionQueueStatus, transitionPatientQueueStatus } from '../services/queue.service';
import { emitToAll } from '../services/socket.service';
import { isModuleEnabled } from '../config/modules';
import { createProcedureBill } from '../services/procedure.service';
import { ConsultationStatus, LabOrderPriority, Prisma, QueueStatus } from '@prisma/client';
import { maskName } from '../utils/privacy';

/**
 * Draft shape staged on Consultation.draftPayload while status=DRAFT.
 * Pharmacy/Lab's pending-to-bill queues read *any* Prescription/LabOrder row
 * that exists (no draft concept there), so medicines/lab orders/procedures
 * live here — invisible to every other module — until completeConsultation()
 * materializes the real rows. draftPayload is never cleared afterwards; it
 * remains the durable structured record used for the PDF/history display.
 */
interface DraftMedicine {
  medicineId?: string | null;
  medicineName: string;
  strength?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  morningDose?: number;
  afternoonDose?: number;
  nightDose?: number;
  quantity?: number;
  instructions?: string;
}
interface DraftLabOrder {
  serviceId: string;
  priority?: LabOrderPriority;
  instructions?: string;
}
interface DraftPayload {
  medicines?: DraftMedicine[];
  labOrders?: DraftLabOrder[];
  procedureServiceIds?: string[];
}

/**
 * Fields an amendment may correct. Deliberately excludes medicines/lab
 * orders — Pharmacy/Lab already hold their own copies of those by the time
 * a consultation completes and may have acted on them (dispensed, run the
 * test); rewriting them retroactively here would desync from what actually
 * happened. Amendments are for correcting the clinical documentation.
 */
const AMENDABLE_FIELDS = [
  'chiefComplaint', 'historyOfPresentIllness', 'pastMedicalHistory', 'examination',
  'diagnosis', 'diagnosisIcdCode', 'advice', 'notes',
  'temperature', 'pulse', 'bpSystolic', 'bpDiastolic', 'heightCm', 'weightKg', 'spo2', 'sugar',
] as const;
type AmendableField = (typeof AMENDABLE_FIELDS)[number];

const CONSULTATION_INCLUDE = {
  patient: true,
  doctor: { select: { id: true, username: true, fullName: true, specialization: true, registrationNumber: true, branchId: true } },
  prescriptions: { include: { items: true } },
  labOrders: { include: { service: true } },
  referralsOut: true,
  followUpAppointment: true,
  admissionRecommendations: true,
} satisfies Prisma.ConsultationInclude;

function parseDraft(value: Prisma.JsonValue | null): DraftPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as unknown as DraftPayload;
}

/** DOCTOR opens a WAITING queue token — creates (or resumes) the DRAFT consultation and moves the queue to WITH_DOCTOR. */
export const startConsultation = async (req: Request, res: Response) => {
  try {
    const { queueEntryId } = req.body;
    const doctorId = req.user!.userId;

    if (!queueEntryId) {
      res.status(400).json({ error: 'queueEntryId is required' });
      return;
    }

    const queueEntry = await prisma.queueEntry.findFirst({ where: { id: queueEntryId, hospitalId: req.user!.hospitalId } });
    if (!queueEntry || queueEntry.isDeleted) {
      res.status(404).json({ error: 'Queue entry not found' });
      return;
    }
    if (queueEntry.doctorId && queueEntry.doctorId !== doctorId) {
      res.status(403).json({ error: 'This patient is assigned to a different doctor' });
      return;
    }

    const existing = await prisma.consultation.findUnique({ where: { queueEntryId }, include: CONSULTATION_INCLUDE });
    if (existing) {
      if (existing.status === ConsultationStatus.COMPLETED) {
        res.status(400).json({ error: 'This consultation has already been completed' });
        return;
      }
      // Resume an in-progress draft — no queue transition needed, already WITH_DOCTOR.
      res.json(existing);
      return;
    }

    if (queueEntry.status !== QueueStatus.WAITING) {
      res.status(400).json({ error: `Cannot start consultation from queue status ${queueEntry.status}` });
      return;
    }

    const consultation = await prisma.$transaction(async (tx) => {
      if (!queueEntry.doctorId) {
        await tx.queueEntry.update({ where: { id: queueEntry.id }, data: { doctorId } });
        emitToAll('doctor:assigned', { opVisitId: queueEntry.opVisitId, doctorId, queueEntryId: queueEntry.id });
      }
      return tx.consultation.create({
        data: {
          patientId: queueEntry.patientId,
          doctorId,
          queueEntryId: queueEntry.id,
          status: ConsultationStatus.DRAFT,
          diagnosis: '',
          hospitalId: req.user!.hospitalId,
        },
        include: CONSULTATION_INCLUDE,
      });
    });

    await transitionQueueStatus(queueEntry.id, QueueStatus.WITH_DOCTOR);

    await logAudit(doctorId, 'CONSULTATION_STARTED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, patientId: queueEntry.patientId }, req.ip, req.headers['user-agent']);

    res.status(201).json(consultation);
  } catch (error) {
    console.error('[consultation.start] error', error);
    res.status(500).json({ error: 'Failed to start consultation' });
  }
};

export const getConsultation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const consultation = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId }, include: CONSULTATION_INCLUDE });
    if (!consultation) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }
    if (req.user!.role === 'DOCTOR' && consultation.doctorId !== req.user!.userId) {
      res.status(403).json({ error: 'Not your consultation' });
      return;
    }
    res.json(consultation);
  } catch (error) {
    console.error('[consultation.get] error', error);
    res.status(500).json({ error: 'Failed to fetch consultation' });
  }
};

/** Doctor's own consultation history list (legacy behavior, kept for compatibility). */
export const getDoctorConsultations = async (req: Request, res: Response) => {
  try {
    const doctorId = req.user!.userId;
    const consultations = await prisma.consultation.findMany({
      where: { doctorId },
      include: { patient: { select: { firstName: true, lastName: true, patientCode: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(consultations);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch consultations' });
  }
};

const medicineKey = (m: DraftMedicine) => m.medicineId || m.medicineName;

/** Autosave — patches whichever sections the doctor has filled in so far. Only valid while status=DRAFT. */
export const updateConsultation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const doctorId = req.user!.userId;

    const existing = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }
    if (existing.doctorId !== doctorId) {
      res.status(403).json({ error: 'Not your consultation' });
      return;
    }
    if (existing.status !== ConsultationStatus.DRAFT) {
      res.status(400).json({ error: 'This consultation is already completed and cannot be edited' });
      return;
    }

    const {
      chiefComplaint, historyOfPresentIllness, pastMedicalHistory, examination,
      diagnosis, diagnosisIcdCode, advice, notes,
      vitals,
      medicines, labOrders, procedureServiceIds,
    } = req.body;

    const data: Prisma.ConsultationUpdateInput = {};
    if (chiefComplaint !== undefined) data.chiefComplaint = chiefComplaint || null;
    if (historyOfPresentIllness !== undefined) data.historyOfPresentIllness = historyOfPresentIllness || null;
    if (pastMedicalHistory !== undefined) data.pastMedicalHistory = pastMedicalHistory || null;
    if (examination !== undefined) data.examination = examination || null;
    if (diagnosis !== undefined) data.diagnosis = diagnosis;
    if (diagnosisIcdCode !== undefined) data.diagnosisIcdCode = diagnosisIcdCode || null;
    if (advice !== undefined) data.advice = advice || null;
    if (notes !== undefined) data.notes = notes || null;
    if (vitals !== undefined) {
      data.temperature = vitals.temperature ?? null;
      data.pulse = vitals.pulse ?? null;
      data.bpSystolic = vitals.bpSystolic ?? null;
      data.bpDiastolic = vitals.bpDiastolic ?? null;
      data.heightCm = vitals.heightCm ?? null;
      data.weightKg = vitals.weightKg ?? null;
      data.spo2 = vitals.spo2 ?? null;
      data.sugar = vitals.sugar ?? null;
    }

    const priorDraft = parseDraft(existing.draftPayload);
    const nextDraft: DraftPayload = { ...priorDraft };
    if (medicines !== undefined) nextDraft.medicines = medicines;
    if (labOrders !== undefined) nextDraft.labOrders = labOrders;
    if (procedureServiceIds !== undefined) nextDraft.procedureServiceIds = procedureServiceIds;
    if (medicines !== undefined || labOrders !== undefined || procedureServiceIds !== undefined) {
      data.draftPayload = nextDraft as unknown as Prisma.InputJsonValue;
    }

    const updated = await prisma.consultation.update({ where: { id: id as string }, data, include: CONSULTATION_INCLUDE });

    // Fine-grained audit trail, matching the spec's distinct action list —
    // one entry per meaningful change rather than a single generic "updated".
    if (diagnosis !== undefined && diagnosis !== existing.diagnosis) {
      await logAudit(doctorId, 'DIAGNOSIS_UPDATED', 'DOCTOR_CONSULTATION', { diagnosis: existing.diagnosis }, { diagnosis }, req.ip, req.headers['user-agent']);
    }
    if (medicines !== undefined) {
      const before = new Set((priorDraft.medicines ?? []).map(medicineKey));
      const after = new Set((medicines as DraftMedicine[]).map(medicineKey));
      for (const m of medicines as DraftMedicine[]) {
        if (!before.has(medicineKey(m))) {
          await logAudit(doctorId, 'MEDICINE_ADDED', 'DOCTOR_CONSULTATION', null, { medicine: m.medicineName }, req.ip, req.headers['user-agent']);
        }
      }
      for (const m of priorDraft.medicines ?? []) {
        if (!after.has(medicineKey(m))) {
          await logAudit(doctorId, 'MEDICINE_REMOVED', 'DOCTOR_CONSULTATION', { medicine: m.medicineName }, null, req.ip, req.headers['user-agent']);
        }
      }
    }
    if (labOrders !== undefined) {
      const before = new Set((priorDraft.labOrders ?? []).map((l) => l.serviceId));
      for (const l of labOrders as DraftLabOrder[]) {
        if (!before.has(l.serviceId)) {
          await logAudit(doctorId, 'LAB_TEST_ADDED', 'DOCTOR_CONSULTATION', null, { serviceId: l.serviceId }, req.ip, req.headers['user-agent']);
        }
      }
    }

    res.json(updated);
  } catch (error) {
    console.error('[consultation.update] error', error);
    res.status(500).json({ error: 'Failed to update consultation' });
  }
};

/** Finalizes the draft: validates, materializes Prescription/LabOrder rows, cascades queue + notifications. */
export const completeConsultation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const doctorId = req.user!.userId;

    const existing = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }
    if (existing.doctorId !== doctorId) {
      res.status(403).json({ error: 'Not your consultation' });
      return;
    }
    if (existing.status !== ConsultationStatus.DRAFT) {
      res.status(400).json({ error: 'Consultation is already completed' });
      return;
    }

    const draft = parseDraft(existing.draftPayload);
    const medicines = draft.medicines ?? [];
    const labOrders = draft.labOrders ?? [];
    const procedureServiceIds = draft.procedureServiceIds ?? [];

    // Validation, per spec: diagnosis required; medicines-or-advice required; lab orders must be complete.
    const errors: string[] = [];
    if (!existing.diagnosis || !existing.diagnosis.trim()) errors.push('Diagnosis is required');
    if (medicines.length === 0 && !(existing.advice && existing.advice.trim())) {
      errors.push('Either at least one medicine or doctor advice is required');
    }
    for (const l of labOrders) {
      if (!l.serviceId) errors.push('One or more lab orders are missing a test selection');
    }
    if (errors.length > 0) {
      res.status(400).json({ error: 'Consultation cannot be completed', details: errors });
      return;
    }

    if (labOrders.length > 0) {
      const validServiceIds = new Set(
        (await prisma.service.findMany({ where: { id: { in: labOrders.map((l) => l.serviceId) }, hospitalId: req.user!.hospitalId }, select: { id: true } })).map((s) => s.id)
      );
      const invalid = labOrders.filter((l) => !validServiceIds.has(l.serviceId));
      if (invalid.length > 0) {
        res.status(400).json({ error: 'One or more lab orders reference an unknown service' });
        return;
      }
    }

    if (procedureServiceIds.length > 0 && !isModuleEnabled('procedures')) {
      res.status(400).json({ error: 'Procedures cannot be ordered yet. Remove them from this consultation.', code: 'MODULE_DISABLED' });
      return;
    }

    if (procedureServiceIds.length > 0) {
      const validProcedureIds = new Set(
        (await prisma.service.findMany({ where: { id: { in: procedureServiceIds }, type: 'PROCEDURE', hospitalId: req.user!.hospitalId }, select: { id: true } })).map((s) => s.id)
      );
      const invalid = procedureServiceIds.filter((id) => !validProcedureIds.has(id));
      if (invalid.length > 0) {
        res.status(400).json({ error: 'One or more procedures reference an unknown service' });
        return;
      }
    }

    const consultation = await prisma.$transaction(async (tx) => {
      if (medicines.length > 0) {
        await tx.prescription.create({
          data: {
            consultationId: existing.id,
            patientId: existing.patientId,
            hospitalId: req.user!.hospitalId,
            items: {
              create: medicines.map((m) => ({
                medicineId: m.medicineId || null,
                medicineName: m.medicineName,
                dosage: m.dosage || '',
                frequency: m.frequency || '',
                duration: m.duration || '',
                strength: m.strength || null,
                morningDose: m.morningDose || 0,
                afternoonDose: m.afternoonDose || 0,
                nightDose: m.nightDose || 0,
                quantity: m.quantity ?? null,
                instructions: m.instructions || null,
              })),
            },
          },
        });
      }

      if (labOrders.length > 0) {
        await tx.labOrder.createMany({
          data: labOrders.map((l) => ({
            patientId: existing.patientId,
            consultationId: existing.id,
            serviceId: l.serviceId,
            orderedBy: doctorId,
            priority: l.priority || LabOrderPriority.ROUTINE,
            instructions: l.instructions || null,
            hospitalId: req.user!.hospitalId,
          })),
        });
      }

      // Procedures have no separate staff-billing step (unlike Lab/Pharmacy) —
      // a doctor is already an authorized biller for them (see
      // procedures.routes.ts), so completing the consultation bills them
      // directly via the same helper that route uses.
      for (const procedureId of procedureServiceIds) {
        await createProcedureBill(tx, { patientId: existing.patientId, procedureId, billedBy: doctorId, consultationId: existing.id });
      }

      return tx.consultation.update({
        where: { id: existing.id },
        data: { status: ConsultationStatus.COMPLETED, completedAt: new Date() },
        include: CONSULTATION_INCLUDE,
      });
    });

    await logAudit(doctorId, 'CONSULTATION_COMPLETED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, patientId: existing.patientId }, req.ip, req.headers['user-agent']);

    // Automatic queue progression, matching the legacy single-shot flow this replaces.
    const hasLabOrders = consultation.labOrders.length > 0;
    const hasPrescriptions = consultation.prescriptions.some((p) => p.items.length > 0);
    const nextStatus = hasLabOrders
      ? QueueStatus.LAB_PENDING
      : hasPrescriptions
        ? QueueStatus.PHARMACY_PENDING
        : QueueStatus.COMPLETED;
    if (existing.queueEntryId) {
      await transitionQueueStatus(existing.queueEntryId, nextStatus);
    } else {
      await transitionPatientQueueStatus(existing.patientId, nextStatus);
    }

    // Reception, pharmacy and lab screens are told through the live queue
    // (socket) events above. No SMS is sent: there is no SMS provider yet, and
    // nothing may be recorded as "sent" that was not sent.

    res.json(consultation);
  } catch (error) {
    console.error('[consultation.complete] error', error);
    res.status(500).json({ error: 'Failed to complete consultation' });
  }
};

/** Follow-up is a real Appointment row — Reception's scheduling screens pick it up for free. */
export const createFollowUp = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { date, reason } = req.body;
    const doctorId = req.user!.userId;

    if (!date) {
      res.status(400).json({ error: 'date is required' });
      return;
    }

    const consultation = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!consultation || consultation.doctorId !== doctorId) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }

    const hospitalId = req.user!.hospitalId;
    const appointment = await prisma.$transaction(async (tx) => tx.appointment.create({
      data: {
        hospitalId,
        appointmentNumber: await nextAppointmentNumber(tx, hospitalId, todayIST().slice(0, 4)),
        patientId: consultation.patientId,
        doctorId,
        scheduledAt: new Date(date),
        reason: 'Follow-up',
        notes: reason || null,
      },
    }));

    await prisma.consultation.update({ where: { id: consultation.id }, data: { followUpAppointmentId: appointment.id } });

    await logAudit(doctorId, 'FOLLOWUP_CREATED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, appointmentId: appointment.id, date }, req.ip, req.headers['user-agent']);

    res.status(201).json(appointment);
  } catch (error) {
    console.error('[consultation.followUp] error', error);
    res.status(500).json({ error: 'Failed to create follow-up' });
  }
};

/**
 * Doctor recommends admission — deliberately no bed is picked here (see
 * AdmissionRecommendation in schema.prisma). Notifies Reception, who
 * assigns a bed via the existing POST /admissions flow, linking back via
 * recommendationId. Multiple recommendations per consultation are allowed
 * (e.g. escalating from OBSERVATION to ICU), but not a duplicate PENDING one.
 */
export const createAdmissionRecommendation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { type, reason } = req.body;
    const doctorId = req.user!.userId;

    const VALID_TYPES = ['IP', 'ICU', 'DAY_CARE', 'OBSERVATION', 'EMERGENCY'];
    if (!VALID_TYPES.includes(type)) {
      res.status(400).json({ error: `type must be one of: ${VALID_TYPES.join(', ')}` });
      return;
    }
    if (!reason || !reason.trim()) {
      res.status(400).json({ error: 'reason is required' });
      return;
    }

    const consultation = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!consultation || consultation.doctorId !== doctorId) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }

    const existingPending = await prisma.admissionRecommendation.findFirst({
      where: { consultationId: consultation.id, status: 'PENDING', isDeleted: false },
    });
    if (existingPending) {
      res.status(400).json({ error: 'A pending admission recommendation already exists for this consultation' });
      return;
    }

    const recommendation = await prisma.admissionRecommendation.create({
      data: { patientId: consultation.patientId, consultationId: consultation.id, type, reason, recommendedBy: doctorId },
    });

    await logAudit(doctorId, 'ADMISSION_RECOMMENDED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, type, reason }, req.ip, req.headers['user-agent']);
    emitToAll('admission:recommended', { recommendationId: recommendation.id, patientId: consultation.patientId, type });

    res.status(201).json(recommendation);
  } catch (error) {
    console.error('[consultation.admissionRecommendation] error', error);
    res.status(500).json({ error: 'Failed to create admission recommendation' });
  }
};

/**
 * Internal referral -> Appointment with another doctor. External referral ->
 * ReferralOut (no hospital directory exists to reuse). "Refer Patient" is one
 * of the doctor's terminal consultation actions (alongside Complete) — if the
 * consultation is still a DRAFT, referring it finalizes the encounter as
 * REFERRED rather than leaving it open, and moves the queue to the matching
 * terminal status.
 */
export const createReferral = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { type, doctorId: referredDoctorId, hospitalName, reason, notes } = req.body;
    const doctorId = req.user!.userId;

    const consultation = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!consultation || consultation.doctorId !== doctorId) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }
    if (!reason || !reason.trim()) {
      res.status(400).json({ error: 'reason is required' });
      return;
    }

    const finalizeDraft = async (tx: Prisma.TransactionClient) => {
      if (consultation.status !== ConsultationStatus.DRAFT) return;
      await tx.consultation.update({ where: { id: consultation.id }, data: { status: ConsultationStatus.COMPLETED, completedAt: new Date() } });
    };
    const cascadeQueue = async () => {
      if (consultation.status !== ConsultationStatus.DRAFT) return;
      if (consultation.queueEntryId) await transitionQueueStatus(consultation.queueEntryId, QueueStatus.REFERRED);
      else await transitionPatientQueueStatus(consultation.patientId, QueueStatus.REFERRED);
    };

    if (type === 'EXTERNAL') {
      if (!hospitalName || !hospitalName.trim()) {
        res.status(400).json({ error: 'hospitalName is required for an external referral' });
        return;
      }
      const referral = await prisma.$transaction(async (tx) => {
        const created = await tx.referralOut.create({
          data: { consultationId: consultation.id, patientId: consultation.patientId, hospitalName, reason, notes: notes || null, createdBy: doctorId },
        });
        await tx.consultation.update({ where: { id: consultation.id }, data: { referralNotes: reason } });
        await finalizeDraft(tx);
        return created;
      });
      await cascadeQueue();
      await logAudit(doctorId, 'REFERRAL_CREATED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, hospitalName, reason }, req.ip, req.headers['user-agent']);
      res.status(201).json({ type: 'EXTERNAL', referral });
      return;
    }

    if (!referredDoctorId) {
      res.status(400).json({ error: 'doctorId is required for an internal referral' });
      return;
    }
    const [doctor, referringDoctor] = await Promise.all([
      prisma.user.findFirst({ where: { id: referredDoctorId, hospitalId: req.user!.hospitalId } }),
      prisma.user.findUnique({ where: { id: doctorId }, select: { username: true, fullName: true } }),
    ]);
    if (!doctor || doctor.role !== 'DOCTOR' || doctor.isDeleted) {
      res.status(400).json({ error: 'doctorId must reference an active doctor' });
      return;
    }

    const now = new Date();
    const hospitalId = req.user!.hospitalId;

    const appointment = await prisma.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          hospitalId,
          appointmentNumber: await nextAppointmentNumber(tx, hospitalId, todayIST().slice(0, 4)),
          patientId: consultation.patientId,
          doctorId: referredDoctorId,
          scheduledAt: now,
          reason: `Referral from ${doctorName(referringDoctor)}`,
          notes: reason,
        },
      });
      await tx.consultation.update({ where: { id: consultation.id }, data: { referredDoctorId, referralNotes: reason } });
      await finalizeDraft(tx);
      return created;
    });
    await cascadeQueue();

    await logAudit(doctorId, 'REFERRAL_CREATED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, referredDoctorId, reason }, req.ip, req.headers['user-agent']);

    res.status(201).json({ type: 'INTERNAL', appointment });
  } catch (error) {
    console.error('[consultation.referral] error', error);
    res.status(500).json({ error: 'Failed to create referral' });
  }
};

export const downloadPrescriptionPDF = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const consultation = await prisma.consultation.findFirst({
      where: { id: id as string, hospitalId: req.user!.hospitalId },
      include: {
        patient: { include: { branch: true } },
        doctor: true,
        prescriptions: { include: { items: true } },
        labOrders: { include: { service: true } },
        referralsOut: true,
      },
    });

    if (!consultation) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }

    const medicines = consultation.prescriptions.flatMap((p) => p.items);
    // The QR code opens the public checking page on the reception address.
    const verifyUrl = PUBLIC_VERIFY_BASE_URL ? `${PUBLIC_VERIFY_BASE_URL}/verify/prescription/${consultation.id}` : null;
    const hospital = await getHospitalProfile(consultation.hospitalId, req.user?.hospitalId);

    const pdfBuffer = await generatePrescriptionPDF({
      hospital: hospital && { ...hospital, addressLine: hospitalAddressLine(hospital) },
      doctorName: doctorName(consultation.doctor),
      doctorSpecialization: consultation.doctor.specialization || undefined,
      doctorRegistrationNumber: consultation.doctor.registrationNumber || undefined,
      consultationDate: consultation.completedAt ?? consultation.createdAt,
      patientName: `${consultation.patient.firstName} ${consultation.patient.lastName}`,
      patientCode: consultation.patient.patientCode,
      patientAge: consultation.patient.dateOfBirth,
      patientGender: consultation.patient.gender,
      diagnosis: consultation.diagnosis,
      diagnosisIcdCode: consultation.diagnosisIcdCode || undefined,
      notes: consultation.notes || undefined,
      chiefComplaint: consultation.chiefComplaint || undefined,
      advice: consultation.advice || undefined,
      vitals: {
        temperature: consultation.temperature ?? undefined,
        pulse: consultation.pulse ?? undefined,
        bpSystolic: consultation.bpSystolic ?? undefined,
        bpDiastolic: consultation.bpDiastolic ?? undefined,
        heightCm: consultation.heightCm ?? undefined,
        weightKg: consultation.weightKg ?? undefined,
        spo2: consultation.spo2 ?? undefined,
        sugar: consultation.sugar ?? undefined,
      },
      medicines: medicines.map((m) => ({
        medicineName: m.medicineName,
        strength: m.strength || undefined,
        morningDose: m.morningDose,
        afternoonDose: m.afternoonDose,
        nightDose: m.nightDose,
        duration: m.duration,
        quantity: m.quantity ?? undefined,
        instructions: m.instructions || undefined,
      })),
      labOrders: consultation.labOrders.map((lo) => ({ name: lo.service?.name || 'Lab Test', priority: lo.priority, instructions: lo.instructions || undefined })),
      referralOut: consultation.referralsOut[0] ? { hospitalName: consultation.referralsOut[0].hospitalName, reason: consultation.referralsOut[0].reason } : undefined,
      verifyUrl,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=prescription-${consultation.id}.pdf`);
    res.send(pdfBuffer);

    await logAudit(req.user?.userId ?? null, 'PRESCRIPTION_PRINTED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id }, req.ip, req.headers['user-agent']);
  } catch (error) {
    console.error('[consultation.pdf] error', error);
    res.status(500).json({ error: 'Failed to generate PDF' });
  }
};

/** Public verify endpoint — QR target and Patient Portal-compatible sharing. No auth, mirrors op.controller.getVerifyReceipt. */
export const getVerifyConsultation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const consultation = await prisma.consultation.findUnique({
      where: { id: id as string },
      include: {
        patient: { select: { firstName: true, lastName: true, patientCode: true } },
        doctor: { select: { fullName: true, username: true, registrationNumber: true } },
      },
    });
    if (!consultation || consultation.status !== ConsultationStatus.COMPLETED) {
      res.status(404).json({ error: 'Prescription not found' });
      return;
    }
    // Public endpoint: it confirms that the prescription is genuine and who
    // issued it. Clinical details (diagnosis) and the full patient identity
    // are deliberately not returned to an unauthenticated caller.
    res.json({
      consultationId: consultation.id,
      patientName: maskName(consultation.patient.firstName, consultation.patient.lastName),
      doctorName: doctorName(consultation.doctor),
      doctorRegistrationNumber: consultation.doctor.registrationNumber,
      hospitalName: (await getHospitalProfile(consultation.hospitalId))?.name ?? null,
      completedAt: consultation.completedAt,
      verified: true,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to verify prescription' });
  }
};

/**
 * Create an amendment on a COMPLETED consultation. Reason is mandatory and
 * at least one amendable field must actually change. Applies the new values
 * directly to the Consultation row (so every downstream reader — Patient
 * Portal, this doctor's own screen, Super Admin — sees the latest version
 * with no reconciliation step) while writing an immutable
 * ConsultationAmendment record of exactly what changed.
 */
export const createAmendment = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason, fields } = req.body as { reason?: string; fields?: Partial<Record<AmendableField, unknown>> };
    const doctorId = req.user!.userId;

    if (!reason || !reason.trim()) {
      res.status(400).json({ error: 'reason is required' });
      return;
    }
    if (!fields || typeof fields !== 'object' || Object.keys(fields).length === 0) {
      res.status(400).json({ error: 'At least one field to amend is required' });
      return;
    }

    const consultation = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId } });
    if (!consultation) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }
    if (consultation.doctorId !== doctorId && req.user!.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Not your consultation' });
      return;
    }
    if (consultation.status !== ConsultationStatus.COMPLETED) {
      res.status(400).json({ error: 'Only a completed consultation can be amended — edit the draft directly instead' });
      return;
    }

    const changes: Record<string, { old: unknown; new: unknown }> = {};
    const data: Prisma.ConsultationUpdateInput = {};
    for (const key of Object.keys(fields) as AmendableField[]) {
      if (!AMENDABLE_FIELDS.includes(key)) {
        res.status(400).json({ error: `Field "${key}" cannot be amended` });
        return;
      }
      const newValue = fields[key];
      const oldValue = (consultation as any)[key];
      if (newValue === oldValue) continue; // no-op, not a real change
      changes[key] = { old: oldValue, new: newValue };
      (data as any)[key] = newValue;
    }

    if (Object.keys(changes).length === 0) {
      res.status(400).json({ error: 'No actual changes detected' });
      return;
    }

    const nextVersion = consultation.currentVersion + 1;
    data.currentVersion = nextVersion;

    const [updated, amendment] = await prisma.$transaction([
      prisma.consultation.update({ where: { id: consultation.id }, data, include: CONSULTATION_INCLUDE }),
      prisma.consultationAmendment.create({
        data: {
          consultationId: consultation.id,
          versionNumber: nextVersion,
          reason,
          changes: changes as unknown as Prisma.InputJsonValue,
          amendedBy: doctorId,
        },
      }),
    ]);

    await logAudit(doctorId, 'CONSULTATION_AMENDED', 'DOCTOR_CONSULTATION', null, { consultationId: consultation.id, versionNumber: nextVersion, reason, changes }, req.ip, req.headers['user-agent']);

    res.status(201).json({ consultation: updated, amendment });
  } catch (error) {
    console.error('[consultation.amend] error', error);
    res.status(500).json({ error: 'Failed to create amendment' });
  }
};

/** Amendment history for one consultation — the doctor who owns it, or Super Admin. */
export const listAmendments = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const consultation = await prisma.consultation.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId }, select: { doctorId: true } });
    if (!consultation) {
      res.status(404).json({ error: 'Consultation not found' });
      return;
    }
    if (consultation.doctorId !== req.user!.userId && req.user!.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Not your consultation' });
      return;
    }
    const amendments = await prisma.consultationAmendment.findMany({
      where: { consultationId: id as string, isDeleted: false },
      include: { amendedByUser: { select: { username: true, fullName: true } } },
      orderBy: { versionNumber: 'asc' },
    });
    res.json(amendments);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch amendments' });
  }
};

/** Hospital-wide amendment register — Super Admin oversight, per spec ("Super Admin can view all amendments"). */
export const listAllAmendments = async (req: Request, res: Response) => {
  try {
    const amendments = await prisma.consultationAmendment.findMany({
      where: { isDeleted: false },
      include: {
        amendedByUser: { select: { username: true, fullName: true } },
        consultation: {
          select: {
            id: true, diagnosis: true, doctorId: true,
            doctor: { select: { username: true, fullName: true } },
            patient: { select: { firstName: true, lastName: true, patientCode: true } },
          },
        },
      },
      orderBy: { amendedAt: 'desc' },
      take: 200,
    });
    res.json(amendments);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch amendments' });
  }
};
