/**
 * Release 1.0 integration tests: security fixes and billing integrity.
 * -----------------------------------------------------------------------------
 * These run against a RUNNING API and its database, and they create users,
 * patients, medicines and bills. They must only ever be pointed at a
 * throwaway test database.
 *
 *   TEST_API_URL       base address of the API under test, e.g. http://localhost:5055
 *   TEST_DATABASE_URL  the same database that API is using
 *   TEST_JWT_SECRET    the JWT_SECRET that API was started with
 *
 * Run:  npm run test:integration
 *
 * The API under test needs a seeded owner (npm run seed) and permissions
 * (npm run seed:rbac). The login rate limiter is exercised last because it
 * locks an account for 15 minutes; restart the API to clear it.
 *
 * Some of these tests cover modules that are switched off by default
 * (admissions and beds, insurance, procedures). Start the API under test with
 * ENABLED_MODULES=all.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
const jwt = require('jsonwebtoken');

const API = process.env.TEST_API_URL;
const DB = process.env.TEST_DATABASE_URL;
const SECRET = process.env.TEST_JWT_SECRET;

if (!API || !DB || !SECRET) {
  throw new Error('Set TEST_API_URL, TEST_DATABASE_URL and TEST_JWT_SECRET before running these tests.');
}
// Safety net: refuse to touch anything that does not look like a test database.
if (!/test/i.test(new URL(DB).pathname)) {
  throw new Error(`Refusing to run: database "${new URL(DB).pathname}" does not have "test" in its name.`);
}

// Fail early, with the reason, when the optional modules are switched off.
{
  const probe = await fetch(`${API}/api/admissions`);
  if (probe.status === 404) {
    const body = await probe.json().catch(() => ({}));
    if (body.code === 'MODULE_DISABLED') {
      throw new Error('Start the API under test with ENABLED_MODULES=all: these tests cover modules that are off by default.');
    }
  }
}

const db = new Client({ connectionString: DB });
const run = Date.now().toString(36);
const tokens = {};
let hospitalId;

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') ?? '';
  const data = type.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
}

async function login(username, password) {
  const res = await api('POST', '/auth/login', { body: { username, password } });
  assert.equal(res.status, 200, `login failed for ${username}: ${JSON.stringify(res.data)}`);
  return res.data.accessToken;
}

async function newPatient(label) {
  const res = await api('POST', '/patients', {
    token: tokens.reception,
    body: {
      firstName: 'Test',
      lastName: `${label}${run}`,
      gender: 'Male',
      dateOfBirth: '1990-01-15',
      mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
      address: 'Test address',
      emergencyContact: '9000000000',
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data;
}

async function newMedicine(name, { stock, price = 10, expiry = '2031-12-31' }) {
  const res = await api('POST', '/inventory/medicines', {
    token: tokens.admin,
    body: { name: `${name}-${run}`, purchasePrice: price / 2, sellingPrice: price, stockQuantity: stock, batchNumber: `B-${run}`, expiryDate: expiry },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data;
}

const stockOf = async (id) => (await db.query('SELECT "stockQuantity" FROM "Medicine" WHERE id = $1', [id])).rows[0].stockQuantity;

/** A prescription row with its consultation, created directly so tests do not depend on the consultation screens. */
async function newPrescription(patientId) {
  const doctor = (await db.query(`SELECT id FROM "User" WHERE username = $1`, [`doc_${run}`])).rows[0];
  const c = await db.query(
    `INSERT INTO "Consultation" (id, "patientId", "doctorId", diagnosis, status, "hospitalId")
     VALUES (gen_random_uuid(), $1, $2, 'Test', 'COMPLETED', $3) RETURNING id`,
    [patientId, doctor.id, hospitalId]
  );
  const p = await db.query(
    `INSERT INTO "Prescription" (id, "consultationId", "patientId", "hospitalId") VALUES (gen_random_uuid(), $1, $2, $3) RETURNING id`,
    [c.rows[0].id, patientId, hospitalId]
  );
  return p.rows[0].id;
}

let labServiceId;
async function newLabOrder(patientId) {
  const doctor = (await db.query(`SELECT id FROM "User" WHERE username = $1`, [`doc_${run}`])).rows[0];
  const o = await db.query(
    `INSERT INTO "LabOrder" (id, "patientId", "serviceId", "orderedBy", "hospitalId") VALUES (gen_random_uuid(), $1, $2, $3, $4) RETURNING id`,
    [patientId, labServiceId, doctor.id, hospitalId]
  );
  return o.rows[0].id;
}

before(async () => {
  await db.connect();
  tokens.admin = await login('admin', process.env.TEST_ADMIN_PASSWORD || 'admin123');
  hospitalId = (await db.query(`SELECT "hospitalId" FROM "User" WHERE username = 'admin'`)).rows[0].hospitalId;

  const staff = [
    ['reception', 'RECEPTIONIST', `rec_${run}`],
    ['pharmacist', 'PHARMACIST', `pha_${run}`],
    ['lab', 'LAB_TECHNICIAN', `lab_${run}`],
    ['doctor', 'DOCTOR', `doc_${run}`],
  ];
  for (const [key, role, username] of staff) {
    const res = await api('POST', '/staff', { token: tokens.admin, body: { username, password: 'Passw0rd!23', role, fullName: `Test ${role}` } });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    tokens[key] = await login(username, 'Passw0rd!23');
  }

  // Lab tests are created on the Lab Tests list, which makes the service they are billed as.
  const labTest = await api('POST', '/labtests', { token: tokens.admin, body: { code: `CBC-${run}`, name: `CBC-${run}`, price: 250 } });
  assert.equal(labTest.status, 201, JSON.stringify(labTest.data));
  labServiceId = labTest.data.serviceId;
});

after(async () => {
  await db.end();
});

// ---------------------------------------------------------------- security

test('patient portal is switched off by default', async () => {
  const res = await api('POST', '/portal/request-otp', { body: { mobile: '9000000000' } });
  assert.equal(res.status, 503);
  const verify = await api('POST', '/portal/verify-otp', { body: { mobile: '9000000000', otp: '1234' } });
  assert.equal(verify.status, 503);
});

test('a patient token is rejected on staff routes', async () => {
  const oldStyle = jwt.sign({ userId: 'some-patient-id', role: 'PATIENT' }, SECRET, { expiresIn: '2h' });
  const newStyle = jwt.sign({ patientId: 'some-patient-id', role: 'PATIENT' }, SECRET, { expiresIn: '2h', audience: 'patient-portal' });
  for (const token of [oldStyle, newStyle]) {
    for (const path of ['/admissions', '/facilities/rooms', '/facilities/beds', '/procedures/bills', '/insurance/claims', '/auth/me']) {
      const res = await api('GET', path, { token });
      assert.equal(res.status, 401, `${path} accepted a patient token`);
    }
  }
});

test('a token signed with the old fallback secrets is rejected', async () => {
  for (const secret of ['fallback-secret', 'fallback_secret']) {
    const forged = jwt.sign({ userId: 'x', role: 'SUPER_ADMIN', hospitalId, permissions: ['*'] }, secret, { expiresIn: '15m' });
    const res = await api('GET', '/audit-logs', { token: forged });
    assert.equal(res.status, 401);
  }
});

test('previously open read routes now need the right role', async () => {
  for (const path of ['/admissions', '/facilities/rooms', '/facilities/beds', '/procedures/bills', '/insurance/claims', '/insurance/providers']) {
    const res = await api('GET', path, { token: tokens.lab });
    assert.equal(res.status, 403, `${path} is open to a lab technician`);
  }
  const ok = await api('GET', '/admissions', { token: tokens.reception });
  assert.equal(ok.status, 200);
});

test('receptionist cannot read the audit log; the owner can', async () => {
  assert.equal((await api('GET', '/audit-logs', { token: tokens.reception })).status, 403);
  assert.equal((await api('GET', '/audit-logs', { token: tokens.admin })).status, 200);
});

test('audit rows are stamped with the hospital', async () => {
  const rows = await db.query(`SELECT "hospitalId" FROM "AuditLog" WHERE action = 'LOGIN' ORDER BY timestamp DESC LIMIT 1`);
  assert.equal(rows.rows[0].hospitalId, hospitalId);
});

test('password reset never returns the token', async () => {
  const res = await api('POST', '/auth/request-password-reset', { body: { username: `rec_${run}` } });
  assert.equal(res.status, 200);
  assert.equal(res.data.debug_token, undefined);
});

test('pharmacist cannot change prices or stock, or add a medicine', async () => {
  const med = await newMedicine('PriceLock', { stock: 20, price: 50 });

  const price = await api('PUT', `/inventory/medicines/${med.id}/price`, { token: tokens.pharmacist, body: { sellingPrice: 1 } });
  assert.equal(price.status, 403);

  const viaEdit = await api('PUT', `/inventory/medicines/${med.id}`, { token: tokens.pharmacist, body: { sellingPrice: 1 } });
  assert.equal(viaEdit.status, 403);

  const stock = await api('PUT', `/inventory/medicines/${med.id}`, { token: tokens.pharmacist, body: { stockQuantity: 500 } });
  assert.equal(stock.status, 403);

  const create = await api('POST', '/inventory/medicines', {
    token: tokens.pharmacist,
    body: { name: `Sneaky-${run}`, purchasePrice: 1, sellingPrice: 1, stockQuantity: 0, batchNumber: 'X', expiryDate: '2031-01-01' },
  });
  assert.equal(create.status, 403);

  // An ordinary edit that sends the unchanged price and stock back still works.
  const rename = await api('PUT', `/inventory/medicines/${med.id}`, {
    token: tokens.pharmacist,
    body: { name: `PriceLock-renamed-${run}`, sellingPrice: 50, purchasePrice: 25, stockQuantity: 20, category: 'Tablet' },
  });
  assert.equal(rename.status, 200, JSON.stringify(rename.data));

  const after = (await db.query('SELECT "sellingPrice", "stockQuantity" FROM "Medicine" WHERE id = $1', [med.id])).rows[0];
  // The database driver returns an exact decimal as text ('50.00').
  assert.equal(Number(after.sellingPrice), 50);
  assert.equal(after.stockQuantity, 20);

  // The owner can still change the price.
  const owner = await api('PUT', `/inventory/medicines/${med.id}/price`, { token: tokens.admin, body: { sellingPrice: 55 } });
  assert.equal(owner.status, 200);
});

// ------------------------------------------------------------- OP billing

test('first visit is charged, a visit inside 15 days is free, and both are decided by the server', async () => {
  const patient = await newPatient('Op');
  const first = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, status: 'FREE_FOLLOW_UP', amountPaid: 0, paymentMode: 'CASH' } });
  assert.equal(first.status, 201, JSON.stringify(first.data));
  assert.equal(first.data.status, 'NEW_OP_REQUIRED');
  assert.equal(first.data.amountPaid, 300);

  const second = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH' } });
  assert.equal(second.data.status, 'FREE_FOLLOW_UP');
  assert.equal(second.data.amountPaid, 0);

  const verify = await api('GET', `/op-visits/verify/${second.data.receiptNumber}`);
  assert.equal(verify.data.paymentStatus, 'FREE_FOLLOW_UP');
  assert.ok(!verify.data.patientName.includes(patient.lastName), 'public verify page exposes the full name');
});

test('an expired follow-up window is charged again', async () => {
  const patient = await newPatient('Expired');
  const first = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH' } });
  await db.query(`UPDATE "OpVisit" SET "consultationValidUntil" = now() - interval '1 day' WHERE id = $1`, [first.data.id]);
  const second = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH' } });
  assert.equal(second.data.status, 'NEW_OP_REQUIRED');
  assert.equal(second.data.amountPaid, 300);
});

test('a cancelled visit does not make the next visit free', async () => {
  const patient = await newPatient('Cancelled');
  const first = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH' } });
  await db.query(`UPDATE "OpVisit" SET "isDeleted" = true WHERE id = $1`, [first.data.id]);
  const second = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH' } });
  assert.equal(second.data.status, 'NEW_OP_REQUIRED');
});

test('registrations at the same moment all succeed with different numbers', async () => {
  const patients = await Promise.all(Array.from({ length: 20 }, (_, i) => newPatientSerial(i)));
  const results = await Promise.all(patients.map((p) => api('POST', '/op-visits', { token: tokens.reception, body: { patientId: p.id, paymentMode: 'CASH' } })));
  for (const r of results) assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(new Set(results.map((r) => r.data.opNumber)).size, results.length);
  assert.equal(new Set(results.map((r) => r.data.receiptNumber)).size, results.length);
});

// Patient codes are still count-based, so patients are registered one at a time here.
const serialQueue = { last: Promise.resolve() };
function newPatientSerial(i) {
  const next = serialQueue.last.then(() => newPatient(`Par${i}`));
  serialQueue.last = next.catch(() => {});
  return next;
}

test('the same patient registered twice at once pays exactly once', async () => {
  const patient = await newPatient('Double');
  const results = await Promise.all(
    Array.from({ length: 4 }, () => api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH' } }))
  );
  for (const r of results) assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(results.filter((r) => r.data.status === 'NEW_OP_REQUIRED').length, 1);
});

// ------------------------------------------------- payment mode and cashier

test('a fee cannot be taken without a payment mode, and nothing is created', async () => {
  const patient = await newPatient('NoMode');
  const preview = await api('GET', `/op-visits/preview?patientId=${patient.id}`, { token: tokens.reception });
  assert.equal(preview.status, 200, JSON.stringify(preview.data));
  assert.equal(preview.data.visitType, 'NEW_OP_REQUIRED');
  assert.equal(preview.data.amountDue, 300);

  for (const body of [{ patientId: patient.id }, { patientId: patient.id, paymentMode: 'IOU' }]) {
    const res = await api('POST', '/op-visits', { token: tokens.reception, body });
    assert.equal(res.status, 400);
    assert.equal(res.data.code, 'PAYMENT_MODE_REQUIRED');
  }
  const visits = (await db.query('SELECT count(*)::int AS n FROM "OpVisit" WHERE "patientId" = $1', [patient.id])).rows[0].n;
  assert.equal(visits, 0);
});

test('a paid visit records mode, reference and cashier; a free follow-up records none', async () => {
  const patient = await newPatient('Mode');
  const paid = await api('POST', '/op-visits', {
    token: tokens.reception,
    body: { patientId: patient.id, paymentMode: 'upi', paymentReference: '  UPI-REF-123  ' },
  });
  assert.equal(paid.status, 201, JSON.stringify(paid.data));
  assert.equal(paid.data.paymentMode, 'UPI');
  assert.equal(paid.data.paymentReference, 'UPI-REF-123');
  const receptionist = (await db.query('SELECT id FROM "User" WHERE username = $1', [`rec_${run}`])).rows[0].id;
  assert.equal(paid.data.collectedById, receptionist);

  const preview = await api('GET', `/op-visits/preview?patientId=${patient.id}`, { token: tokens.reception });
  assert.equal(preview.data.visitType, 'FREE_FOLLOW_UP');
  assert.equal(preview.data.amountDue, 0);

  const free = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'CASH', paymentReference: 'x' } });
  assert.equal(free.status, 201);
  assert.equal(free.data.amountPaid, 0);
  assert.equal(free.data.paymentMode, null);
  assert.equal(free.data.paymentReference, null);
  assert.equal(free.data.collectedById, null);

  const cash = await newPatient('CashRef');
  const withRef = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: cash.id, paymentMode: 'CASH', paymentReference: 'ignored' } });
  assert.equal(withRef.data.paymentReference, null, 'cash payments must not carry a reference');

  const long = await newPatient('LongRef');
  const tooLong = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: long.id, paymentMode: 'UPI', paymentReference: 'x'.repeat(65) } });
  assert.equal(tooLong.status, 400);

  const receipt = await api('GET', `/op-visits/${paid.data.id}/receipt.pdf`, { token: tokens.reception });
  assert.equal(receipt.status, 200);
  assert.equal(Buffer.from(receipt.data).subarray(0, 4).toString(), '%PDF');
});

test('fee preview is limited to front-desk roles', async () => {
  const patient = await newPatient('PreviewRole');
  assert.equal((await api('GET', `/op-visits/preview?patientId=${patient.id}`, { token: tokens.pharmacist })).status, 403);
  assert.equal((await api('GET', '/op-visits/preview', { token: tokens.reception })).status, 400);
});

test('the daily collection report is owner-only and adds up', async () => {
  assert.equal((await api('GET', '/reports/daily-collection', { token: tokens.reception })).status, 403);
  assert.equal((await api('GET', '/reports/daily-collection', { token: tokens.pharmacist })).status, 403);
  assert.equal((await api('GET', '/reports/daily-collection?date=2026-02-30', { token: tokens.admin })).status, 400);
  assert.equal((await api('GET', '/reports/daily-collection?date=yesterday', { token: tokens.admin })).status, 400);

  const before = (await api('GET', '/reports/daily-collection', { token: tokens.admin })).data;

  // One collection of each kind, by three different staff members.
  const patient = await newPatient('Report');
  const op = await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id, paymentMode: 'UPI', paymentReference: 'R1' } });
  assert.equal(op.status, 201);
  await api('POST', '/op-visits', { token: tokens.reception, body: { patientId: patient.id } }); // free follow-up

  const med = await newMedicine('Report', { stock: 10, price: 12.5 });
  const rx = await newPrescription(patient.id);
  const sale = await api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body: { prescriptionId: rx, paymentMode: 'CASH', items: [{ medicineId: med.id, quantity: 2 }] } });
  assert.equal(sale.status, 201, JSON.stringify(sale.data));
  assert.equal(sale.data.collectedById, (await db.query('SELECT id FROM "User" WHERE username = $1', [`pha_${run}`])).rows[0].id);

  const order = await newLabOrder(patient.id);
  const lab = await api('POST', '/lab/bill', { token: tokens.lab, body: { labOrderIds: [order], paymentMode: 'DEBIT_CARD', paymentReference: '4321' } });
  assert.equal(lab.status, 201, JSON.stringify(lab.data));
  assert.equal(lab.data.paymentReference, '4321');

  const after = (await api('GET', '/reports/daily-collection', { token: tokens.admin })).data;
  const delta = (pick) => Math.round((pick(after) - pick(before)) * 100) / 100;
  const source = (report, key) => report.bySource.find((s) => s.source === key);
  const userId = async (prefix) => (await db.query('SELECT id FROM "User" WHERE username = $1', [`${prefix}_${run}`])).rows[0].id;
  const ids = { reception: await userId('rec'), pharmacist: await userId('pha'), lab: await userId('lab') };
  const staff = (report, id) => report.byStaff.find((s) => s.userId === id) ?? { amount: 0, count: 0, byMode: {} };

  assert.equal(delta((r) => r.totals.amount), 575);
  assert.equal(delta((r) => r.totals.count), 3);
  assert.equal(delta((r) => r.totals.byMode.UPI), 300);
  assert.equal(delta((r) => r.totals.byMode.CASH), 25);
  assert.equal(delta((r) => r.totals.byMode.DEBIT_CARD), 250);
  assert.equal(delta((r) => source(r, 'OP').amount), 300);
  assert.equal(delta((r) => source(r, 'PHARMACY').amount), 25);
  assert.equal(delta((r) => source(r, 'LAB').amount), 250);
  assert.equal(delta((r) => staff(r, ids.reception).amount), 300);
  assert.equal(delta((r) => staff(r, ids.pharmacist).amount), 25);
  assert.equal(delta((r) => staff(r, ids.lab).amount), 250);
  assert.equal(staff(after, ids.lab).name, 'Test LAB_TECHNICIAN');
  assert.equal(staff(after, ids.lab).role, 'LAB_TECHNICIAN');
  assert.equal(delta((r) => r.opVisits.paid), 1);
  assert.equal(delta((r) => r.opVisits.freeFollowUps), 1);

  // The three breakdowns are the same money cut three ways.
  const sum = (values) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
  assert.equal(sum(after.bySource.map((s) => s.amount)), after.totals.amount);
  assert.equal(sum(after.byStaff.map((s) => s.amount)), after.totals.amount);
  assert.equal(sum(Object.values(after.totals.byMode)), after.totals.amount);

  // And they match the bills themselves, read independently of the report.
  const direct = (
    await db.query(
      `SELECT (SELECT coalesce(sum("amountPaid"), 0) FROM "OpVisit" WHERE "hospitalId" = $1 AND NOT "isDeleted" AND "visitDate" >= $2 AND "visitDate" < $3)
            + (SELECT coalesce(sum(amount), 0) FROM "MedicineBill" WHERE "hospitalId" = $1 AND NOT "isDeleted" AND "createdAt" >= $2 AND "createdAt" < $3)
            + (SELECT coalesce(sum(amount), 0) FROM "LabBill" WHERE "hospitalId" = $1 AND NOT "isDeleted" AND "createdAt" >= $2 AND "createdAt" < $3) AS total`,
      [hospitalId, after.from, after.to]
    )
  ).rows[0].total;
  assert.equal(Math.round(Number(direct) * 100) / 100, after.totals.amount);

  // A day with no activity is all zeros, not an error.
  const empty = (await api('GET', '/reports/daily-collection?date=2020-01-01', { token: tokens.admin })).data;
  assert.equal(empty.totals.amount, 0);
  assert.equal(empty.byStaff.length, 0);
});

test('bills from before payment details existed show as not recorded', async () => {
  const patient = await newPatient('Legacy');
  const day = '/reports/daily-collection?date=2019-06-05';
  const before = (await api('GET', day, { token: tokens.admin })).data;
  await db.query(
    `INSERT INTO "OpVisit" (id, "patientId", "opNumber", "receiptNumber", "amountPaid", "consultationValidUntil", status, "hospitalId", "visitDate")
     VALUES (gen_random_uuid(), $1, $2, $3, 300, '2019-06-20', 'NEW_OP_REQUIRED', $4, '2019-06-05T06:00:00Z')`,
    [patient.id, `OP-LEGACY-${run}`, `RCPT-LEGACY-${run}`, hospitalId]
  );
  const report = (await api('GET', day, { token: tokens.admin })).data;
  assert.equal(report.totals.amount - before.totals.amount, 300);
  assert.equal(report.totals.byMode.NOT_RECORDED - before.totals.byMode.NOT_RECORDED, 300);
  assert.equal(report.totals.byMode.CASH, 0, 'an unrecorded payment must not be assumed to be cash');
  assert.equal(report.byStaff[0].name, 'Not recorded');
});

test('a day is the India calendar day', async () => {
  const patient = await newPatient('Midnight');
  const total = async (date) => (await api('GET', `/reports/daily-collection?date=${date}`, { token: tokens.admin })).data.totals.amount;
  const before = { tenth: await total('2019-03-10'), eleventh: await total('2019-03-11') };
  // 00:30 IST on 11 March 2019 is 19:00 UTC on 10 March.
  await db.query(
    `INSERT INTO "OpVisit" (id, "patientId", "opNumber", "receiptNumber", "amountPaid", "consultationValidUntil", status, "hospitalId", "visitDate", "paymentMode")
     VALUES (gen_random_uuid(), $1, $2, $3, 300, '2019-03-26', 'NEW_OP_REQUIRED', $4, '2019-03-10T19:00:00Z', 'CASH')`,
    [patient.id, `OP-IST-${run}`, `RCPT-IST-${run}`, hospitalId]
  );
  assert.equal((await total('2019-03-11')) - before.eleventh, 300);
  assert.equal((await total('2019-03-10')) - before.tenth, 0);
});

// -------------------------------------------------------- pharmacy billing

test('pharmacy bill rejects bad quantities and payment modes without touching stock', async () => {
  const patient = await newPatient('Rx');
  const med = await newMedicine('Qty', { stock: 10, price: 12.5 });
  const rx = await newPrescription(patient.id);
  const bill = (body) => api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body: { prescriptionId: rx, paymentMode: 'CASH', ...body } });

  for (const quantity of [-5, 0, 1.5, '3', null]) {
    const res = await bill({ items: [{ medicineId: med.id, quantity }] });
    assert.equal(res.status, 400, `quantity ${JSON.stringify(quantity)} was accepted`);
  }
  assert.equal((await bill({ items: [] })).status, 400);
  assert.equal((await bill({ paymentMode: 'IOU', items: [{ medicineId: med.id, quantity: 1 }] })).status, 400);
  assert.equal((await bill({ items: [{ medicineId: med.id, quantity: 11 }] })).status, 400);
  assert.equal(await stockOf(med.id), 10);
});

test('pharmacy bill uses catalog prices, reduces stock once, and cannot be repeated', async () => {
  const patient = await newPatient('Rx2');
  const med = await newMedicine('Sale', { stock: 10, price: 12.5 });
  const rx = await newPrescription(patient.id);
  const body = { prescriptionId: rx, paymentMode: 'upi', items: [{ medicineId: med.id, quantity: 2, unitPrice: 0.01 }, { medicineId: med.id, quantity: 1 }] };

  const res = await api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.amount, 37.5);
  assert.equal(res.data.paymentMode, 'UPI');
  assert.equal(await stockOf(med.id), 7);

  const again = await api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body });
  assert.equal(again.status, 409);
  assert.equal(await stockOf(med.id), 7);
});

test('a double-clicked pharmacy bill is created once', async () => {
  const patient = await newPatient('Rx3');
  const med = await newMedicine('Double', { stock: 10 });
  const rx = await newPrescription(patient.id);
  const body = { prescriptionId: rx, paymentMode: 'CASH', items: [{ medicineId: med.id, quantity: 3 }] };
  const results = await Promise.all(Array.from({ length: 4 }, () => api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body })));
  assert.equal(results.filter((r) => r.status === 201).length, 1, JSON.stringify(results.map((r) => r.status)));
  assert.equal(results.filter((r) => r.status === 409).length, 3);
  assert.equal(await stockOf(med.id), 7);
});

test('two sales at once cannot take stock below zero', async () => {
  const med = await newMedicine('Race', { stock: 10 });
  const prescriptions = [];
  for (let i = 0; i < 3; i++) prescriptions.push(await newPrescription((await newPatient(`Race${i}`)).id));
  const results = await Promise.all(
    prescriptions.map((rx) =>
      api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body: { prescriptionId: rx, paymentMode: 'CASH', items: [{ medicineId: med.id, quantity: 6 }] } })
    )
  );
  assert.equal(results.filter((r) => r.status === 201).length, 1, JSON.stringify(results.map((r) => r.status)));
  assert.equal(await stockOf(med.id), 4);
});

test('expired medicine cannot be sold', async () => {
  const patient = await newPatient('Exp');
  const med = await newMedicine('Old', { stock: 10, expiry: '2020-01-01' });
  const rx = await newPrescription(patient.id);
  const res = await api('POST', '/pharmacy/bill', { token: tokens.pharmacist, body: { prescriptionId: rx, paymentMode: 'CASH', items: [{ medicineId: med.id, quantity: 1 }] } });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'EXPIRED_STOCK');
  assert.equal(await stockOf(med.id), 10);
});

test('the same supplier invoice cannot be entered twice', async () => {
  const med = await newMedicine('Purchase', { stock: 0 });
  const supplier = await api('POST', '/inventory/suppliers', { token: tokens.pharmacist, body: { supplierName: `Sup-${run}`, contactPerson: 'A', mobile: '9000000001' } });
  const body = { supplierId: supplier.data.id, invoiceNumber: `INV-${run}`, invoiceDate: '2026-11-20', items: [{ medicineId: med.id, quantity: 30, purchasePrice: 4 }] };
  assert.equal((await api('POST', '/inventory/purchases', { token: tokens.pharmacist, body })).status, 201);
  assert.equal((await api('POST', '/inventory/purchases', { token: tokens.pharmacist, body })).status, 409);
  assert.equal(await stockOf(med.id), 30);

  const negative = { ...body, invoiceNumber: `INV2-${run}`, items: [{ medicineId: med.id, quantity: -30, purchasePrice: 4 }] };
  assert.equal((await api('POST', '/inventory/purchases', { token: tokens.pharmacist, body: negative })).status, 400);
});

// ------------------------------------------------------------- lab billing

test('one lab bill cannot mix patients, and nothing is marked paid when it fails', async () => {
  const a = await newLabOrder((await newPatient('LabA')).id);
  const b = await newLabOrder((await newPatient('LabB')).id);
  const res = await api('POST', '/lab/bill', { token: tokens.lab, body: { labOrderIds: [a, b], paymentMode: 'CASH' } });
  assert.equal(res.status, 400);
  const statuses = (await db.query('SELECT status FROM "LabOrder" WHERE id = ANY($1)', [[a, b]])).rows.map((r) => r.status);
  assert.deepEqual(statuses, ['PENDING', 'PENDING']);
});

test('a lab order is billed once, at the catalog price', async () => {
  const patient = await newPatient('LabC');
  const orders = [await newLabOrder(patient.id), await newLabOrder(patient.id)];
  const body = { labOrderIds: orders, paymentMode: 'Debit Card' };
  const results = await Promise.all(Array.from({ length: 3 }, () => api('POST', '/lab/bill', { token: tokens.lab, body })));
  const created = results.filter((r) => r.status === 201);
  assert.equal(created.length, 1, JSON.stringify(results.map((r) => r.status)));
  assert.equal(created[0].data.amount, 500);
  assert.equal(created[0].data.paymentMode, 'DEBIT_CARD');
  assert.equal(results.filter((r) => r.status === 409).length, 2);
});

// -------------------------------------------------------------------- beds

test('two admissions at once cannot take the same bed', async () => {
  const room = await api('POST', '/facilities/rooms', { token: tokens.admin, body: { roomNumber: `R-${run}`, roomType: 'GENERAL', dailyCharge: 500, floorNumber: 1 } });
  assert.equal(room.status, 201, JSON.stringify(room.data));
  const bed = await api('POST', '/facilities/beds', { token: tokens.admin, body: { bedNumber: `B-${run}`, roomId: room.data.id, bedType: 'GENERAL', dailyCharge: 100 } });
  assert.equal(bed.status, 201, JSON.stringify(bed.data));
  const doctor = (await db.query(`SELECT id FROM "User" WHERE username = $1`, [`doc_${run}`])).rows[0];
  const patients = [await newPatient('BedA'), await newPatient('BedB')];
  // Admission numbers are still count-based, so only the bed claim is raced here.
  const results = await Promise.all(
    patients.map((p) =>
      api('POST', '/admissions', { token: tokens.reception, body: { patientId: p.id, admittingDoctorId: doctor.id, reasonForAdmission: 'Test', bedId: bed.data.id } })
    )
  );
  const admitted = (await db.query('SELECT count(*)::int AS n FROM "Admission" WHERE "bedId" = $1', [bed.data.id])).rows[0].n;
  assert.equal(admitted, 1, JSON.stringify(results.map((r) => [r.status, r.data])));
});

// --------------------------------------------------------- login throttling

test('repeated failed logins are throttled', async () => {
  const username = `rec_${run}`;
  let last;
  for (let i = 0; i < 11; i++) last = await api('POST', '/auth/login', { body: { username, password: 'wrong-password' } });
  assert.equal(last.status, 429);
  assert.ok(last.headers.get('retry-after'));
});
