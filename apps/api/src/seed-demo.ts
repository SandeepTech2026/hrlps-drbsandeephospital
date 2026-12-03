/**
 * Demo data seed for the Super Admin dashboard.
 * Populates every metric the overview renders so the live view is meaningful.
 *
 *   npm run seed:demo
 *
 * Safe to re-run: it wipes the demo-owned tables first (dev only).
 */
import prisma from './config/db';
import bcrypt from 'bcrypt';
import { Role, OpStatus, ServiceType, LabOrderStatus } from '@prisma/client';

const now = new Date();
const at = (dayOffset: number, hour = 10) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, 0, 0);
  return d;
};
const daysAgoThisMonth = (n: number) => {
  const d = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - n), 11);
  return d;
};
const pick = <T>(arr: T[], i: number) => arr[i % arr.length];

const STAFF_ROLES = [Role.DOCTOR, Role.RECEPTIONIST, Role.PHARMACIST, Role.LAB_TECHNICIAN];

async function reset() {
  // Order matters: children before parents.
  await prisma.$transaction([
    prisma.appointment.deleteMany({}), // references Patient/User/Department/Branch
    prisma.notificationLog.deleteMany({}), // references Patient
    prisma.surgery.deleteMany({}), // references Patient/User (this seed fully owns/regenerates Patient rows)
    prisma.refreshToken.deleteMany({ where: { user: { role: { in: STAFF_ROLES } } } }), // sessions for staff we're about to recreate
    prisma.medicineBillItem.deleteMany({}),
    prisma.medicineBill.deleteMany({}),
    prisma.prescriptionItem.deleteMany({}),
    prisma.prescription.deleteMany({}),
    prisma.labBillItem.deleteMany({}),
    prisma.labBill.deleteMany({}),
    prisma.labOrder.deleteMany({}),
    prisma.procedureBill.deleteMany({}),
    prisma.consultation.deleteMany({}),
    prisma.opVisit.deleteMany({}),
    prisma.auditLog.deleteMany({}),
  ]);
  // Reset catalogs/people we own, but keep any real admin.
  await prisma.medicine.deleteMany({});
  await prisma.service.deleteMany({});
  await prisma.patient.deleteMany({});
  await prisma.user.deleteMany({ where: { role: { in: STAFF_ROLES } } });
}

async function main() {
  console.log('Resetting demo tables…');
  await reset();

  // Every record belongs to a hospital. Use the one created by `npm run seed`,
  // or create it when the demo seed is run on an empty database.
  const hospital =
    (await prisma.hospital.findFirst({ orderBy: { createdAt: 'asc' } })) ??
    (await prisma.hospital.create({ data: { name: process.env.SEED_HOSPITAL_NAME?.trim() || 'My Hospital', code: 'HOSP-001' } }));
  const H = hospital.id;

  // ---- Users: admin + doctors ----
  const hash = await bcrypt.hash('admin123', await bcrypt.genSalt(10));
  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: { hospitalId: H, username: 'admin', passwordHash: hash, role: Role.SUPER_ADMIN },
  });

  // ---- Branch + Departments (catalog data: upserted, not wiped on reseed) ----
  const branch = await prisma.branch.upsert({
    where: { code: 'SGL' },
    update: {},
    create: { hospitalId: H,
      name: 'Dr. B. Sandeep Hospital',
      code: 'SGL',
      address: 'Venkateswara Swami Temple Road, RR Pet',
      city: 'Eluru',
      phone: '08012345678',
      isPrimary: true,
    },
  });

  const deptDefs = [
    { name: 'General Medicine', code: 'GENMED' },
    { name: 'Cardiology', code: 'CARD' },
    { name: 'Orthopedics', code: 'ORTHO' },
    { name: 'Pediatrics', code: 'PEDS' },
    { name: 'ENT', code: 'ENT' },
  ];
  const departments: any[] = [];
  for (const d of deptDefs) {
    departments.push(
      await prisma.department.upsert({
        where: { code: d.code },
        update: { name: d.name, branchId: branch.id },
        create: { hospitalId: H, name: d.name, code: d.code, branchId: branch.id },
      })
    );
  }

  const docHash = await bcrypt.hash('doctor123', await bcrypt.genSalt(10));
  const doctorDefs = [
    { username: 'dr.mehta', fullName: 'Dr. Aisha Mehta', specialization: 'General Physician', email: 'aisha.mehta@hospital.com', phone: '9800000001' },
    { username: 'dr.rao', fullName: 'Dr. Karthik Rao', specialization: 'Cardiologist', email: 'karthik.rao@hospital.com', phone: '9800000002' },
    { username: 'dr.khan', fullName: 'Dr. Sana Khan', specialization: 'Orthopedic Surgeon', email: 'sana.khan@hospital.com', phone: '9800000003' },
    { username: 'dr.iyer', fullName: 'Dr. Priya Iyer', specialization: 'Pediatrician', email: 'priya.iyer@hospital.com', phone: '9800000004' },
  ];
  const doctors: any[] = [];
  for (let i = 0; i < doctorDefs.length; i++) {
    const d = doctorDefs[i];
    doctors.push(
      await prisma.user.create({
        data: { hospitalId: H,
          username: d.username,
          passwordHash: docHash,
          role: Role.DOCTOR,
          fullName: d.fullName,
          specialization: d.specialization,
          email: d.email,
          phone: d.phone,
          branchId: branch.id,
          departmentId: pick(departments, i).id,
        },
      })
    );
  }

  // ---- Support staff: receptionists, pharmacists, lab technicians ----
  const staffHash = await bcrypt.hash('staff123', await bcrypt.genSalt(10));
  const supportStaffDefs = [
    { username: 'reception1', role: Role.RECEPTIONIST, fullName: 'Neha Verma', email: 'neha.verma@hospital.com', phone: '9800000011' },
    { username: 'reception2', role: Role.RECEPTIONIST, fullName: 'Ramesh Kumar', email: 'ramesh.kumar@hospital.com', phone: '9800000012' },
    { username: 'pharmacist1', role: Role.PHARMACIST, fullName: 'Anjali Nair', email: 'anjali.nair@hospital.com', phone: '9800000021' },
    { username: 'labtech1', role: Role.LAB_TECHNICIAN, fullName: 'Vikram Joshi', email: 'vikram.joshi@hospital.com', phone: '9800000031' },
    { username: 'labtech2', role: Role.LAB_TECHNICIAN, fullName: 'Fatima Sheikh', email: 'fatima.sheikh@hospital.com', phone: '9800000032' },
  ];
  for (const s of supportStaffDefs) {
    await prisma.user.create({
      data: { hospitalId: H,
        username: s.username,
        passwordHash: staffHash,
        role: s.role,
        fullName: s.fullName,
        email: s.email,
        phone: s.phone,
        branchId: branch.id,
      },
    });
  }

  // ---- Patients ----
  const first = ['Aarav', 'Diya', 'Vivaan', 'Ananya', 'Reyansh', 'Ishita', 'Kabir', 'Meera', 'Arjun', 'Saanvi', 'Rohan', 'Kiara'];
  const last = ['Sharma', 'Patel', 'Reddy', 'Nair', 'Gupta', 'Singh', 'Das', 'Menon'];
  const patients: any[] = [];
  for (let i = 0; i < 12; i++) {
    patients.push(
      await prisma.patient.create({
        data: { hospitalId: H,
          patientCode: `PAT-${String(i + 1).padStart(6, '0')}`,
          firstName: pick(first, i),
          lastName: pick(last, i),
          gender: i % 2 === 0 ? 'Male' : 'Female',
          dateOfBirth: new Date(1985 + (i % 30), i % 12, (i % 27) + 1),
          mobile: `98${String(10000000 + i * 137).slice(0, 8)}`,
          address: `${i + 1} MG Road, Bengaluru`,
          branchId: branch.id,
        },
      })
    );
  }

  // ---- Services ----
  const consultSvc = await prisma.service.create({
    data: { hospitalId: H, name: 'General OP Consultation', type: ServiceType.OP_CONSULTATION, price: 600 },
  });
  const cbc = await prisma.service.create({ data: { hospitalId: H, name: 'Complete Blood Count', type: ServiceType.LAB_TEST, price: 400 } });
  const lipid = await prisma.service.create({ data: { hospitalId: H, name: 'Lipid Profile', type: ServiceType.LAB_TEST, price: 800 } });
  const dressing = await prisma.service.create({ data: { hospitalId: H, name: 'Wound Dressing', type: ServiceType.PROCEDURE, price: 1500 } });

  // ---- Medicines (incl. low-stock & expired) ----
  const meds = [
    { name: 'Paracetamol 500mg', stock: 240, reorder: 50, exp: at(120) },
    { name: 'Amoxicillin 250mg', stock: 8, reorder: 30, exp: at(90) }, // low
    { name: 'Azithromycin 500mg', stock: 15, reorder: 20, exp: at(60) }, // low
    { name: 'Cetirizine 10mg', stock: 300, reorder: 40, exp: at(200) },
    { name: 'Ibuprofen 400mg', stock: 5, reorder: 25, exp: at(45) }, // low
    { name: 'Metformin 500mg', stock: 120, reorder: 30, exp: at(-10) }, // expired, in stock
    { name: 'Omeprazole 20mg', stock: 60, reorder: 20, exp: at(-3) }, // expired, in stock
    { name: 'Amlodipine 5mg', stock: 90, reorder: 25, exp: at(150) },
    { name: 'Salbutamol Inhaler', stock: 18, reorder: 15, exp: at(75) },
    { name: 'Vitamin D3 60k', stock: 200, reorder: 30, exp: at(300) },
  ];
  const medicines: any[] = [];
  for (let i = 0; i < meds.length; i++) {
    const m = meds[i];
    medicines.push(
      await prisma.medicine.create({
        data: { hospitalId: H,
          medicineCode: `MED-${String(i + 1).padStart(3, '0')}`,
          name: m.name,
          category: 'General',
          purchasePrice: 5 + i,
          sellingPrice: 12 + i * 2,
          stockQuantity: m.stock,
          reorderLevel: m.reorder,
          batchNumber: `B${2026}${String(i + 1).padStart(3, '0')}`,
          expiryDate: m.exp,
        },
      })
    );
  }

  // ---- Lab test catalog: each test is linked to the service it is billed as ----
  const labTestDefs = [
    { code: 'LAB-CBC', name: 'Complete Blood Count', category: 'Hematology', sampleType: 'Blood', price: 400, turnaroundHours: 6 },
    { code: 'LAB-LFT', name: 'Liver Function Test', category: 'Biochemistry', sampleType: 'Blood', price: 700, turnaroundHours: 12 },
    { code: 'LAB-KFT', name: 'Kidney Function Test', category: 'Biochemistry', sampleType: 'Blood', price: 650, turnaroundHours: 12 },
    { code: 'LAB-LIPID', name: 'Lipid Profile', category: 'Biochemistry', sampleType: 'Blood', price: 800, turnaroundHours: 12 },
    { code: 'LAB-TSH', name: 'Thyroid Profile (TSH)', category: 'Endocrinology', sampleType: 'Blood', price: 500, turnaroundHours: 24 },
    { code: 'LAB-URINE', name: 'Urine Routine', category: 'Microbiology', sampleType: 'Urine', price: 250, turnaroundHours: 4 },
    { code: 'LAB-HBA1C', name: 'HbA1c', category: 'Biochemistry', sampleType: 'Blood', price: 550, turnaroundHours: 12 },
    { code: 'LAB-CULTURE', name: 'Blood Culture', category: 'Microbiology', sampleType: 'Blood', price: 900, turnaroundHours: 48 },
  ];
  for (const t of labTestDefs) {
    const test = await prisma.labTest.upsert({
      where: { code: t.code },
      update: { name: t.name, category: t.category, sampleType: t.sampleType, price: t.price, turnaroundHours: t.turnaroundHours },
      create: { hospitalId: H, ...t },
    });
    if (!test.serviceId) {
      const service =
        (await prisma.service.findFirst({ where: { hospitalId: H, type: ServiceType.LAB_TEST, name: t.name, labTest: null } })) ??
        (await prisma.service.create({ data: { hospitalId: H, name: t.name, type: ServiceType.LAB_TEST, price: t.price } }));
      await prisma.labTest.update({ where: { id: test.id }, data: { serviceId: service.id } });
    }
  }

  // ---- OP visits: today + yesterday + earlier this month ----
  let opSeq = 1;
  const makeOp = async (patientIndex: number, when: Date, status: OpStatus) => {
    const amount = status === OpStatus.NEW_OP_REQUIRED ? 600 : 0;
    return prisma.opVisit.create({
      data: { hospitalId: H,
        patientId: patients[patientIndex % patients.length].id,
        opNumber: `OP-2026${String(opSeq).padStart(5, '0')}`,
        receiptNumber: `RCPT-2026${String(opSeq++).padStart(5, '0')}`,
        tokenNumber: `T-${String(opSeq).padStart(3, '0')}`,
        visitDate: when,
        amountPaid: amount,
        consultationValidUntil: new Date(when.getTime() + 7 * 864e5),
        status,
      },
    });
  };

  // Today: 6 new + 4 follow-ups (unique-ish patients)
  for (let i = 0; i < 6; i++) await makeOp(i, at(0, 9 + i), OpStatus.NEW_OP_REQUIRED);
  for (let i = 0; i < 4; i++) await makeOp(i + 6, at(0, 11 + i), OpStatus.FREE_FOLLOW_UP);
  // Yesterday: 8 new
  for (let i = 0; i < 8; i++) await makeOp(i, at(-1, 9 + i), OpStatus.NEW_OP_REQUIRED);
  // Earlier this month: spread 18 new
  for (let i = 0; i < 18; i++) await makeOp(i, daysAgoThisMonth(2 + (i % 20)), OpStatus.NEW_OP_REQUIRED);

  // ---- Consultations this month (drives doctor performance) ----
  const perDoctor = [12, 9, 6, 3]; // mehta, rao, khan, iyer
  const consultations: any[] = [];
  for (let d = 0; d < doctors.length; d++) {
    for (let k = 0; k < perDoctor[d]; k++) {
      consultations.push(
        await prisma.consultation.create({
          data: { hospitalId: H,
            patientId: patients[(d + k) % patients.length].id,
            doctorId: doctors[d].id,
            diagnosis: pick(['Viral fever', 'Hypertension', 'Type 2 Diabetes', 'Migraine', 'Allergic rhinitis'], k),
            notes: 'Follow up in 1 week.',
            createdAt: k === 0 ? at(0, 10 + d) : daysAgoThisMonth(1 + k),
          },
        })
      );
    }
  }

  // ---- Prescriptions + pharmacy bills (today) + some unbilled (pending) ----
  const billedPrescriptions = 5;
  const unbilledPrescriptions = 3;
  let billSeq = 1;
  for (let i = 0; i < billedPrescriptions + unbilledPrescriptions; i++) {
    const c = consultations[i % consultations.length];
    const rx = await prisma.prescription.create({
      data: { hospitalId: H,
        consultationId: c.id,
        patientId: c.patientId,
        createdAt: at(0, 12),
        items: {
          create: [
            { medicineName: pick(meds, i).name, dosage: '1 tab', frequency: 'BD', duration: '5 days' },
          ],
        },
      },
    });
    if (i < billedPrescriptions) {
      const med = pick(medicines, i);
      const qty = 5 + i;
      const amount = med.sellingPrice * qty;
      await prisma.medicineBill.create({
        data: { hospitalId: H,
          patientId: c.patientId,
          prescriptionId: rx.id,
          billNumber: `PH-2026${String(billSeq++).padStart(5, '0')}`,
          amount,
          paymentMode: pick(['Cash', 'UPI', 'Card'], i),
          createdAt: at(0, 13),
          items: { create: [{ medicineId: med.id, quantity: qty, unitPrice: med.sellingPrice }] },
        },
      });
    }
  }
  // A couple of pharmacy bills yesterday (for month/year totals)
  {
    const c = consultations[0];
    const rx = await prisma.prescription.create({
      data: { hospitalId: H, consultationId: c.id, patientId: c.patientId, createdAt: at(-1, 12) },
    });
    await prisma.medicineBill.create({
      data: { hospitalId: H,
        patientId: c.patientId,
        prescriptionId: rx.id,
        billNumber: `PH-2026${String(billSeq++).padStart(5, '0')}`,
        amount: 940,
        paymentMode: 'UPI',
        createdAt: at(-1, 14),
      },
    });
  }

  // ---- Lab orders: PENDING (pending bills) + PAID (pending reports) + COMPLETED ----
  const svcForLab = [cbc, lipid];
  for (let i = 0; i < 5; i++)
    await prisma.labOrder.create({
      data: { hospitalId: H, patientId: patients[i].id, serviceId: pick(svcForLab, i).id, orderedBy: doctors[0].id, status: LabOrderStatus.PENDING },
    });
  for (let i = 0; i < 4; i++)
    await prisma.labOrder.create({
      data: { hospitalId: H, patientId: patients[i + 2].id, serviceId: pick(svcForLab, i).id, orderedBy: doctors[1].id, status: LabOrderStatus.PAID },
    });
  for (let i = 0; i < 6; i++)
    await prisma.labOrder.create({
      data: { hospitalId: H, patientId: patients[i].id, serviceId: pick(svcForLab, i).id, orderedBy: doctors[2].id, status: LabOrderStatus.COMPLETED },
    });

  // ---- Lab bills (today + yesterday) ----
  let labSeq = 1;
  for (const amt of [400, 800, 400]) {
    await prisma.labBill.create({
      data: { hospitalId: H,
        patientId: patients[labSeq % patients.length].id,
        billNumber: `LB-2026${String(labSeq++).padStart(5, '0')}`,
        amount: amt,
        paymentMode: 'Cash',
        createdAt: at(0, 15),
      },
    });
  }
  await prisma.labBill.create({
    data: { hospitalId: H,
      patientId: patients[0].id,
      billNumber: `LB-2026${String(labSeq++).padStart(5, '0')}`,
      amount: 1200,
      paymentMode: 'UPI',
      createdAt: at(-1, 15),
    },
  });

  // ---- Procedure bill today ----
  await prisma.procedureBill.create({
    data: {
      patientId: patients[3].id,
      procedureId: dressing.id,
      amount: 1500,
      billedBy: doctors[0].id,
      createdAt: at(0, 16),
    },
  });

  // ---- Appointments: mix of upcoming, completed, cancelled, no-show ----
  let aptSeq = 1;
  const makeAppointment = async (
    patientIndex: number,
    doctorIndex: number,
    when: Date,
    status: 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW',
    reason: string
  ) => {
    const doctor = doctors[doctorIndex % doctors.length];
    await prisma.appointment.create({
      data: { hospitalId: H,
        appointmentNumber: `APT-2026${String(aptSeq++).padStart(5, '0')}`,
        patientId: patients[patientIndex % patients.length].id,
        doctorId: doctor.id,
        departmentId: doctor.departmentId,
        branchId: branch.id,
        scheduledAt: when,
        status,
        reason,
      },
    });
  };

  await makeAppointment(0, 0, at(1, 10), 'SCHEDULED', 'Follow-up consultation');
  await makeAppointment(1, 1, at(1, 11), 'CONFIRMED', 'Chest pain evaluation');
  await makeAppointment(2, 2, at(2, 9), 'SCHEDULED', 'Knee pain review');
  await makeAppointment(3, 3, at(2, 15), 'SCHEDULED', 'Routine pediatric checkup');
  await makeAppointment(4, 0, at(3, 10), 'SCHEDULED', 'General consultation');
  await makeAppointment(5, 1, at(4, 14), 'CONFIRMED', 'Cardiology review');
  await makeAppointment(6, 3, at(-2, 10), 'COMPLETED', 'Post-surgery follow-up');
  await makeAppointment(7, 2, at(-3, 11), 'COMPLETED', 'Fracture review');
  await makeAppointment(8, 0, at(-1, 16), 'COMPLETED', 'Fever follow-up');
  await makeAppointment(9, 3, at(-1, 9), 'CANCELLED', 'Vaccination');
  await makeAppointment(10, 1, at(-2, 15), 'NO_SHOW', 'Routine checkup');

  // ---- Audit logs (recent activity feed + Audit Log viewer) ----
  const admin = await prisma.user.findUnique({ where: { username: 'admin' } });
  const acts: Array<{ u: string; action: string; module: string; mins: number; oldValue?: object; newValue?: object }> = [
    { u: admin!.id, action: 'LOGIN', module: 'AUTHENTICATION', mins: 4 },
    { u: doctors[0].id, action: 'LOGIN', module: 'AUTHENTICATION', mins: 25 },
    { u: doctors[0].id, action: 'CREATE_CONSULTATION', module: 'CONSULTATION', mins: 18 },
    { u: doctors[1].id, action: 'CREATE_LAB_ORDER', module: 'LABORATORY', mins: 42 },
    { u: admin!.id, action: 'CREATE_MEDICINE_BILL', module: 'PHARMACY', mins: 65 },
    { u: doctors[2].id, action: 'CREATE_OP', module: 'OP_REGISTRATION', mins: 95 },
    {
      u: admin!.id,
      action: 'STOCK_ADJUSTMENT',
      module: 'INVENTORY',
      mins: 140,
      oldValue: { stockQuantity: 20 },
      newValue: { stockQuantity: 15, reason: 'Damaged in transit' },
    },
    { u: doctors[0].id, action: 'UPDATE_PATIENT', module: 'PATIENT_MANAGEMENT', mins: 200 },
    { u: admin!.id, action: 'CREATE_USER', module: 'USER_MANAGEMENT', mins: 320 },
    {
      u: admin!.id,
      action: 'UPDATE_SERVICE',
      module: 'SERVICES_CATALOG',
      mins: 400,
      oldValue: { name: 'General OP Consultation', price: 500 },
      newValue: { name: 'General OP Consultation', price: 600 },
    },
    { u: admin!.id, action: 'CREATE_DEPARTMENT', module: 'DEPARTMENT', mins: 500, newValue: { name: 'Cardiology', code: 'CARD' } },
    { u: admin!.id, action: 'CREATE_STAFF', module: 'STAFF', mins: 620, newValue: { username: 'reception1', role: 'RECEPTIONIST' } },
    {
      u: admin!.id,
      action: 'UPDATE_ROLE_PERMISSIONS',
      module: 'RBAC',
      mins: 700,
      oldValue: { role: 'RECEPTIONIST', permissions: ['patient:read'] },
      newValue: { role: 'RECEPTIONIST', permissions: ['patient:read', 'patient:create'] },
    },
    { u: admin!.id, action: 'CREATE_APPOINTMENT', module: 'APPOINTMENTS', mins: 780 },
    { u: doctors[3].id, action: 'SCHEDULE_SURGERY', module: 'OT', mins: 850 },
    { u: admin!.id, action: 'CREATE_BRANCH', module: 'BRANCH', mins: 960, newValue: { name: 'Dr. B. Sandeep Hospital', code: 'SGL' } },
    { u: admin!.id, action: 'CREATE_NOTIFICATION_TEMPLATE', module: 'NOTIFICATIONS', mins: 1020 },
    { u: doctors[1].id, action: 'LOGIN', module: 'AUTHENTICATION', mins: 1200 },
    { u: admin!.id, action: 'DEACTIVATE_STAFF', module: 'STAFF', mins: 1440, oldValue: { isDeleted: false }, newValue: { isDeleted: true } },
    { u: admin!.id, action: 'REGISTER_PATIENT', module: 'PATIENT_MANAGEMENT', mins: 1600 },
  ];
  for (const a of acts) {
    await prisma.auditLog.create({
      data: {
        userId: a.u,
        action: a.action,
        module: a.module,
        oldValue: a.oldValue ? JSON.stringify(a.oldValue) : null,
        newValue: a.newValue ? JSON.stringify(a.newValue) : null,
        timestamp: new Date(now.getTime() - a.mins * 60000),
        ipAddress: '127.0.0.1',
      },
    });
  }

  // ---- Notification logs (sent-message history) ----
  const notifDefs = [
    { p: 0, channel: 'SMS', message: 'Hi Aarav, your appointment is confirmed for tomorrow at 10:00 AM.', status: 'SENT', mins: 30 },
    { p: 1, channel: 'WHATSAPP', message: 'Hi Diya, your lab report is ready for pickup.', status: 'SENT', mins: 90 },
    { p: 2, channel: 'EMAIL', message: 'Your invoice for the recent visit has been generated.', status: 'SENT', mins: 150 },
    { p: 3, channel: 'SMS', message: 'Reminder: your appointment is in 1 hour.', status: 'FAILED', mins: 200 },
    { p: 4, channel: 'WHATSAPP', message: 'Thank you for visiting City General Hospital.', status: 'SENT', mins: 300 },
  ];
  for (const n of notifDefs) {
    await prisma.notificationLog.create({
      data: {
        patientId: patients[n.p % patients.length].id,
        channel: n.channel,
        message: n.message,
        status: n.status,
        sentAt: new Date(now.getTime() - n.mins * 60000),
      },
    });
  }

  console.log('✅ Demo data seeded.');
  console.log('   Login: admin / admin123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
