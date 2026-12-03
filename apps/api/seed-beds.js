const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
require('dotenv').config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function seed() {
  const h = await prisma.hospital.findFirst();
  if (!h) {
    console.error('No hospital found');
    return;
  }

  // Clear existing dummy data if necessary to avoid unique constraint errors on re-run
  await prisma.bed.deleteMany({});
  await prisma.room.deleteMany({});

  const room1 = await prisma.room.create({
    data: {
      roomNumber: 'W-101',
      roomType: 'GENERAL WARD',
      dailyCharge: 500,
      floorNumber: 1,
      hospitalId: h.id
    }
  });

  const room2 = await prisma.room.create({
    data: {
      roomNumber: 'P-201',
      roomType: 'PRIVATE',
      dailyCharge: 2000,
      floorNumber: 2,
      hospitalId: h.id
    }
  });

  const room3 = await prisma.room.create({
    data: {
      roomNumber: 'ICU-301',
      roomType: 'ICU',
      dailyCharge: 5000,
      floorNumber: 3,
      hospitalId: h.id
    }
  });

  const bedsData = [
    { bedNumber: 'G-01', bedType: 'GENERAL', dailyCharge: 500, roomId: room1.id, hospitalId: h.id },
    { bedNumber: 'G-02', bedType: 'GENERAL', dailyCharge: 500, roomId: room1.id, hospitalId: h.id },
    { bedNumber: 'G-03', bedType: 'GENERAL', dailyCharge: 500, roomId: room1.id, hospitalId: h.id },
    { bedNumber: 'G-04', bedType: 'GENERAL', dailyCharge: 500, roomId: room1.id, hospitalId: h.id },
    { bedNumber: 'G-05', bedType: 'GENERAL', dailyCharge: 500, roomId: room1.id, hospitalId: h.id },
    { bedNumber: 'P-01', bedType: 'PRIVATE', dailyCharge: 2000, roomId: room2.id, hospitalId: h.id },
    { bedNumber: 'ICU-01', bedType: 'ICU', dailyCharge: 5000, roomId: room3.id, hospitalId: h.id },
    { bedNumber: 'ICU-02', bedType: 'ICU', dailyCharge: 5000, roomId: room3.id, hospitalId: h.id },
  ];

  for (const bed of bedsData) {
    await prisma.bed.create({ data: bed });
  }

  console.log('Dummy beds seeded successfully!');
}
seed().catch(console.error).finally(() => prisma.$disconnect());
