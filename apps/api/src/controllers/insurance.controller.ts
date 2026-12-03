import { Request, Response } from 'express';
import prisma from '../config/db';

export const addProvider = async (req: Request, res: Response) => {
  try {
    const { providerName, contactEmail, contactPhone } = req.body;
    const provider = await prisma.insuranceProvider.create({
      data: { providerName, contactEmail, contactPhone }
    });
    res.status(201).json(provider);
  } catch (error) {
    res.status(500).json({ error: 'Failed to add insurance provider' });
  }
};

export const getProviders = async (req: Request, res: Response) => {
  try {
    const providers = await prisma.insuranceProvider.findMany({ where: { isDeleted: false, isActive: true } });
    res.json(providers);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch providers' });
  }
};

export const submitClaim = async (req: Request, res: Response) => {
  try {
    const { patientId, providerId, dischargeBillId, claimAmount } = req.body;
    
    const count = await prisma.insuranceClaim.count();
    const claimNumber = `CLM-2026${String(count + 1).padStart(5, '0')}`;

    const claim = await prisma.insuranceClaim.create({
      data: {
        claimNumber,
        patientId,
        providerId,
        dischargeBillId,
        claimAmount
      }
    });

    res.status(201).json(claim);
  } catch (error) {
    res.status(500).json({ error: 'Failed to submit claim' });
  }
};

export const getClaims = async (req: Request, res: Response) => {
  try {
    const claims = await prisma.insuranceClaim.findMany({
      where: { isDeleted: false },
      include: {
        patient: { select: { firstName: true, lastName: true } },
        provider: { select: { providerName: true } }
      }
    });
    res.json(claims);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch claims' });
  }
};

export const updateClaimStatus = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { status, approvedAmount } = req.body;

    const claim = await prisma.$transaction(async (tx) => {
      const updated = await tx.insuranceClaim.update({
        where: { id },
        data: {
          status,
          approvedAmount: approvedAmount ? parseFloat(approvedAmount) : null,
          resolvedDate: status !== 'PENDING' ? new Date() : null
        }
      });

      // If approved, log the incoming payment transaction
      if (status === 'APPROVED' && approvedAmount) {
        const txnCount = await tx.transaction.count();
        await tx.transaction.create({
          data: {
            transactionNumber: `TXN-${String(txnCount + 1).padStart(6, '0')}`,
            category: 'Insurance Revenue',
            amount: parseFloat(approvedAmount),
            paymentMode: 'Bank Transfer',
            sourceModule: 'INSURANCE'
          }
        });
      }
      return updated;
    });

    res.json(claim);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update claim status' });
  }
};
