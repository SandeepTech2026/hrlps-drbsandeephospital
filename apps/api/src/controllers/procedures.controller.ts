import { Request, Response } from 'express';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { createProcedureBill } from '../services/procedure.service';

export const billProcedure = async (req: Request, res: Response) => {
  try {
    const { patientId, procedureId } = req.body;

    const procedureBill = await createProcedureBill(prisma, { patientId, procedureId, billedBy: req.user!.userId });

    await logAudit(req.user!.userId, 'BILL_PROCEDURE', 'PROCEDURES', null, procedureBill, req.ip as string);

    res.status(201).json(procedureBill);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Invalid procedure')) {
      res.status(400).json({ error: 'Invalid procedure' });
      return;
    }
    res.status(500).json({ error: 'Failed to bill procedure' });
  }
};

export const getProcedureBills = async (req: Request, res: Response) => {
  try {
    const bills = await prisma.procedureBill.findMany({
      where: { isDeleted: false },
      include: { patient: true, procedure: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json(bills);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch procedure bills' });
  }
};
