const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const q = await prisma.queueEntry.findMany({ include: { patient: true } });
  console.log(q);
}
main().catch(console.error).finally(() => prisma.$disconnect());
