import { Prisma, PrismaClient } from '@prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Shared by the existing manual `POST /procedures/bill` route and the
 * doctor-web consultation-complete cascade — a doctor is already an
 * authorized biller for procedures (see procedures.routes.ts), so
 * completing a consultation with procedures selected just calls this
 * automatically instead of requiring a separate manual billing step.
 */
export async function createProcedureBill(
  db: Db,
  params: { patientId: string; procedureId: string; billedBy: string; consultationId?: string | null }
) {
  const procedure = await db.service.findUnique({ where: { id: params.procedureId, isDeleted: false } });
  if (!procedure || procedure.type !== 'PROCEDURE') {
    throw new Error(`Invalid procedure: ${params.procedureId}`);
  }

  const procedureBill = await db.procedureBill.create({
    data: {
      patientId: params.patientId,
      procedureId: params.procedureId,
      amount: procedure.price,
      billedBy: params.billedBy,
      consultationId: params.consultationId ?? null,
    },
  });

  const count = await db.transaction.count();
  await db.transaction.create({
    data: {
      transactionNumber: `TXN-${String(count + 1).padStart(6, '0')}`,
      category: 'Procedure Revenue',
      amount: procedure.price,
      paymentMode: 'Cash', // Defaulting to Cash, consistent with the existing manual billing route.
      sourceModule: 'PROCEDURES',
    },
  });

  return procedureBill;
}
