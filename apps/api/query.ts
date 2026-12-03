import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const prescriptions = await prisma.prescription.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    select: { id: true, hospitalId: true, patient: { select: { firstName: true } } }
  });
  console.log("PRESCRIPTIONS:", JSON.stringify(prescriptions, null, 2));

  const labOrders = await prisma.labOrder.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    select: { id: true, hospitalId: true, patient: { select: { firstName: true } } }
  });
  console.log("LAB ORDERS:", JSON.stringify(labOrders, null, 2));
}

main().finally(() => prisma.$disconnect());
