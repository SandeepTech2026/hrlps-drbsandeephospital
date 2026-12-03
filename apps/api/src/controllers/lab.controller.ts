import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { transitionPatientQueueStatus } from '../services/queue.service';
import { LabOrderStatus, Prisma, QueueStatus } from '@prisma/client';
import { HttpError, isHttpError } from '../utils/http-error';
import { normalizePaymentMode, parsePaymentReference, PAYMENT_MODES, roundMoney, todayStampIST, todayIST, istDayRange } from '../utils/validation';
import { nextLabBillNumber } from '../services/sequence.service';

export const getPendingLabOrders = async (req: Request, res: Response) => {
  try {
    const orders = await prisma.labOrder.findMany({
      // Open orders: waiting for payment (PENDING) and paid but not yet done
      // (PAID). A paid order must stay on the list until the technician marks
      // it completed, otherwise it could never be closed after a page reload.
      where: { status: { in: [LabOrderStatus.PENDING, LabOrderStatus.PAID] }, hospitalId: req.user!.hospitalId, isDeleted: false },
      include: {
        patient: { select: { firstName: true, lastName: true, patientCode: true, mobile: true } },
        service: true,
        consultation: { select: { doctor: { select: { fullName: true, username: true } } } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(orders);
  } catch (error) {
    console.error('[getPendingLabOrders] error:', error);
    res.status(500).json({ error: 'Failed to fetch lab orders' });
  }
};

export const generateLabBill = async (req: Request, res: Response) => {
  try {
    const { labOrderIds } = req.body;
    const hospitalId = req.user!.hospitalId;

    if (!Array.isArray(labOrderIds) || labOrderIds.length === 0 || labOrderIds.some((id) => typeof id !== 'string' || !id)) {
      res.status(400).json({ error: 'No lab orders provided' });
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

    const orderIds = [...new Set<string>(labOrderIds)];

    const result = await prisma.$transaction(async (tx) => {
      // Claim the orders first. Only orders that are still PENDING, belong to
      // this hospital and are not deleted move to PAID; if that is not every
      // order requested, the whole bill is rolled back. This is what stops
      // the same order being billed twice by two requests at the same moment.
      const claimed = await tx.labOrder.updateMany({
        where: { id: { in: orderIds }, hospitalId, isDeleted: false, status: LabOrderStatus.PENDING },
        data: { status: LabOrderStatus.PAID },
      });
      if (claimed.count !== orderIds.length) {
        throw new HttpError(409, 'One or more lab orders were not found or have already been billed', 'ALREADY_BILLED');
      }

      const labOrders = await tx.labOrder.findMany({
        where: { id: { in: orderIds }, hospitalId },
        include: { service: true },
      });

      // One bill is for one patient. Without this check, orders belonging to
      // several patients could be billed together under the first one.
      const patientIds = new Set(labOrders.map((order) => order.patientId));
      if (patientIds.size !== 1) {
        throw new HttpError(400, 'All lab orders on one bill must belong to the same patient', 'MIXED_PATIENTS');
      }
      const patientId = labOrders[0].patientId;

      // Prices come from the service catalog, never from the request.
      const billItemsData = labOrders.map((order) => ({ labOrderId: order.id, unitPrice: order.service.price }));
      const totalAmount = roundMoney(billItemsData.reduce((sum, item) => sum + num(item.unitPrice), 0));

      return tx.labBill.create({
        data: {
          patientId,
          billNumber: await nextLabBillNumber(tx, hospitalId, todayStampIST()),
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
          items: { include: { labOrder: { select: { service: { select: { name: true } } } } } },
          collectedBy: { select: { fullName: true, username: true } },
        }
      });
    });

    await logAudit(
      req.user!.userId,
      'GENERATE_LAB_BILL',
      'LAB_BILLING',
      null,
      { billNumber: result.billNumber, amount: result.amount, paymentMode, paymentReference, labOrderIds: orderIds },
      req.ip as string
    );

    res.status(201).json(result);
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[generateLabBill] error:', error);
    res.status(500).json({ error: 'Failed to generate lab bill' });
  }
};

export const markTestCompleted = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const order = await prisma.labOrder.findFirst({ where: { id: id as string, hospitalId: req.user!.hospitalId, isDeleted: false } });
    
    if (!order) {
      res.status(404).json({ error: 'Lab order not found' });
      return;
    }

    if (order.status !== LabOrderStatus.PAID) {
      res.status(400).json({ error: 'Cannot complete test without payment confirmation' });
      return;
    }

    const updated = await prisma.labOrder.update({
      where: { id: id as string },
      data: { status: LabOrderStatus.COMPLETED }
    });

    await logAudit(
      req.user!.userId,
      'MARK_LAB_TEST_COMPLETED',
      'LAB_MANAGEMENT',
      { status: order.status },
      { status: updated.status },
      req.ip as string
    );

    // Advance the queue only once every lab order for this patient today is
    // done — a patient can have multiple pending tests.
    const stillPending = await prisma.labOrder.count({
      where: { patientId: order.patientId, isDeleted: false, status: { in: [LabOrderStatus.PENDING, LabOrderStatus.PAID] } },
    });
    if (stillPending === 0) {
      const hasUnbilledPrescription = await prisma.prescription.count({
        where: { patientId: order.patientId, isDeleted: false, closedAt: null, items: { some: {} }, medicineBills: { none: {} } },
      });
      await transitionPatientQueueStatus(
        order.patientId,
        hasUnbilledPrescription > 0 ? QueueStatus.PHARMACY_PENDING : QueueStatus.COMPLETED
      );
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update lab order' });
  }
};

const LAB_BILL_INCLUDE = {
  items: {
    include: {
      labOrder: {
        select: {
          service: { select: { name: true } },
          consultation: { select: { doctor: { select: { fullName: true, username: true } } } },
        },
      },
    },
  },
  collectedBy: { select: { fullName: true, username: true } },
  patient: { select: { firstName: true, lastName: true, patientCode: true, mobile: true } },
} satisfies Prisma.LabBillInclude;

/** The lab bills of one India calendar day (today when no date is given), newest first. */
export const getLabBills = async (req: Request, res: Response) => {
  try {
    const day = typeof req.query.date === 'string' && req.query.date ? req.query.date : todayIST();
    const range = istDayRange(day);
    if (!range) {
      res.status(400).json({ error: 'date must be written as YYYY-MM-DD' });
      return;
    }
    const bills = await prisma.labBill.findMany({
      where: { hospitalId: req.user!.hospitalId, isDeleted: false, createdAt: { gte: range.from, lt: range.to } },
      include: LAB_BILL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    res.json(bills);
  } catch (error) {
    console.error('[lab.bills] error', error);
    res.status(500).json({ error: 'Failed to load bills' });
  }
};

/** A bill to print again. Every reprint is written to the audit log. */
export const reprintLabBill = async (req: Request, res: Response) => {
  try {
    const bill = await prisma.labBill.findFirst({
      where: { id: String(req.params.id), hospitalId: req.user!.hospitalId, isDeleted: false },
      include: LAB_BILL_INCLUDE,
    });
    if (!bill) {
      res.status(404).json({ error: 'Bill not found' });
      return;
    }
    await logAudit(req.user!.userId, 'LAB_BILL_REPRINTED', 'LAB_BILLING', null, { billNumber: bill.billNumber, amount: bill.amount }, req.ip as string);
    res.json(bill);
  } catch (error) {
    console.error('[lab.reprint] error', error);
    res.status(500).json({ error: 'Failed to load the bill' });
  }
};
