import prisma from './config/db';
import bcrypt from 'bcrypt';
import { Role } from '@prisma/client';

async function main() {
  // Create a default hospital first
  let hospital = await prisma.hospital.findFirst();
  if (!hospital) {
    hospital = await prisma.hospital.create({
      data: {
        // SEED_HOSPITAL_NAME lets a live server start with the real name.
        name: process.env.SEED_HOSPITAL_NAME?.trim() || 'My Hospital',
        code: 'HOSP-001',
        // Address, phone and the other printed details are entered by the
        // owner in Settings; nothing made-up is stored here.
      }
    });
    console.log('Default Hospital created:', hospital.id);
  }

  const superAdmin = await prisma.user.findUnique({
    where: { username: 'admin' }
  });

  if (!superAdmin) {
    // The first owner password comes from SEED_ADMIN_PASSWORD. The well-known
    // development default is refused on a production server.
    const isProduction = process.env.NODE_ENV === 'production';
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || (isProduction ? '' : 'admin123');
    if (adminPassword.length < 12 && isProduction) {
      throw new Error('Set SEED_ADMIN_PASSWORD (at least 12 characters) before seeding a production database.');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(adminPassword, salt);

    await prisma.user.create({
      data: {
        username: 'admin',
        passwordHash,
        role: Role.SUPER_ADMIN,
        hospitalId: hospital.id
      }
    });
    console.log(process.env.SEED_ADMIN_PASSWORD ? 'Super Admin user created: admin (password from SEED_ADMIN_PASSWORD)' : 'Super Admin user created: admin / admin123 (development default; change it)');
  } else {
    // Ensure existing superadmin is linked to a hospital
    if (!superAdmin.hospitalId) {
      await prisma.user.update({
        where: { id: superAdmin.id },
        data: { hospitalId: hospital.id }
      });
      console.log('Linked existing Super Admin to default hospital.');
    } else {
      console.log('Super Admin user already exists and linked.');
    }
  }
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
