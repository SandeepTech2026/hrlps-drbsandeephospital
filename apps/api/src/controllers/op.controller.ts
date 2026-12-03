import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { nextOpVisitNumbers } from '../services/sequence.service';
import { emitToAll } from '../services/socket.service';
import { generateOpReceiptPDF } from '../services/pdf.service';
import { OpStatus, Prisma, QueueStatus, Role } from '@prisma/client';
import { HttpError, isHttpError } from '../utils/http-error';
import { normalizePaymentMode, parsePaymentReference, PAYMENT_MODES, startOfTodayIST, todayStampIST } from '../utils/validation';
import { maskName } from '../utils/privacy';
import { PUBLIC_VERIFY_BASE_URL } from '../config/env';
import { getHospitalProfile, hospitalAddressLine } from '../services/hospital.service';
import { doctorName, personName } from '../utils/format';

/** What a visit costs at this hospital and how long a paid visit covers follow-ups. Set by the owner in Settings. */
interface FeeRules {
  opFee: number;
  followUpDays: number;
}

/** The hospital's current fee rules. `db` is the transaction when the visit is being created. */
async function feeRulesFor(db: Prisma.TransactionClient | typeof prisma, hospitalId: string): Promise<FeeRules> {
  const hospital = await db.hospital.findUnique({ where: { id: hospitalId }, select: { opFee: true, followUpDays: true } });
  if (!hospital) throw new HttpError(404, 'Hospital not found');
  return { opFee: num(hospital.opFee), followUpDays: hospital.followUpDays };
}

/** Address encoded in the receipt QR code, or null when no public address is configured. */
const receiptVerifyUrl = (receiptNumber: string): string | null =>
  PUBLIC_VERIFY_BASE_URL ? `${PUBLIC_VERIFY_BASE_URL}/verify/${encodeURIComponent(receiptNumber)}` : null;

type Tx = Prisma.TransactionClient;

/**
 * The single place that decides what an OP visit costs. A visit is a free
 * follow-up only while the patient's latest (non-cancelled) visit is still
 * inside its validity window; otherwise the full fee is due. Used by both the
 * fee preview and the registration itself, so they can never disagree.
 */
function decideVisit(lastVisit: { consultationValidUntil: Date; visitDate: Date } | undefined, now: Date, rules: FeeRules) {
  if (lastVisit && new Date(lastVisit.consultationValidUntil) >= now) {
    return {
      status: OpStatus.FREE_FOLLOW_UP as OpStatus,
      amount: 0,
      // Validity remains the same as the original paid visit
      validUntil: new Date(lastVisit.consultationValidUntil),
    };
  }
  const validUntil = new Date(now);
  validUntil.setDate(now.getDate() + rules.followUpDays);
  return { status: OpStatus.NEW_OP_REQUIRED as OpStatus, amount: rules.opFee, validUntil };
}

/**
 * What registering this patient right now would cost. Lets the front desk see
 * "fee due" or "free follow-up" before taking money. It changes nothing; the
 * registration endpoint makes the decision again for itself.
 */
export const previewOpVisit = async (req: Request, res: Response) => {
  try {
    const patientId = req.query.patientId;
    if (typeof patientId !== 'string' || !patientId) {
      res.status(400).json({ error: 'patientId is required' });
      return;
    }

    const patient = await prisma.patient.findFirst({
      where: { id: patientId, hospitalId: req.user!.hospitalId, isDeleted: false },
      include: { opVisits: { where: { isDeleted: false }, orderBy: { visitDate: 'desc' }, take: 1 } },
    });
    if (!patient) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    const lastVisit = patient.opVisits[0];
    const decision = decideVisit(lastVisit, new Date(), await feeRulesFor(prisma, req.user!.hospitalId));

    res.json({
      patientId,
      visitType: decision.status,
      amountDue: decision.amount,
      consultationValidUntil: decision.validUntil,
      lastVisitDate: lastVisit?.visitDate ?? null,
      paymentModes: PAYMENT_MODES,
    });
  } catch (error) {
    console.error('[previewOpVisit] error:', error);
    res.status(500).json({ error: 'Failed to check the consultation fee' });
  }
};

export const createOpVisit = async (req: Request, res: Response) => {
  try {
    const { patientId } = req.body;
    const hospitalId = req.user!.hospitalId;

    if (typeof patientId !== 'string' || !patientId) {
      res.status(400).json({ error: 'patientId is required' });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
        // Lock the patient row so two registrations for the same patient are
        // decided one after the other. The free-follow-up decision below is
        // then always made against the patient's true latest visit.
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Patient" WHERE "id" = ${patientId} FOR UPDATE
        `;
        if (locked.length === 0) throw new HttpError(404, 'Patient not found');

        const patient = await tx.patient.findFirst({
          where: { id: patientId, hospitalId, isDeleted: false },
          include: {
            opVisits: {
              // A cancelled (soft-deleted) visit must never make the next one free.
              where: { isDeleted: false },
              orderBy: { visitDate: 'desc' },
              take: 1
            }
          }
        });
        if (!patient) throw new HttpError(404, 'Patient not found');

        const lastVisit = patient.opVisits[0];
        const now = new Date();

        // The fee and the follow-up decision are made here on the server.
        // Nothing in the request can mark a visit as free.
        const { status, amount: amountPaid, validUntil: validityDate } = decideVisit(lastVisit, now, await feeRulesFor(tx, hospitalId));

        // A fee cannot be taken without saying how it was paid. A free
        // follow-up collects nothing, so it records no payment details.
        let paymentMode: string | null = null;
        let paymentReference: string | null = null;
        let collectedById: string | null = null;
        if (amountPaid > 0) {
          const mode = normalizePaymentMode(req.body.paymentMode);
          if (!mode) {
            throw new HttpError(
              400,
              `A fee of Rs. ${amountPaid} is due. paymentMode must be one of: ${PAYMENT_MODES.join(', ')}`,
              'PAYMENT_MODE_REQUIRED'
            );
          }
          const reference = parsePaymentReference(req.body.paymentReference, mode);
          if (reference === undefined) {
            throw new HttpError(400, 'paymentReference must be text of at most 64 characters', 'INVALID_PAYMENT_REFERENCE');
          }
          paymentMode = mode;
          paymentReference = reference;
          collectedById = req.user!.userId;
        }

        // One running number per hospital and India calendar day. The OP
        // number, the receipt number and the token are all made from it.
        const { opNumber, receiptNumber, tokenNumber } = await nextOpVisitNumbers(tx, hospitalId, todayStampIST(now));

        // Every OP visit gets exactly one queue entry, created atomically with the
        // visit itself so the client never has to orchestrate two calls.
        const createdVisit = await tx.opVisit.create({
          data: {
            hospitalId,
            patientId,
            opNumber,
            receiptNumber,
            tokenNumber,
            amountPaid,
            consultationValidUntil: validityDate,
            status,
            paymentMode,
            paymentReference,
            collectedById
          }
        });

        const createdQueueEntry = await tx.queueEntry.create({
          data: {
            hospitalId,
            opVisitId: createdVisit.id,
            patientId,
            branchId: patient.branchId,
            // The same token as on the printed receipt.
            tokenNumber,
            status: QueueStatus.WAITING
          }
        });

        return { opVisit: createdVisit, queueEntry: createdQueueEntry };
    });

    const { opVisit, queueEntry } = created;

    await logAudit(
      req.user!.userId,
      'CREATE_OP_VISIT',
      'OP_REGISTRATION',
      null,
      { opNumber: opVisit.opNumber, receiptNumber: opVisit.receiptNumber, patientId, status: opVisit.status, amountPaid: opVisit.amountPaid, paymentMode: opVisit.paymentMode, paymentReference: opVisit.paymentReference },
      req.ip as string,
      req.headers['user-agent']
    );

    emitToAll('opvisit:created', { opVisitId: opVisit.id, patientId, queueEntryId: queueEntry.id });
    emitToAll('queue:updated', { queueEntryId: queueEntry.id, patientId, status: queueEntry.status });

    res.status(201).json({
      ...opVisit,
      queueEntry,
      verificationUrl: receiptVerifyUrl(opVisit.receiptNumber)
    });
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[createOpVisit] error:', error);
    res.status(500).json({ error: 'Failed to create OP visit' });
  }
};

export const assignDoctor = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { doctorId } = req.body;

    if (!doctorId) {
      res.status(400).json({ error: 'doctorId is required' });
      return;
    }

    const [opVisit, doctor] = await Promise.all([
      prisma.opVisit.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId, isDeleted: false }, include: { queueEntry: true } }),
      prisma.user.findFirst({ where: { id: doctorId, hospitalId: req.user!.hospitalId } }),
    ]);

    if (!opVisit) {
      res.status(404).json({ error: 'OP visit not found' });
      return;
    }
    if (!doctor || doctor.role !== Role.DOCTOR || doctor.isDeleted) {
      res.status(400).json({ error: 'doctorId must reference an active doctor' });
      return;
    }

    const [updatedVisit] = await prisma.$transaction([
      prisma.opVisit.update({ where: { id: opVisit.id }, data: { doctorId } }),
      ...(opVisit.queueEntry
        ? [prisma.queueEntry.update({ where: { id: opVisit.queueEntry.id }, data: { doctorId } })]
        : []),
    ]);

    await logAudit(
      req.user!.userId,
      'ASSIGN_DOCTOR',
      'OP_REGISTRATION',
      { doctorId: opVisit.doctorId },
      { doctorId },
      req.ip as string,
      req.headers['user-agent']
    );

    emitToAll('doctor:assigned', { opVisitId: opVisit.id, doctorId, queueEntryId: opVisit.queueEntry?.id ?? null });
    if (opVisit.queueEntry) {
      emitToAll('queue:updated', { queueEntryId: opVisit.queueEntry.id, patientId: opVisit.patientId, status: opVisit.queueEntry.status });
    }

    res.json(updatedVisit);
  } catch (error) {
    res.status(500).json({ error: 'Failed to assign doctor' });
  }
};

export const downloadOpReceiptPDF = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const opVisit = await prisma.opVisit.findFirst({
      where: { id: id as string, hospitalId: req.user!.hospitalId },
      include: { patient: true, doctor: true, collectedBy: { select: { fullName: true, username: true } } },
    });

    if (!opVisit) {
      res.status(404).json({ error: 'OP visit not found' });
      return;
    }

    const hospital = await getHospitalProfile(opVisit.hospitalId, req.user!.hospitalId);

    const pdfBuffer = await generateOpReceiptPDF({
      hospital: hospital && { ...hospital, addressLine: hospitalAddressLine(hospital) },
      verifyUrl: receiptVerifyUrl(opVisit.receiptNumber),
      receiptNumber: opVisit.receiptNumber,
      opNumber: opVisit.opNumber,
      tokenNumber: opVisit.tokenNumber,
      patientName: `${opVisit.patient.firstName} ${opVisit.patient.lastName}`,
      patientCode: opVisit.patient.patientCode,
      doctorName: doctorName(opVisit.doctor) || null,
      visitDate: opVisit.visitDate,
      amountPaid: num(opVisit.amountPaid),
      status: opVisit.status,
      consultationValidUntil: opVisit.consultationValidUntil,
      paymentMode: opVisit.paymentMode,
      paymentReference: opVisit.paymentReference,
      collectedByName: personName(opVisit.collectedBy) || null,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=receipt-${opVisit.receiptNumber}.pdf`);
    res.send(pdfBuffer);

    // Every print of a receipt is recorded, like every print of a prescription.
    await logAudit(req.user!.userId, 'OP_RECEIPT_PRINTED', 'OP_REGISTRATION', null, { receiptNumber: opVisit.receiptNumber }, req.ip as string, req.headers['user-agent']);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate receipt PDF' });
  }
};

export const getVerifyReceipt = async (req: Request, res: Response) => {
  try {
    const { receiptNumber } = req.params;

    const opVisit = await prisma.opVisit.findFirst({
      where: { receiptNumber: receiptNumber as string, isDeleted: false },
      include: {
        patient: {
          select: { firstName: true, lastName: true }
        }
      }
    });

    if (!opVisit) {
      res.status(404).json({ error: 'Receipt not found' });
      return;
    }

    // This endpoint is public and receipt numbers are sequential, so it must
    // not hand out full patient names to anyone who walks through the numbers.
    res.json({
      receiptNumber: opVisit.receiptNumber,
      hospitalName: (await getHospitalProfile(opVisit.hospitalId))?.name ?? null,
      patientName: maskName(opVisit.patient.firstName, opVisit.patient.lastName),
      opNumber: opVisit.opNumber,
      visitDate: opVisit.visitDate,
      amountPaid: opVisit.amountPaid,
      consultationValidUntil: opVisit.consultationValidUntil,
      visitType: opVisit.status,
      paymentStatus: opVisit.status === OpStatus.FREE_FOLLOW_UP ? 'FREE_FOLLOW_UP' : 'PAID'
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to verify receipt' });
  }
};
