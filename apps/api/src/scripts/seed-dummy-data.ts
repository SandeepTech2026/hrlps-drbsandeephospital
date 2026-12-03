import { ServiceType } from '@prisma/client';
import prisma from '../config/db';

async function seed() {
  // Find dr_smith to get the hospitalId
  const doctor = await prisma.user.findUnique({ where: { username: 'dr_smith' } });
  console.log('Doctor:', doctor);
  
  const hospitalId = 'f7d0e462-76fa-45da-9a82-082852948db0';
  await prisma.user.updateMany({
    where: { username: { in: ['admin', 'dr_smith'] } },
    data: { hospitalId }
  });


  // Add Medicines
  const medicines = [
    {
      name: 'Paracetamol 500mg',
      medicineCode: 'MED-PARA-500',
      category: 'Tablet',
      manufacturer: 'Cipla',
      purchasePrice: 1.5,
      sellingPrice: 2.0,
      stockQuantity: 1000,
      reorderLevel: 100,
      batchNumber: 'B123',
      expiryDate: new Date('2028-01-01'),
      hospitalId,
    },
    {
      name: 'Amoxicillin 250mg',
      medicineCode: 'MED-AMOX-250',
      category: 'Capsule',
      manufacturer: 'Sun Pharma',
      purchasePrice: 4.0,
      sellingPrice: 6.0,
      stockQuantity: 500,
      reorderLevel: 50,
      batchNumber: 'B456',
      expiryDate: new Date('2027-06-01'),
      hospitalId,
    },
    {
      name: 'Cough Syrup 100ml',
      medicineCode: 'MED-SYR-100',
      category: 'Syrup',
      manufacturer: 'Dr Reddy',
      purchasePrice: 25.0,
      sellingPrice: 35.0,
      stockQuantity: 200,
      reorderLevel: 20,
      batchNumber: 'B789',
      expiryDate: new Date('2029-01-01'),
      hospitalId,
    }
  ];

  for (const m of medicines) {
    await prisma.medicine.create({ data: m });
  }

  // Add Lab Tests
  const labTests = [
    {
      name: 'Complete Blood Count (CBC)',
      type: ServiceType.LAB_TEST,
      price: 350.0,
      hospitalId,
    },
    {
      name: 'Lipid Profile',
      type: ServiceType.LAB_TEST,
      price: 600.0,
      hospitalId,
    },
    {
      name: 'Thyroid Profile',
      type: ServiceType.LAB_TEST,
      price: 500.0,
      hospitalId,
    }
  ];

  // Add Procedures
  const procedures = [
    {
      name: 'ECG',
      type: ServiceType.PROCEDURE,
      price: 250.0,
      hospitalId,
    },
    {
      name: 'X-Ray Chest PA View',
      type: ServiceType.PROCEDURE,
      price: 400.0,
      hospitalId,
    },
    {
      name: 'Wound Dressing',
      type: ServiceType.PROCEDURE,
      price: 150.0,
      hospitalId,
    }
  ];

  for (const s of [...labTests, ...procedures]) {
    await prisma.service.create({ data: s });
  }

  console.log('Dummy medicines, lab tests, and procedures added successfully.');
}

seed()
  .catch(e => {
    console.error(e);
  })
  .finally(() => prisma.$disconnect());
