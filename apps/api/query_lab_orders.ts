import prisma from './src/config/db';

async function main() {
  const labOrders = await prisma.labOrder.findMany({
    include: {
      patient: true,
      service: true
    }
  });
  console.log('--- LAB ORDERS ---');
  console.log(JSON.stringify(labOrders, null, 2));
}

main().catch(console.error).finally(async () => { await prisma.$disconnect(); });
