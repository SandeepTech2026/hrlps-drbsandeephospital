import prisma from './config/db';

async function check() {
  const p = await prisma.prescription.findMany({ include: { items: true } });
  console.log('Total Prescriptions:', p.length);
  console.log(JSON.stringify(p, null, 2));
}

check().catch(console.error).finally(() => prisma.$disconnect());
