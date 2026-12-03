import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';

/**
 * Super Admin Dashboard
 * -----------------------------------------------------------------------------
 * Aggregates hospital-wide operational + financial KPIs in a single response so
 * the Super Admin overview screen can render without a waterfall of requests.
 *
 * Revenue is computed directly from the source-of-truth billing tables
 * (OP visits, pharmacy bills, lab bills, procedure bills, discharge bills)
 * rather than the Transaction ledger, so figures stay correct even if a module
 * has not posted a ledger entry yet.
 */

// ---- date helpers -----------------------------------------------------------

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const startOfYear = (d: Date) => new Date(d.getFullYear(), 0, 1);

type Range = { gte: Date; lt: Date };

interface RevenueBreakdown {
  op: number;
  pharmacy: number;
  lab: number;
  procedure: number;
  discharge: number;
  total: number;
}

/**
 * Sum revenue from every billing source within a half-open [gte, lt) window.
 * Prisma `_sum` returns null when no rows match, so each value is coerced to 0.
 */
async function revenueForRange(range: Range): Promise<RevenueBreakdown> {
  const notDeleted = { isDeleted: false };

  const [op, pharmacy, lab, procedure, discharge] = await Promise.all([
    prisma.opVisit.aggregate({
      _sum: { amountPaid: true },
      where: { ...notDeleted, visitDate: range },
    }),
    prisma.medicineBill.aggregate({
      _sum: { amount: true },
      where: { ...notDeleted, createdAt: range },
    }),
    prisma.labBill.aggregate({
      _sum: { amount: true },
      where: { ...notDeleted, createdAt: range },
    }),
    prisma.procedureBill.aggregate({
      _sum: { amount: true },
      where: { ...notDeleted, createdAt: range },
    }),
    prisma.dischargeBill.aggregate({
      _sum: { totalAmount: true },
      where: { ...notDeleted, createdAt: range },
    }),
  ]);

  const opRev = num(op._sum.amountPaid);
  const pharmacyRev = num(pharmacy._sum.amount);
  const labRev = num(lab._sum.amount);
  const procedureRev = num(procedure._sum.amount);
  const dischargeRev = num(discharge._sum.totalAmount);

  return {
    op: opRev,
    pharmacy: pharmacyRev,
    lab: labRev,
    procedure: procedureRev,
    discharge: dischargeRev,
    total: opRev + pharmacyRev + labRev + procedureRev + dischargeRev,
  };
}

/**
 * Reception Dashboard
 * -----------------------------------------------------------------------------
 * Front-desk-scoped view — today's patients/queue/revenue, not the hospital-
 * wide financial/doctor-performance rollups the Super Admin dashboard needs.
 * Deliberately a separate endpoint (not a permission loosening of /summary)
 * because the payload shapes serve different consumers.
 */
export const getReceptionDashboard = async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStart = startOfDay(now);
    const tomorrowStart = addDays(todayStart, 1);
    const todayRange: Range = { gte: todayStart, lt: tomorrowStart };

    const [
      todaysVisits,
      queueByStatus,
      pendingLabOrders,
      pendingPrescriptions,
      appointmentsToday,
      busyDoctorIds,
      totalDoctors,
      recentRegistrations,
    ] = await Promise.all([
      prisma.opVisit.findMany({
        where: { isDeleted: false, visitDate: todayRange },
        select: { patientId: true, status: true, amountPaid: true },
      }),
      prisma.queueEntry.groupBy({
        by: ['status'],
        where: { isDeleted: false, queuedAt: todayRange },
        _count: { _all: true },
      }),
      prisma.labOrder.count({ where: { isDeleted: false, status: 'PENDING' } }),
      prisma.prescription.count({ where: { isDeleted: false, closedAt: null, medicineBills: { none: {} } } }),
      prisma.appointment.count({ where: { isDeleted: false, scheduledAt: todayRange } }),
      prisma.queueEntry.findMany({
        where: { isDeleted: false, status: 'WITH_DOCTOR', doctorId: { not: null } },
        select: { doctorId: true },
        distinct: ['doctorId'],
      }),
      prisma.user.count({ where: { isDeleted: false, role: 'DOCTOR' } }),
      prisma.patient.findMany({
        where: { isDeleted: false, createdAt: todayRange },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, patientCode: true, firstName: true, lastName: true, createdAt: true },
      }),
    ]);

    const uniquePatientsToday = new Set(todaysVisits.map((v) => v.patientId)).size;
    const newOpCount = todaysVisits.filter((v) => v.status === 'NEW_OP_REQUIRED').length;
    const followUpCount = todaysVisits.filter((v) => v.status === 'FREE_FOLLOW_UP').length;
    const todaysRevenue = todaysVisits.reduce((sum, v) => sum + num(v.amountPaid), 0);

    const queueCounts: Record<string, number> = {};
    for (const row of queueByStatus) queueCounts[row.status] = row._count._all;
    const waiting = queueCounts['WAITING'] ?? 0;
    const completed = queueCounts['COMPLETED'] ?? 0;
    const cancelled = queueCounts['CANCELLED'] ?? 0;
    const currentQueueSize = Object.entries(queueCounts)
      .filter(([status]) => status !== 'COMPLETED' && status !== 'CANCELLED')
      .reduce((sum, [, count]) => sum + count, 0);

    const busyCount = busyDoctorIds.length;

    res.json({
      todaysPatients: uniquePatientsToday,
      waitingPatients: waiting,
      currentQueueSize,
      completedVisits: completed,
      cancelledVisits: cancelled,
      todaysRevenue,
      pendingBills: pendingLabOrders + pendingPrescriptions,
      appointmentsToday,
      walkInPatients: newOpCount,
      followUpPatients: followUpCount,
      doctorsAvailable: Math.max(0, totalDoctors - busyCount),
      doctorsBusy: busyCount,
      queueByStatus: queueCounts,
      recentRegistrations,
      generatedAt: now,
    });
  } catch (error) {
    console.error('[dashboard] failed to build reception summary', error);
    res.status(500).json({ error: 'Failed to load reception dashboard' });
  }
};

export const getSuperAdminDashboard = async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStart = startOfDay(now);
    const tomorrowStart = addDays(todayStart, 1);
    const yesterdayStart = addDays(todayStart, -1);
    const monthStart = startOfMonth(now);
    const yearStart = startOfYear(now);

    const todayRange: Range = { gte: todayStart, lt: tomorrowStart };
    const yesterdayRange: Range = { gte: yesterdayStart, lt: todayStart };
    const monthRange: Range = { gte: monthStart, lt: tomorrowStart };
    const yearRange: Range = { gte: yearStart, lt: tomorrowStart };

    const [
      todayRevenue,
      yesterdayRevenue,
      monthRevenue,
      yearRevenue,
      todaysVisits,
      pendingLabOrders,
      pendingReports,
      pendingPrescriptions,
      lowStockMedicines,
      expiredMedicines,
      lowStockCount,
      expiredCount,
      doctorPerf,
      recentAudit,
      totals,
    ] = await Promise.all([
      revenueForRange(todayRange),
      revenueForRange(yesterdayRange),
      revenueForRange(monthRange),
      revenueForRange(yearRange),

      // Today's OP visits (for patient count + OP breakdown)
      prisma.opVisit.findMany({
        where: { isDeleted: false, visitDate: todayRange },
        select: { patientId: true, status: true },
      }),

      // Pending bills: unpaid lab orders
      prisma.labOrder.count({ where: { isDeleted: false, status: 'PENDING' } }),

      // Pending reports: paid lab orders awaiting result entry
      prisma.labOrder.count({ where: { isDeleted: false, status: 'PAID' } }),

      // Pending bills: prescriptions not yet billed
      prisma.prescription.count({
        where: { isDeleted: false, closedAt: null, medicineBills: { none: {} } },
      }),

      // Low-stock alert list (stock at or below reorder level)
      prisma.$queryRaw<
        Array<{ id: string; name: string; stockQuantity: number; reorderLevel: number }>
      >`
        SELECT id, name, "stockQuantity", COALESCE("reorderLevel", 10) AS "reorderLevel"
        FROM "Medicine"
        WHERE "isDeleted" = false
          AND "stockQuantity" <= COALESCE("reorderLevel", 10)
        ORDER BY "stockQuantity" ASC
        LIMIT 8
      `,

      // Expired medicines still holding stock
      prisma.medicine.findMany({
        where: { isDeleted: false, expiryDate: { lt: now }, stockQuantity: { gt: 0 } },
        select: { id: true, name: true, batchNumber: true, expiryDate: true, stockQuantity: true },
        orderBy: { expiryDate: 'asc' },
        take: 8,
      }),

      prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count
        FROM "Medicine"
        WHERE "isDeleted" = false
          AND "stockQuantity" <= COALESCE("reorderLevel", 10)
      `,

      prisma.medicine.count({
        where: { isDeleted: false, expiryDate: { lt: now }, stockQuantity: { gt: 0 } },
      }),

      // Consultation volume per doctor this month — the full (unlimited) set,
      // so it can drive both the doctor leaderboard (top 8) and the
      // department rollup below without a second query.
      prisma.consultation.groupBy({
        by: ['doctorId'],
        where: { isDeleted: false, createdAt: monthRange },
        _count: { _all: true },
        orderBy: { _count: { doctorId: 'desc' } },
      }),

      // Recent activity / audit feed
      prisma.auditLog.findMany({
        where: { isDeleted: false },
        orderBy: { timestamp: 'desc' },
        take: 12,
        include: { user: { select: { username: true, role: true } } },
      }),

      // Registry totals for the header/overview strip
      Promise.all([
        prisma.patient.count({ where: { isDeleted: false } }),
        prisma.user.count({ where: { isDeleted: false, role: 'DOCTOR' } }),
        prisma.medicine.count({ where: { isDeleted: false } }),
      ]),
    ]);

    // ---- derive OP + patient metrics ----
    const uniquePatientsToday = new Set(todaysVisits.map((v) => v.patientId)).size;
    const newOpCount = todaysVisits.filter((v) => v.status === 'NEW_OP_REQUIRED').length;
    const followUpCount = todaysVisits.filter((v) => v.status === 'FREE_FOLLOW_UP').length;

    // ---- resolve doctor names + departments for the performance tables ----
    const doctorIds = doctorPerf.map((d) => d.doctorId);
    const doctors = await prisma.user.findMany({
      where: { id: { in: doctorIds } },
      select: { id: true, username: true, departmentId: true },
    });
    const doctorById = new Map(doctors.map((d) => [d.id, d]));

    const doctorPerformance = doctorPerf.slice(0, 8).map((d) => ({
      doctorId: d.doctorId,
      name: doctorById.get(d.doctorId)?.username ?? 'Unknown',
      consultations: d._count._all,
    }));

    // Roll consultations up from doctor -> department. Doctors without a
    // department (not yet assigned) are bucketed under "Unassigned" rather
    // than silently dropped, so the total stays reconcilable with doctorPerformance.
    const deptIds = [...new Set(doctors.map((d) => d.departmentId).filter(Boolean))] as string[];
    const departments = deptIds.length
      ? await prisma.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } })
      : [];
    const deptNameById = new Map(departments.map((d) => [d.id, d.name]));

    const deptTotals = new Map<string, number>();
    for (const d of doctorPerf) {
      const deptId = doctorById.get(d.doctorId)?.departmentId;
      const key = deptId ? deptNameById.get(deptId) ?? 'Unassigned' : 'Unassigned';
      deptTotals.set(key, (deptTotals.get(key) ?? 0) + d._count._all);
    }
    const departmentPerformance = [...deptTotals.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    const [totalPatients, totalDoctors, totalMedicines] = totals;

    res.json({
      overview: {
        totalPatients,
        totalDoctors,
        totalMedicines,
      },
      revenue: {
        today: todayRevenue,
        yesterday: yesterdayRevenue,
        month: monthRevenue,
        year: yearRevenue,
      },
      patients: {
        today: uniquePatientsToday,
        newOp: newOpCount,
        followUp: followUpCount,
      },
      pharmacyRevenueToday: todayRevenue.pharmacy,
      labRevenueToday: todayRevenue.lab,
      pending: {
        bills: pendingLabOrders + pendingPrescriptions,
        reports: pendingReports,
      },
      alerts: {
        lowStockCount: Number(lowStockCount[0]?.count ?? 0),
        expiredCount,
        lowStock: lowStockMedicines,
        expired: expiredMedicines,
      },
      doctorPerformance,
      departmentPerformance,
      recentActivity: recentAudit.map((a) => ({
        id: a.id,
        action: a.action,
        module: a.module,
        actor: a.user?.username ?? 'System',
        role: a.user?.role ?? null,
        timestamp: a.timestamp,
      })),
      generatedAt: now,
    });
  } catch (error) {
    console.error('[dashboard] failed to build super admin summary', error);
    res.status(500).json({ error: 'Failed to load dashboard summary' });
  }
};
