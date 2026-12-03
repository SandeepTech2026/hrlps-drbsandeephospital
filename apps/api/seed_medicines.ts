import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const hospital = await prisma.hospital.findFirst();
  if (hospital) {
    console.log(`Updating medicines to hospital ${hospital.id}...`);
    const count = await prisma.$executeRaw`UPDATE "Medicine" SET "hospitalId" = ${hospital.id} WHERE "hospitalId" IS NULL`;
    console.log(`Updated ${count} medicines.`);
    const srvCount = await prisma.$executeRaw`UPDATE "Service" SET "hospitalId" = ${hospital.id} WHERE "hospitalId" IS NULL`;
    console.log(`Updated ${srvCount} services.`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
