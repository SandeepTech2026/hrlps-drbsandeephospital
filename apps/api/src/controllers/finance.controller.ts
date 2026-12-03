import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';

export const getTransactions = async (req: Request, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'desc' }
    });
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
};

export const getDailyClosing = async (req: Request, res: Response) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const transactions = await prisma.transaction.findMany({
      where: {
        isDeleted: false,
        createdAt: { gte: today }
      }
    });

    let totalCollections = 0;
    let totalExpenses = 0;
    
    const summary = {
      opRevenue: 0,
      pharmacyRevenue: 0,
      labRevenue: 0,
      admissionRevenue: 0,
      procedureRevenue: 0,
      purchaseExpense: 0,
      otherExpense: 0,
      salaryExpense: 0
    };

    transactions.forEach(txn => {
      if (txn.category.includes('Revenue')) {
        totalCollections += num(txn.amount);
        if (txn.category === 'OP Revenue') summary.opRevenue += num(txn.amount);
        if (txn.category === 'Pharmacy Revenue') summary.pharmacyRevenue += num(txn.amount);
        if (txn.category === 'Lab Revenue') summary.labRevenue += num(txn.amount);
        if (txn.category === 'Admission Revenue') summary.admissionRevenue += num(txn.amount);
        if (txn.category === 'Procedure Revenue') summary.procedureRevenue += num(txn.amount);
      } else if (txn.category.includes('Expense')) {
        totalExpenses += num(txn.amount);
        if (txn.category === 'Purchase Expense') summary.purchaseExpense += num(txn.amount);
        if (txn.category === 'Salary Expense') summary.salaryExpense += num(txn.amount);
        if (txn.category === 'Other Expense') summary.otherExpense += num(txn.amount);
      }
    });

    res.json({
      summary,
      totalCollections,
      totalExpenses,
      netCash: totalCollections - totalExpenses
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch daily closing' });
  }
};

export const generateDischargeBill = async (req: Request, res: Response) => {
  try {
    const { admissionId } = req.body;

    const admission = await prisma.admission.findUnique({
      where: { id: admissionId, isDeleted: false },
      include: { patient: true, bed: { include: { room: true } } }
    });

    if (!admission) {
      res.status(404).json({ error: 'Admission not found' });
      return;
    }

    // Check pending bills
    const unpaidLabOrders = await prisma.labOrder.count({
      where: { patientId: admission.patientId, status: 'PENDING', isDeleted: false }
    });

    if (unpaidLabOrders > 0) {
      res.status(400).json({ error: 'Pending lab bills exist' });
      return;
    }

    // Calculate total amount from room, procedures, surgeries
    // Note: This is simplified for MVP. In a real system, you sum all unpaid charges during stay.
    const daysAdmitted = Math.max(1, Math.ceil((new Date().getTime() - admission.admissionDate.getTime()) / (1000 * 60 * 60 * 24)));
    const roomCharge = num(admission.bed.room.dailyCharge) * daysAdmitted;
    const bedCharge = num(admission.bed.dailyCharge) * daysAdmitted;

    const totalAmount = roomCharge + bedCharge;

    const count = await prisma.dischargeBill.count();
    const billNumber = `DIS-2026${String(count + 1).padStart(5, '0')}`;

    const dischargeBill = await prisma.$transaction(async (tx) => {
      const bill = await tx.dischargeBill.create({
        data: {
          billNumber,
          patientId: admission.patientId,
          admissionId,
          totalAmount,
          paymentMode: 'Cash'
        }
      });

      await tx.admission.update({
        where: { id: admissionId },
        data: { status: 'DISCHARGED', dischargeDate: new Date() }
      });

      await tx.bed.update({
        where: { id: admission.bedId },
        data: { status: 'AVAILABLE' }
      });

      const txn = await tx.transaction.count();
      await tx.transaction.create({
        data: {
          transactionNumber: `TXN-${String(txn + 1).padStart(6, '0')}`,
          category: 'Admission Revenue',
          amount: totalAmount,
          paymentMode: 'Cash',
          sourceModule: 'ADMISSIONS'
        }
      });

      return bill;
    });

    await logAudit(req.user!.userId, 'DISCHARGE_PATIENT', 'ADMISSIONS', null, dischargeBill, req.ip as string);

    res.status(201).json(dischargeBill);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate discharge bill' });
  }
};

export const exportLedgerCsv = async (req: Request, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'desc' }
    });

    let csv = 'Transaction Number,Date,Category,Source Module,Payment Mode,Amount\n';
    transactions.forEach(t => {
      // Escape potential commas or quotes
      csv += `${t.transactionNumber},${t.createdAt.toISOString()},"${t.category}","${t.sourceModule}","${t.paymentMode}",${t.amount}\n`;
    });

    res.header('Content-Type', 'text/csv');
    res.attachment('ledger_export.csv');
    res.send(csv);
  } catch (error) {
    res.status(500).json({ error: 'Failed to export ledger' });
  }
};

export const getAnalyticsData = async (req: Request, res: Response) => {
  try {
    // Return structured data for Chart.js
    // For MVP, we simply aggregate by category
    const transactions = await prisma.transaction.findMany({ where: { isDeleted: false } });
    
    const revenueByCategory: Record<string, number> = {};
    const expensesByCategory: Record<string, number> = {};

    transactions.forEach(t => {
      if (t.category.includes('Revenue')) {
        revenueByCategory[t.category] = (revenueByCategory[t.category] || 0) + num(t.amount);
      } else if (t.category.includes('Expense')) {
        expensesByCategory[t.category] = (expensesByCategory[t.category] || 0) + num(t.amount);
      }
    });

    res.json({
      revenue: revenueByCategory,
      expenses: expensesByCategory
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
};
