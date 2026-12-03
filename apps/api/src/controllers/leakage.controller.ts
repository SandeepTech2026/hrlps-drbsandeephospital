import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';

export const getRevenueLeakageReport = async (req: Request, res: Response) => {
  try {
    // Expected vs Actual Revenue Calculation
    // For simplicity in MVP, we define expected OP revenue = Total OP Visits * 300
    // Expected Lab Revenue = Sum of all Lab Orders * Service Price
    
    const opVisits = await prisma.opVisit.count({ where: { isDeleted: false, status: 'NEW_OP_REQUIRED' } });
    const expectedOpRevenue = opVisits * 300; // standard fee
    
    const opTransactions = await prisma.transaction.aggregate({
      where: { category: 'OP Revenue', isDeleted: false },
      _sum: { amount: true }
    });
    const actualOpRevenue = num(opTransactions._sum.amount);
    
    // Lab
    const labOrders = await prisma.labOrder.findMany({
      where: { isDeleted: false },
      include: { service: true }
    });
    const expectedLabRevenue = labOrders.reduce((sum, order) => sum + num(order.service.price), 0);
    
    const labTransactions = await prisma.transaction.aggregate({
      where: { category: 'Lab Revenue', isDeleted: false },
      _sum: { amount: true }
    });
    const actualLabRevenue = num(labTransactions._sum.amount);

    res.json({
      op: {
        expected: expectedOpRevenue,
        actual: actualOpRevenue,
        variance: expectedOpRevenue - actualOpRevenue
      },
      lab: {
        expected: expectedLabRevenue,
        actual: actualLabRevenue,
        variance: expectedLabRevenue - actualLabRevenue
      },
      totalVariance: (expectedOpRevenue - actualOpRevenue) + (expectedLabRevenue - actualLabRevenue)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate leakage report' });
  }
};
