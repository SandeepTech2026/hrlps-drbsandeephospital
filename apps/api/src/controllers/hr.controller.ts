import { Request, Response } from 'express';
import prisma from '../config/db';

export const markAttendance = async (req: Request, res: Response) => {
  try {
    const { userId, status } = req.body;
    
    // Simplistic check for MVP
    const attendance = await prisma.staffAttendance.create({
      data: {
        userId,
        status,
        checkIn: status === 'PRESENT' ? new Date() : null
      }
    });
    
    res.status(201).json(attendance);
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark attendance' });
  }
};

export const getAttendance = async (req: Request, res: Response) => {
  try {
    const records = await prisma.staffAttendance.findMany({
      where: { isDeleted: false },
      include: { user: { select: { username: true, role: true } } },
      orderBy: { date: 'desc' }
    });
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
};

export const processPayroll = async (req: Request, res: Response) => {
  try {
    const { userId, month, baseSalary } = req.body;

    // Check if payroll already processed for this user/month
    const existing = await prisma.payroll.findFirst({
      where: { userId, month, isDeleted: false }
    });
    if (existing) {
      res.status(400).json({ error: 'Payroll already processed for this month' });
      return;
    }

    // Calculate dynamic commissions
    // For MVP, if it's a DOCTOR, fetch all their completed consultations & surgeries for the month and calculate total revenue.
    let commissions = 0;
    
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user?.role === 'DOCTOR') {
      const commRules = await prisma.doctorCommission.findMany({ where: { doctorId: userId, isDeleted: false } });
      const opRule = commRules.find(r => r.serviceType === 'OP_CONSULTATION');
      if (opRule) {
        // Simplified: Count consultations (In real world, calculate date range)
        const consultCount = await prisma.consultation.count({ where: { doctorId: userId } });
        // Assume standard fee 300
        commissions += (consultCount * 300) * (opRule.commissionPct / 100);
      }
    }

    const netPay = baseSalary + commissions;

    // Create payroll and deduct expense
    const payroll = await prisma.$transaction(async (tx) => {
      const txnCount = await tx.transaction.count();
      const transaction = await tx.transaction.create({
        data: {
          transactionNumber: `TXN-${String(txnCount + 1).padStart(6, '0')}`,
          category: 'Salary Expense',
          amount: netPay,
          paymentMode: 'Bank Transfer',
          sourceModule: 'HR'
        }
      });

      return await tx.payroll.create({
        data: {
          userId,
          month,
          baseSalary,
          commissions,
          netPay,
          status: 'PAID',
          transactionId: transaction.id
        }
      });
    });

    res.status(201).json(payroll);
  } catch (error) {
    res.status(500).json({ error: 'Failed to process payroll' });
  }
};
