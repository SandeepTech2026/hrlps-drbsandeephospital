import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import {
  istDayRange,
  normalizePaymentMode,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  PaymentMode,
  roundMoney,
  todayIST,
} from '../utils/validation';

export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0,0,0,0));
    const endOfDay = new Date(today.setHours(23,59,59,999));

    // 1. Today's Patients (Unique patients in OP visits today)
    const todaysVisits = await prisma.opVisit.findMany({
      where: {
        visitDate: { gte: startOfDay, lte: endOfDay }
      },
      select: { patientId: true, amountPaid: true, status: true }
    });
    const uniquePatients = new Set(todaysVisits.map(v => v.patientId)).size;

    // 2. Revenues
    const opRevenue = todaysVisits.reduce((sum, v) => sum + num(v.amountPaid), 0);

    const pharmacyBills = await prisma.medicineBill.findMany({
      where: { createdAt: { gte: startOfDay, lte: endOfDay } }
    });
    const pharmacyRevenue = pharmacyBills.reduce((sum, b) => sum + num(b.amount), 0);

    const labBills = await prisma.labBill.findMany({
      where: { createdAt: { gte: startOfDay, lte: endOfDay } }
    });
    const labRevenue = labBills.reduce((sum, b) => sum + num(b.amount), 0);

    const totalRevenue = opRevenue + pharmacyRevenue + labRevenue;

    // 3. OP Breakdowns
    const followUpVisits = todaysVisits.filter(v => v.status === 'FREE_FOLLOW_UP').length;
    const newOpVisits = todaysVisits.filter(v => v.status === 'NEW_OP_REQUIRED').length;

    // 4. Pending Bills
    const pendingLabOrdersCount = await prisma.labOrder.count({
      where: { status: 'PENDING' }
    });
    
    // Using length since we filter related models
    const pendingPrescriptions = await prisma.prescription.findMany({
      where: { medicineBills: { none: {} }, closedAt: null }
    });
    const pendingPrescriptionsCount = pendingPrescriptions.length;

    res.json({
      todaysPatients: uniquePatients,
      opRevenue,
      pharmacyRevenue,
      labRevenue,
      totalRevenue,
      followUpVisits,
      newOpVisits,
      pendingBills: pendingLabOrdersCount + pendingPrescriptionsCount
    });

  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
};

// ---------------------------------------------------------------------------
// Daily collection report
// ---------------------------------------------------------------------------

const NOT_RECORDED = 'NOT_RECORDED';
type ModeKey = PaymentMode | typeof NOT_RECORDED;
type ModeTotals = Record<ModeKey, number>;

const emptyModeTotals = (): ModeTotals => ({
  CASH: 0,
  UPI: 0,
  DEBIT_CARD: 0,
  CREDIT_CARD: 0,
  BANK_TRANSFER: 0,
  [NOT_RECORDED]: 0,
});

interface Collection {
  source: 'OP' | 'PHARMACY' | 'LAB';
  amount: number;
  mode: ModeKey;
  collectorId: string | null;
}

interface Bucket {
  count: number;
  amount: number;
  byMode: ModeTotals;
}

const emptyBucket = (): Bucket => ({ count: 0, amount: 0, byMode: emptyModeTotals() });

const addTo = (bucket: Bucket, entry: Collection) => {
  bucket.count += 1;
  bucket.amount += entry.amount;
  bucket.byMode[entry.mode] += entry.amount;
};

const rounded = (bucket: Bucket): Bucket => ({
  count: bucket.count,
  amount: roundMoney(bucket.amount),
  byMode: Object.fromEntries(Object.entries(bucket.byMode).map(([mode, amount]) => [mode, roundMoney(amount)])) as ModeTotals,
});

const SOURCE_LABELS: Record<Collection['source'], string> = {
  OP: 'OP consultation',
  PHARMACY: 'Pharmacy',
  LAB: 'Laboratory',
};

/**
 * Money collected on one India calendar day, read straight from the bills:
 * by department, by payment mode and by the staff member who took it.
 *
 * Every figure comes from the same three sets of rows, each bill counted
 * exactly once, so the department, mode and staff breakdowns always add up
 * to the same total. Bills created before payment details were recorded
 * show under "not recorded" rather than being guessed as cash.
 *
 * Owner only (see report.routes.ts): cashiers must not see the expected
 * figure before they count their drawer.
 */
export const getDailyCollection = async (req: Request, res: Response) => {
  try {
    const day = typeof req.query.date === 'string' && req.query.date ? req.query.date : todayIST();
    const range = istDayRange(day);
    if (!range) {
      res.status(400).json({ error: 'date must be a valid day in the form YYYY-MM-DD' });
      return;
    }
    const { from, to } = range;
    const hospitalId = req.user!.hospitalId;

    const [opVisits, medicineBills, labBills, procedureBills] = await Promise.all([
      prisma.opVisit.findMany({
        where: { hospitalId, isDeleted: false, visitDate: { gte: from, lt: to } },
        select: { amountPaid: true, status: true, paymentMode: true, collectedById: true },
      }),
      prisma.medicineBill.findMany({
        where: { hospitalId, isDeleted: false, createdAt: { gte: from, lt: to } },
        select: { amount: true, paymentMode: true, collectedById: true },
      }),
      prisma.labBill.findMany({
        where: { hospitalId, isDeleted: false, createdAt: { gte: from, lt: to } },
        select: { amount: true, paymentMode: true, collectedById: true },
      }),
      prisma.procedureBill.findMany({
        where: { isDeleted: false, createdAt: { gte: from, lt: to }, patient: { hospitalId } },
        select: { amount: true },
      }),
    ]);

    const modeOf = (value: string | null): ModeKey => normalizePaymentMode(value) ?? NOT_RECORDED;

    const collections: Collection[] = [
      // A free follow-up collects nothing, so only visits with a fee count here.
      ...opVisits
        .filter((visit) => num(visit.amountPaid) > 0)
        .map((visit): Collection => ({ source: 'OP', amount: num(visit.amountPaid), mode: modeOf(visit.paymentMode), collectorId: visit.collectedById })),
      ...medicineBills.map((bill): Collection => ({ source: 'PHARMACY', amount: num(bill.amount), mode: modeOf(bill.paymentMode), collectorId: bill.collectedById })),
      ...labBills.map((bill): Collection => ({ source: 'LAB', amount: num(bill.amount), mode: modeOf(bill.paymentMode), collectorId: bill.collectedById })),
    ];

    const totals = emptyBucket();
    const bySource: Record<Collection['source'], Bucket> = { OP: emptyBucket(), PHARMACY: emptyBucket(), LAB: emptyBucket() };
    const byCollector = new Map<string | null, Bucket>();

    for (const entry of collections) {
      addTo(totals, entry);
      addTo(bySource[entry.source], entry);
      if (!byCollector.has(entry.collectorId)) byCollector.set(entry.collectorId, emptyBucket());
      addTo(byCollector.get(entry.collectorId)!, entry);
    }

    const collectorIds = [...byCollector.keys()].filter((id): id is string => id !== null);
    const users = collectorIds.length
      ? await prisma.user.findMany({ where: { id: { in: collectorIds } }, select: { id: true, username: true, fullName: true, role: true } })
      : [];
    const userById = new Map(users.map((user) => [user.id, user]));

    const byStaff = [...byCollector.entries()]
      .map(([userId, bucket]) => {
        const user = userId ? userById.get(userId) : undefined;
        return {
          userId,
          name: userId ? user?.fullName || user?.username || 'Unknown user' : 'Not recorded',
          role: user?.role ?? null,
          ...rounded(bucket),
        };
      })
      .sort((a, b) => b.amount - a.amount);

    res.json({
      date: day,
      from,
      to,
      totals: rounded(totals),
      bySource: (Object.keys(bySource) as Array<Collection['source']>).map((source) => ({
        source,
        label: SOURCE_LABELS[source],
        ...rounded(bySource[source]),
      })),
      byStaff,
      opVisits: {
        paid: opVisits.filter((visit) => visit.status === 'NEW_OP_REQUIRED').length,
        freeFollowUps: opVisits.filter((visit) => visit.status === 'FREE_FOLLOW_UP').length,
      },
      // Procedure charges are raised when a consultation is completed, but the
      // system does not yet record their payment. They are shown separately
      // and are NOT part of the collected totals above.
      billedWithoutPaymentRecord: {
        procedures: { count: procedureBills.length, amount: roundMoney(procedureBills.reduce((sum, bill) => sum + num(bill.amount), 0)) },
      },
      paymentModes: [
        ...PAYMENT_MODES.map((key) => ({ key, label: PAYMENT_MODE_LABELS[key] })),
        { key: NOT_RECORDED, label: 'Not recorded' },
      ],
    });
  } catch (error) {
    console.error('[report.dailyCollection] error', error);
    res.status(500).json({ error: 'Failed to build the daily collection report' });
  }
};

// ---------------------------------------------------------------------------
// Collections over a date range (owner Reports screen)
// ---------------------------------------------------------------------------

const MAX_REPORT_DAYS = 366;

/**
 * GET /api/reports/collections?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Money actually collected between two India calendar days (both included):
 * totals, by department, by payment mode, by staff member and day by day.
 * Uses the same rules as the daily collection report, so the two always agree.
 */
export const getCollectionsReport = async (req: Request, res: Response) => {
  try {
    const today = todayIST();
    const fromDay = typeof req.query.from === 'string' && req.query.from ? req.query.from : today;
    const toDay = typeof req.query.to === 'string' && req.query.to ? req.query.to : today;
    const first = istDayRange(fromDay);
    const last = istDayRange(toDay);
    if (!first || !last) {
      res.status(400).json({ error: 'from and to must be valid days in the form YYYY-MM-DD' });
      return;
    }
    if (last.from < first.from) {
      res.status(400).json({ error: 'The "to" day cannot be before the "from" day' });
      return;
    }
    const dayCount = Math.round((last.from.getTime() - first.from.getTime()) / 86_400_000) + 1;
    if (dayCount > MAX_REPORT_DAYS) {
      res.status(400).json({ error: `A report can cover at most ${MAX_REPORT_DAYS} days` });
      return;
    }
    const from = first.from;
    const to = last.to;
    const hospitalId = req.user!.hospitalId;

    const [opVisits, medicineBills, labBills] = await Promise.all([
      prisma.opVisit.findMany({
        where: { hospitalId, isDeleted: false, visitDate: { gte: from, lt: to } },
        select: { amountPaid: true, status: true, paymentMode: true, collectedById: true, visitDate: true },
      }),
      prisma.medicineBill.findMany({
        where: { hospitalId, isDeleted: false, createdAt: { gte: from, lt: to } },
        select: { amount: true, paymentMode: true, collectedById: true, createdAt: true },
      }),
      prisma.labBill.findMany({
        where: { hospitalId, isDeleted: false, createdAt: { gte: from, lt: to } },
        select: { amount: true, paymentMode: true, collectedById: true, createdAt: true },
      }),
    ]);

    const modeOf = (value: string | null): ModeKey => normalizePaymentMode(value) ?? NOT_RECORDED;
    type Dated = Collection & { day: string };
    const collections: Dated[] = [
      ...opVisits
        .filter((visit) => num(visit.amountPaid) > 0)
        .map((visit): Dated => ({ source: 'OP', amount: num(visit.amountPaid), mode: modeOf(visit.paymentMode), collectorId: visit.collectedById, day: todayIST(visit.visitDate) })),
      ...medicineBills.map((bill): Dated => ({ source: 'PHARMACY', amount: num(bill.amount), mode: modeOf(bill.paymentMode), collectorId: bill.collectedById, day: todayIST(bill.createdAt) })),
      ...labBills.map((bill): Dated => ({ source: 'LAB', amount: num(bill.amount), mode: modeOf(bill.paymentMode), collectorId: bill.collectedById, day: todayIST(bill.createdAt) })),
    ];

    const emptySources = (): Record<Collection['source'], Bucket> => ({ OP: emptyBucket(), PHARMACY: emptyBucket(), LAB: emptyBucket() });
    const totals = emptyBucket();
    const bySource = emptySources();
    const byCollector = new Map<string | null, Bucket>();

    // One row per calendar day, including days with no collections.
    const days = new Map<string, { total: Bucket; sources: Record<Collection['source'], Bucket>; paidVisits: number; freeFollowUps: number }>();
    for (let i = 0; i < dayCount; i += 1) {
      const day = todayIST(new Date(from.getTime() + i * 86_400_000));
      days.set(day, { total: emptyBucket(), sources: emptySources(), paidVisits: 0, freeFollowUps: 0 });
    }

    for (const entry of collections) {
      addTo(totals, entry);
      addTo(bySource[entry.source], entry);
      if (!byCollector.has(entry.collectorId)) byCollector.set(entry.collectorId, emptyBucket());
      addTo(byCollector.get(entry.collectorId)!, entry);
      const row = days.get(entry.day);
      if (row) {
        addTo(row.total, entry);
        addTo(row.sources[entry.source], entry);
      }
    }
    for (const visit of opVisits) {
      const row = days.get(todayIST(visit.visitDate));
      if (!row) continue;
      if (visit.status === 'NEW_OP_REQUIRED') row.paidVisits += 1;
      else if (visit.status === 'FREE_FOLLOW_UP') row.freeFollowUps += 1;
    }

    const collectorIds = [...byCollector.keys()].filter((id): id is string => id !== null);
    const users = collectorIds.length
      ? await prisma.user.findMany({ where: { id: { in: collectorIds } }, select: { id: true, username: true, fullName: true, role: true } })
      : [];
    const userById = new Map(users.map((user) => [user.id, user]));

    res.json({
      fromDay,
      toDay,
      dayCount,
      totals: rounded(totals),
      bySource: (Object.keys(bySource) as Array<Collection['source']>).map((source) => ({
        source,
        label: SOURCE_LABELS[source],
        ...rounded(bySource[source]),
      })),
      byStaff: [...byCollector.entries()]
        .map(([userId, bucket]) => {
          const user = userId ? userById.get(userId) : undefined;
          return {
            userId,
            name: userId ? user?.fullName || user?.username || 'Unknown user' : 'Not recorded',
            role: user?.role ?? null,
            ...rounded(bucket),
          };
        })
        .sort((a, b) => b.amount - a.amount),
      byDay: [...days.entries()].map(([day, row]) => ({
        day,
        count: row.total.count,
        amount: roundMoney(row.total.amount),
        op: roundMoney(row.sources.OP.amount),
        pharmacy: roundMoney(row.sources.PHARMACY.amount),
        lab: roundMoney(row.sources.LAB.amount),
        paidVisits: row.paidVisits,
        freeFollowUps: row.freeFollowUps,
      })),
      opVisits: {
        paid: opVisits.filter((visit) => visit.status === 'NEW_OP_REQUIRED').length,
        freeFollowUps: opVisits.filter((visit) => visit.status === 'FREE_FOLLOW_UP').length,
      },
      paymentModes: [
        ...PAYMENT_MODES.map((key) => ({ key, label: PAYMENT_MODE_LABELS[key] })),
        { key: NOT_RECORDED, label: 'Not recorded' },
      ],
    });
  } catch (error) {
    console.error('[report.collections] error', error);
    res.status(500).json({ error: 'Failed to build the collections report' });
  }
};
