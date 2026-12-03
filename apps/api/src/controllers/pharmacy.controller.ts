import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { transitionPatientQueueStatus } from '../services/queue.service';
import { Prisma, QueueStatus } from '@prisma/client';
import { HttpError, isHttpError } from '../utils/http-error';
import { isPositiveInteger, normalizePaymentMode, parsePaymentReference, PAYMENT_MODES, roundMoney, startOfTodayIST, todayStampIST, todayIST, istDayRange } from '../utils/validation';
import { nextPharmacyBillNumber } from '../services/sequence.service';

export const getPendingPrescriptions = async (req: Request, res: Response) => {
  try {
    // Prescriptions with medicines on them that are neither billed nor closed.
    const prescriptions = await prisma.prescription.findMany({
      where: {
        medicineBills: { none: { isDeleted: false } },
        closedAt: null,
        items: { some: {} },
        isDeleted: false,
        hospitalId: req.user!.hospitalId,
      },
      include: {
        patient: { select: { firstName: true, lastName: true, patientCode: true, mobile: true } },
        // The prescribing doctor, shown to the pharmacist and printed on the bill.
        consultation: { select: { doctor: { select: { fullName: true, username: true } } } },
        items: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(prescriptions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch prescriptions' });
  }
};

export const generateMedicineBill = async (req: Request, res: Response) => {
  try {
    const { prescriptionId, items } = req.body;
    // items: [{ medicineId, quantity }]
    const hospitalId = req.user!.hospitalId;

    if (typeof prescriptionId !== 'string' || !prescriptionId) {
      res.status(400).json({ error: 'prescriptionId is required' });
      return;
    }
    const paymentMode = normalizePaymentMode(req.body.paymentMode);
    if (!paymentMode) {
      res.status(400).json({ error: `paymentMode must be one of: ${PAYMENT_MODES.join(', ')}` });
      return;
    }
    const paymentReference = parsePaymentReference(req.body.paymentReference, paymentMode);
    if (paymentReference === undefined) {
      res.status(400).json({ error: 'paymentReference must be text of at most 64 characters' });
      return;
    }
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one medicine is required' });
      return;
    }

    // Merge repeated lines for the same medicine so stock is checked against
    // the full quantity being sold, and reject anything that is not a whole
    // number above zero. A negative quantity would otherwise ADD stock and
    // produce a negative bill.
    const quantityByMedicine = new Map<string, number>();
    for (const item of items) {
      if (!item || typeof item.medicineId !== 'string' || !item.medicineId || !isPositiveInteger(item.quantity)) {
        res.status(400).json({ error: 'Every item needs a medicineId and a whole-number quantity above zero' });
        return;
      }
      quantityByMedicine.set(item.medicineId, (quantityByMedicine.get(item.medicineId) ?? 0) + item.quantity);
    }

    const today = startOfTodayIST();

    // Everything that decides the bill (the prescription's unbilled state,
    // prices, expiry and stock) is read and written inside one transaction.
    const result = await prisma.$transaction(async (tx) => {
      // Lock the prescription row. A second request for the same prescription
      // waits here and then sees the bill created by the first one.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Prescription" WHERE "id" = ${prescriptionId} FOR UPDATE
      `;
      if (locked.length === 0) throw new HttpError(404, 'Prescription not found');

      const prescription = await tx.prescription.findFirst({
        where: { id: prescriptionId, hospitalId, isDeleted: false },
        include: { medicineBills: { where: { isDeleted: false }, select: { billNumber: true } } },
      });
      if (!prescription) throw new HttpError(404, 'Prescription not found');
      if (prescription.medicineBills.length > 0) {
        throw new HttpError(
          409,
          `This prescription has already been billed (${prescription.medicineBills[0].billNumber})`,
          'ALREADY_BILLED'
        );
      }
      if (prescription.closedAt) {
        throw new HttpError(409, 'This prescription was closed without a bill and can no longer be billed', 'PRESCRIPTION_CLOSED');
      }

      let totalAmount = 0;
      const billItemsData: Array<{ medicineId: string; quantity: number; unitPrice: number }> = [];

      for (const [medicineId, quantity] of quantityByMedicine) {
        const medicine = await tx.medicine.findFirst({ where: { id: medicineId, hospitalId, isDeleted: false } });
        if (!medicine) throw new HttpError(404, `Medicine ${medicineId} was not found`);
        if (medicine.expiryDate < today) {
          throw new HttpError(400, `${medicine.name} (batch ${medicine.batchNumber}) has expired and cannot be sold`, 'EXPIRED_STOCK');
        }

        // Conditional decrement: the row is only updated while enough stock
        // remains, so two sales at the same moment cannot take stock below zero.
        const stockUpdate = await tx.medicine.updateMany({
          where: { id: medicineId, hospitalId, isDeleted: false, stockQuantity: { gte: quantity } },
          data: { stockQuantity: { decrement: quantity } },
        });
        if (stockUpdate.count !== 1) {
          throw new HttpError(400, `Insufficient stock for ${medicine.name}`, 'INSUFFICIENT_STOCK');
        }

        // The price is taken from the catalog here, never from the request.
        totalAmount += num(medicine.sellingPrice) * quantity;
        billItemsData.push({ medicineId, quantity, unitPrice: num(medicine.sellingPrice) });
      }

      totalAmount = roundMoney(totalAmount);

      const bill = await tx.medicineBill.create({
        data: {
          patientId: prescription.patientId,
          prescriptionId,
          billNumber: await nextPharmacyBillNumber(tx, hospitalId, todayStampIST()),
          amount: totalAmount,
          paymentMode,
          paymentReference,
          collectedById: req.user!.userId,
          hospitalId,
          items: {
            create: billItemsData
          }
        },
        // Names are returned so the printed bill shows exactly what was
        // billed, at the billed price, and who collected the money.
        include: {
          items: { include: { medicine: { select: { name: true } } } },
          collectedBy: { select: { fullName: true, username: true } },
        }
      });

      return { bill, patientId: prescription.patientId };
    });

    await logAudit(
      req.user!.userId,
      'GENERATE_MEDICINE_BILL',
      'PHARMACY_BILLING',
      null,
      { billNumber: result.bill.billNumber, prescriptionId, amount: result.bill.amount, paymentMode, paymentReference, items: result.bill.items.map((i) => ({ medicineId: i.medicineId, quantity: i.quantity, unitPrice: i.unitPrice })) },
      req.ip as string
    );

    // Pharmacy is the last stop in the golden-path journey — advance to
    // COMPLETED only once no lab work is still outstanding for this patient.
    const stillPendingLab = await prisma.labOrder.count({
      where: { patientId: result.patientId, isDeleted: false, status: { in: ['PENDING', 'PAID'] } },
    });
    if (stillPendingLab === 0) {
      await transitionPatientQueueStatus(result.patientId, QueueStatus.COMPLETED);
    }

    res.status(201).json(result.bill);
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('generateMedicineBill error:', error);
    res.status(500).json({ error: 'Failed to generate medicine bill' });
  }
};

const BILL_INCLUDE = {
  items: { include: { medicine: { select: { name: true } } } },
  collectedBy: { select: { fullName: true, username: true } },
  patient: { select: { firstName: true, lastName: true, patientCode: true, mobile: true } },
  prescription: { select: { consultation: { select: { doctor: { select: { fullName: true, username: true } } } } } },
} satisfies Prisma.MedicineBillInclude;

/**
 * Close a prescription without a bill: the patient is buying elsewhere, the
 * medicines are not kept, or the patient declined. A reason is mandatory and
 * the closure is written to the audit log and listed for the owner, because
 * "not dispensed" is also what an unbilled sale would look like.
 */
export const closePrescription = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const hospitalId = req.user!.hospitalId;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.replace(/\s+/g, ' ').trim() : '';
    if (reason.length < 3 || reason.length > 200) {
      res.status(400).json({ error: 'A reason of 3 to 200 characters is required.' });
      return;
    }

    const closed = await prisma.$transaction(async (tx) => {
      // Same lock as billing, so a prescription cannot be billed and closed at once.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Prescription" WHERE "id" = ${id} FOR UPDATE
      `;
      if (locked.length === 0) throw new HttpError(404, 'Prescription not found');
      const prescription = await tx.prescription.findFirst({
        where: { id, hospitalId, isDeleted: false },
        include: { medicineBills: { where: { isDeleted: false }, select: { billNumber: true } }, items: { select: { medicineName: true } } },
      });
      if (!prescription) throw new HttpError(404, 'Prescription not found');
      if (prescription.medicineBills.length > 0) {
        throw new HttpError(409, `This prescription has already been billed (${prescription.medicineBills[0].billNumber})`, 'ALREADY_BILLED');
      }
      if (prescription.closedAt) throw new HttpError(409, 'This prescription is already closed', 'ALREADY_CLOSED');
      const updated = await tx.prescription.update({
        where: { id },
        data: { closedAt: new Date(), closedById: req.user!.userId, closedReason: reason },
      });
      return { updated, medicines: prescription.items.map((i) => i.medicineName) };
    });

    await logAudit(
      req.user!.userId,
      'PRESCRIPTION_CLOSED_WITHOUT_BILL',
      'PHARMACY_BILLING',
      null,
      { prescriptionId: id, patientId: closed.updated.patientId, reason, medicines: closed.medicines },
      req.ip as string
    );

    const stillPendingLab = await prisma.labOrder.count({
      where: { patientId: closed.updated.patientId, isDeleted: false, status: { in: ['PENDING', 'PAID'] } },
    });
    if (stillPendingLab === 0) {
      await transitionPatientQueueStatus(closed.updated.patientId, QueueStatus.COMPLETED);
    }

    res.json({ id, closedAt: closed.updated.closedAt, closedReason: reason });
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[pharmacy.closePrescription] error', error);
    res.status(500).json({ error: 'Failed to close the prescription' });
  }
};

/** Prescriptions closed without a bill, newest first, for the owner to review. */
export const getClosedPrescriptions = async (req: Request, res: Response) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 366);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await prisma.prescription.findMany({
      where: { hospitalId: req.user!.hospitalId, isDeleted: false, closedAt: { gte: since } },
      select: {
        id: true,
        closedAt: true,
        closedReason: true,
        closedBy: { select: { fullName: true, username: true } },
        patient: { select: { firstName: true, lastName: true, patientCode: true } },
        consultation: { select: { doctor: { select: { fullName: true, username: true } } } },
        items: { select: { medicineName: true, quantity: true } },
      },
      orderBy: { closedAt: 'desc' },
      take: 500,
    });
    res.json(rows);
  } catch (error) {
    console.error('[pharmacy.closedPrescriptions] error', error);
    res.status(500).json({ error: 'Failed to load closed prescriptions' });
  }
};

/** The pharmacy bills of one India calendar day (today when no date is given), newest first. */
export const getPharmacyBills = async (req: Request, res: Response) => {
  try {
    const day = typeof req.query.date === 'string' && req.query.date ? req.query.date : todayIST();
    const range = istDayRange(day);
    if (!range) {
      res.status(400).json({ error: 'date must be written as YYYY-MM-DD' });
      return;
    }
    const bills = await prisma.medicineBill.findMany({
      where: { hospitalId: req.user!.hospitalId, isDeleted: false, createdAt: { gte: range.from, lt: range.to } },
      include: BILL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    res.json(bills);
  } catch (error) {
    console.error('[pharmacy.bills] error', error);
    res.status(500).json({ error: 'Failed to load bills' });
  }
};

/** A bill to print again. Every reprint is written to the audit log. */
export const reprintPharmacyBill = async (req: Request, res: Response) => {
  try {
    const bill = await prisma.medicineBill.findFirst({
      where: { id: String(req.params.id), hospitalId: req.user!.hospitalId, isDeleted: false },
      include: BILL_INCLUDE,
    });
    if (!bill) {
      res.status(404).json({ error: 'Bill not found' });
      return;
    }
    await logAudit(req.user!.userId, 'PHARMACY_BILL_REPRINTED', 'PHARMACY_BILLING', null, { billNumber: bill.billNumber, amount: bill.amount }, req.ip as string);
    res.json(bill);
  } catch (error) {
    console.error('[pharmacy.reprint] error', error);
    res.status(500).json({ error: 'Failed to load the bill' });
  }
};
