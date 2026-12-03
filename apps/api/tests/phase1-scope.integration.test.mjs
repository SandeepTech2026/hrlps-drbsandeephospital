/**
 * Phase 1 scope tests: what a live outpatient server must refuse and must offer.
 * -----------------------------------------------------------------------------
 * Run against a RUNNING API started with its DEFAULT settings (ENABLED_MODULES
 * empty) and a throwaway test database that has a seeded owner.
 *
 *   TEST_API_URL       e.g. http://localhost:5055
 *   TEST_OWNER_USER    owner user name      (default: admin)
 *   TEST_OWNER_PASS    owner password       (default: admin123)
 *
 * Run:  npm run test:scope
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.TEST_API_URL;
if (!API) throw new Error('Set TEST_API_URL before running these tests.');

let auth = {};
before(async () => {
  const res = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: process.env.TEST_OWNER_USER || 'admin', password: process.env.TEST_OWNER_PASS || 'admin123' }),
  });
  assert.equal(res.status, 200, 'owner can sign in');
  auth = { Authorization: `Bearer ${(await res.json()).accessToken}` };
});

const get = (path) => fetch(`${API}/api${path}`, { headers: auth });

for (const path of ['/admissions', '/facilities/rooms', '/surgeries', '/procedures/bills', '/finance/transactions', '/leakage/summary', '/hr/attendance', '/insurance/claims', '/notifications/templates']) {
  test(`unfinished module is switched off, even for the owner: ${path}`, async () => {
    const res = await get(path);
    assert.equal(res.status, 404);
    assert.equal((await res.json()).code, 'MODULE_DISABLED');
  });
}

test('outpatient routes stay available', async () => {
  for (const path of ['/patients', '/queue', '/pharmacy/prescriptions/pending', '/lab/orders/pending', '/inventory/medicines', '/audit-logs']) {
    const res = await get(path);
    assert.equal(res.status, 200, `${path} answered ${res.status}`);
  }
});

test('collections report: one day equals the daily collection report', async () => {
  const day = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const range = await (await get(`/reports/collections?from=${day}&to=${day}`)).json();
  const daily = await (await get(`/reports/daily-collection?date=${day}`)).json();
  assert.equal(range.totals.amount, daily.totals.amount);
  assert.equal(range.totals.count, daily.totals.count);
  assert.equal(range.byDay.length, 1);
  assert.deepEqual(range.totals.byMode, daily.totals.byMode);
});

test('collections report: every day is listed and the days add up to the total', async () => {
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const first = `${today.slice(0, 8)}01`;
  const report = await (await get(`/reports/collections?from=${first}&to=${today}`)).json();
  assert.equal(report.byDay.length, report.dayCount);
  assert.equal(report.byDay[0].day, first);
  assert.equal(report.byDay.at(-1).day, today);
  const sum = report.byDay.reduce((total, row) => total + row.amount, 0);
  assert.ok(Math.abs(sum - report.totals.amount) < 0.01, `days ${sum} vs total ${report.totals.amount}`);
  const sources = report.bySource.reduce((total, row) => total + row.amount, 0);
  assert.ok(Math.abs(sources - report.totals.amount) < 0.01);
});

test('collections report refuses bad dates and over-long periods', async () => {
  assert.equal((await get('/reports/collections?from=2026-02-30&to=2026-03-01')).status, 400);
  assert.equal((await get('/reports/collections?from=2026-03-10&to=2026-03-01')).status, 400);
  assert.equal((await get('/reports/collections?from=2024-01-01&to=2026-03-01')).status, 400);
  assert.equal((await get('/reports/collections?from=2026-01-01&to=2026-12-31')).status, 200);
});

test('collections report needs a signed-in owner', async () => {
  assert.equal((await fetch(`${API}/api/reports/collections`)).status, 401);
});

// ---------------------------------------------------------------------------
// Hospital details (owner Settings): printed on receipts, prescriptions, bills
// ---------------------------------------------------------------------------

const put = (path, body, headers = auth) =>
  fetch(`${API}/api${path}`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('hospital details: the owner can read and change them, and the change is audited', async () => {
  const before = await (await get('/hospital')).json();
  assert.ok(before.name, 'the hospital has a name');

  const stamp = String(Date.now()).slice(-6);
  const res = await put('/hospital', { address: `Test Road ${stamp}`, city: 'Eluru', state: 'Andhra Pradesh', pincode: '534001', gstin: ' 37abcde1234f1z5 ' });
  assert.equal(res.status, 200);
  const after = await res.json();
  assert.equal(after.address, `Test Road ${stamp}`);
  assert.equal(after.pincode, '534001');
  assert.equal(after.gstin, '37ABCDE1234F1Z5', 'GSTIN is stored in capitals without spaces');
  assert.equal(after.name, before.name, 'fields that were not sent are untouched');

  const logs = await (await get('/audit-logs?action=UPDATE_HOSPITAL_DETAILS')).json();
  const text = JSON.stringify(logs);
  assert.ok(text.includes('UPDATE_HOSPITAL_DETAILS'), 'the change is in the audit log');
  assert.ok(text.includes(`Test Road ${stamp}`), 'the audit log holds the new value');

  // An optional field is cleared with empty text.
  const cleared = await (await put('/hospital', { gstin: '' })).json();
  assert.equal(cleared.gstin, null);
});

test('hospital details: bad values are refused and nothing is saved', async () => {
  const before = await (await get('/hospital')).json();
  for (const body of [{ name: '   ' }, { pincode: '5340' }, { pincode: 'ABCDEF' }, { gstin: '12345' }, { email: 'not-an-email' }, { phone: 'call me' }, { address: 123 }]) {
    const res = await put('/hospital', body);
    assert.equal(res.status, 400, `${JSON.stringify(body)} answered ${res.status}`);
  }
  assert.deepEqual(await (await get('/hospital')).json(), before);
});

test('hospital details: staff can read them for printing but cannot change them', async () => {
  const username = `scope.staff.${Date.now()}`;
  const created = await fetch(`${API}/api/staff`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'scope-test-pass', role: 'RECEPTIONIST', fullName: 'Scope Test Receptionist' }),
  });
  assert.equal(created.status, 201);

  const login = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'scope-test-pass' }),
  });
  assert.equal(login.status, 200);
  const session = await login.json();
  assert.equal(session.user.fullName, 'Scope Test Receptionist', 'sign-in returns the full name');
  const staffAuth = { Authorization: `Bearer ${session.accessToken}` };

  assert.equal((await fetch(`${API}/api/hospital`, { headers: staffAuth })).status, 200);
  assert.equal((await put('/hospital', { name: 'Changed By Staff' }, staffAuth)).status, 403);
  assert.equal((await put('/auth/me/name', { fullName: 'Someone Else' }, staffAuth)).status, 403, 'staff cannot rename themselves');
  assert.equal((await fetch(`${API}/api/hospital`)).status, 401, 'not readable without signing in');
});

test('staff accounts need a full name', async () => {
  const res = await fetch(`${API}/api/staff`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: `scope.noname.${Date.now()}`, password: 'scope-test-pass', role: 'RECEPTIONIST' }),
  });
  assert.equal(res.status, 400);
});

// ---------------------------------------------------------------------------
// Step 3: document numbers, one token, one lab test list, exact money
// ---------------------------------------------------------------------------

const post = (path, body, headers = auth) =>
  fetch(`${API}/api${path}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const newPatient = async (n) => {
  const res = await post('/patients', {
    firstName: 'Scope', lastName: `Number${n}`, gender: 'FEMALE', dateOfBirth: '1990-01-01',
    mobile: `94${String(Date.now() + n).slice(-8)}`, address: '1 Test Road', city: 'Eluru', state: 'Andhra Pradesh',
  });
  assert.equal(res.status, 201, `patient ${n} answered ${res.status}`);
  const body = await res.json();
  return body.patient || body;
};
const runningNumber = (text) => Number(/(\d+)$/.exec(text)[1]);

test('patient codes: ten desks registering at the same moment get ten consecutive codes', async () => {
  const first = await newPatient(0);
  const batch = await Promise.all(Array.from({ length: 10 }, (_, i) => newPatient(i + 1)));
  const numbers = batch.map((p) => runningNumber(p.patientCode)).sort((a, b) => a - b);
  const start = runningNumber(first.patientCode) + 1;
  assert.deepEqual(numbers, Array.from({ length: 10 }, (_, i) => start + i), `codes after ${first.patientCode}: ${numbers.join(',')}`);
  assert.ok(batch.every((p) => p.hospitalId), 'every patient belongs to a hospital');
});

test('OP visit: one running number gives the OP number, the receipt number and the token', async () => {
  const a = await newPatient(20);
  const b = await newPatient(21);
  const visitA = await (await post('/op-visits', { patientId: a.id, paymentMode: 'CASH' })).json();
  const visitB = await (await post('/op-visits', { patientId: b.id, paymentMode: 'CASH' })).json();
  for (const visit of [visitA, visitB]) {
    const n = runningNumber(visit.opNumber);
    assert.equal(runningNumber(visit.receiptNumber), n);
    assert.equal(runningNumber(visit.tokenNumber), n);
    assert.equal(visit.queueEntry.tokenNumber, visit.tokenNumber, 'the token on the receipt is the token on the queue display');
  }
  assert.equal(runningNumber(visitB.opNumber), runningNumber(visitA.opNumber) + 1, 'visits are numbered one after the other');
  assert.equal(typeof visitA.amountPaid, 'number', 'amounts are sent as numbers');
  assert.equal(visitA.amountPaid, 300);
});

test('lab tests: the Lab Tests list is the one list the doctor orders from', async () => {
  const stamp = String(Date.now()).slice(-7);
  const created = await post('/labtests', { code: `SC-${stamp}`, name: `Scope Test ${stamp}`, price: 123.45, sampleType: 'Blood' });
  assert.equal(created.status, 201);
  const labTest = await created.json();
  assert.ok(labTest.serviceId, 'the test has a billable service');

  const orderable = async () => (await (await get('/services?type=LAB_TEST')).json()).find((s) => s.id === labTest.serviceId);
  let service = await orderable();
  assert.ok(service, 'a new lab test can be ordered at once');
  assert.equal(service.price, 123.45);

  assert.equal((await put(`/labtests/${labTest.id}`, { price: 150, name: `Scope Test ${stamp} (renamed)` })).status, 200);
  service = await orderable();
  assert.equal(service.price, 150, 'a price change reaches what is billed');
  assert.equal(service.name, `Scope Test ${stamp} (renamed)`);

  assert.equal((await put(`/labtests/${labTest.id}`, { price: -5 })).status, 400);
  assert.equal((await put(`/labtests/${labTest.id}`, { price: '200' })).status, 400);

  // The Services list cannot be used to make or change a lab test.
  const viaServices = await post('/services', { name: `Side door ${stamp}`, type: 'LAB_TEST', price: 10 });
  assert.equal(viaServices.status, 400);
  assert.equal((await viaServices.json()).code, 'MANAGED_AS_LAB_TEST');
  assert.equal((await put(`/services/${labTest.serviceId}`, { price: 1 })).status, 400);
  assert.equal((await put(`/services/${labTest.serviceId}/price`, { price: 1 })).status, 400);

  assert.equal((await post(`/labtests/${labTest.id}/deactivate`, {})).status, 200);
  assert.equal(await orderable(), undefined, 'a switched-off test can no longer be ordered');
});

test('every lab service is on the Lab Tests list', async () => {
  const services = await (await get('/services?type=LAB_TEST')).json();
  const tests = await (await get('/labtests')).json();
  const list = Array.isArray(tests) ? tests : tests.data;
  const linked = new Set(list.map((t) => t.serviceId));
  assert.ok(services.length > 0);
  for (const service of services) assert.ok(linked.has(service.id), `${service.name} is not on the Lab Tests list`);
});

// ---------------------------------------------------------------------------
// Step 4: sign-in limiter, fee settings, closing prescriptions, reprints, photos
// ---------------------------------------------------------------------------

const stamp4 = String(Date.now()).slice(-7);
const signIn = (username, password) =>
  fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
const newStaff = async (role, name) => {
  const username = `s4.${name}.${stamp4}`;
  const res = await post('/staff', { username, password: 'scope-test-pass', role, fullName: `Scope ${name}` });
  assert.equal(res.status, 201);
  return { username, id: (await res.json()).id };
};
const tokenOf = async (username) => ({ Authorization: `Bearer ${(await (await signIn(username, 'scope-test-pass')).json()).accessToken}` });

test('sign-in limiter: many successful sign-ins are fine, repeated wrong passwords are stopped', async () => {
  const desk = await newStaff('RECEPTIONIST', 'desk');
  for (let i = 0; i < 14; i++) assert.equal((await signIn(desk.username, 'scope-test-pass')).status, 200, `successful sign-in ${i + 1}`);

  const target = await newStaff('RECEPTIONIST', 'locked');
  const answers = [];
  for (let i = 0; i < 12; i++) answers.push((await signIn(target.username, 'wrong-password')).status);
  assert.deepEqual(answers.slice(0, 10), Array(10).fill(401));
  assert.equal(answers[10], 429, 'the eleventh wrong password is refused without being checked');
  assert.equal((await signIn(target.username, 'scope-test-pass')).status, 429, 'the account stays locked for the waiting time');
});

test('OP fee and free follow-up period are owner settings that the next visit uses', async () => {
  const before = await (await get('/hospital')).json();
  assert.equal(typeof before.opFee, 'number');
  try {
    for (const body of [{ opFee: -1 }, { opFee: '350' }, { opFee: 10.999 }, { opFee: 1000000 }, { followUpDays: 1.5 }, { followUpDays: -1 }, { followUpDays: 400 }]) {
      assert.equal((await put('/hospital', body)).status, 400, JSON.stringify(body));
    }
    const desk = await newStaff('RECEPTIONIST', 'fee');
    assert.equal((await put('/hospital', { opFee: 1 }, await tokenOf(desk.username))).status, 403, 'the front desk cannot change the fee');

    const changed = await put('/hospital', { opFee: 350, followUpDays: 7 });
    assert.equal(changed.status, 200);
    assert.equal((await changed.json()).opFee, 350);

    const patient = await newPatient(40);
    const preview = await (await get(`/op-visits/preview?patientId=${patient.id}`)).json();
    assert.equal(preview.amountDue, 350, JSON.stringify(preview));
    const visit = await (await post('/op-visits', { patientId: patient.id, paymentMode: 'CASH' })).json();
    assert.equal(visit.amountPaid, 350);
    const days = Math.round((new Date(visit.consultationValidUntil) - new Date(visit.visitDate)) / 86400000);
    assert.equal(days, 7);
    const second = await (await post('/op-visits', { patientId: patient.id })).json();
    assert.equal(second.amountPaid, 0, 'a visit inside the period is free');

    const logs = JSON.stringify(await (await get('/audit-logs?action=UPDATE_OP_FEE_SETTINGS')).json());
    assert.ok(logs.includes('UPDATE_OP_FEE_SETTINGS') && logs.includes('350'), 'the fee change is in the audit log');
  } finally {
    await put('/hospital', { opFee: before.opFee, followUpDays: before.followUpDays });
  }
});

/** A completed consultation with one prescribed medicine, made through the same calls the screens use. */
async function prescribe(n, medicine) {
  const doctor = await newStaff('DOCTOR', `doc${n}`);
  const doctorAuth = await tokenOf(doctor.username);
  const patient = await newPatient(50 + n);
  const visit = await (await post('/op-visits', { patientId: patient.id, paymentMode: 'CASH' })).json();
  assert.equal((await put(`/op-visits/${visit.id}/assign-doctor`, { doctorId: doctor.id })).status, 200);
  const started = await (await post('/consultations/start', { queueEntryId: visit.queueEntry.id }, doctorAuth)).json();
  const consultation = started.consultation || started;
  const saved = await fetch(`${API}/api/consultations/${consultation.id}`, {
    method: 'PATCH',
    headers: { ...doctorAuth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ chiefComplaint: 'Test', diagnosis: 'Test', medicines: [{ ...medicine, dosage: '1 tab', frequency: 'OD', duration: '2 days', morningDose: 1, quantity: 2 }], labOrders: [], procedureServiceIds: [] }),
  });
  assert.equal(saved.status, 200, await saved.text());
  assert.equal((await post(`/consultations/${consultation.id}/complete`, {}, doctorAuth)).status, 200);
  const pending = await (await get('/pharmacy/prescriptions/pending')).json();
  const prescription = pending.find((p) => p.patientId === patient.id);
  assert.ok(prescription, 'the prescription is waiting at the pharmacy');
  return { prescription, patient };
}

test('a prescription can be closed without a bill only with a reason, and the owner sees it', async () => {
  const { prescription } = await prescribe(1, { medicineName: `Outside Brand ${stamp4}` });
  assert.equal((await post(`/pharmacy/prescriptions/${prescription.id}/close`, {})).status, 400);
  assert.equal((await post(`/pharmacy/prescriptions/${prescription.id}/close`, { reason: 'x' })).status, 400);

  const closed = await post(`/pharmacy/prescriptions/${prescription.id}/close`, { reason: 'Patient will buy elsewhere' });
  assert.equal(closed.status, 200);
  const stillPending = (await (await get('/pharmacy/prescriptions/pending')).json()).some((p) => p.id === prescription.id);
  assert.equal(stillPending, false, 'a closed prescription leaves the waiting list');
  assert.equal((await post(`/pharmacy/prescriptions/${prescription.id}/close`, { reason: 'Again please' })).status, 409);
  const bill = await post('/pharmacy/bill', { prescriptionId: prescription.id, paymentMode: 'CASH', items: [] });
  assert.ok([400, 409].includes(bill.status), 'a closed prescription cannot be billed');

  const list = await (await get('/pharmacy/prescriptions/closed')).json();
  const row = list.find((r) => r.id === prescription.id);
  assert.equal(row.closedReason, 'Patient will buy elsewhere');
  const logs = JSON.stringify(await (await get('/audit-logs?action=PRESCRIPTION_CLOSED_WITHOUT_BILL')).json());
  assert.ok(logs.includes(prescription.id));

  const desk = await newStaff('RECEPTIONIST', 'closed');
  assert.equal((await fetch(`${API}/api/pharmacy/prescriptions/closed`, { headers: await tokenOf(desk.username) })).status, 403);
});

test('a pharmacy bill can be printed again, and every reprint is recorded', async () => {
  const added = await post('/inventory/medicines', { name: `Scope Med ${stamp4}`, purchasePrice: 5, sellingPrice: 12.5, stockQuantity: 50, batchNumber: `S${stamp4}`, expiryDate: '2031-01-01' });
  assert.equal(added.status, 201, await added.clone().text());
  const medicine = await added.json();
  const { prescription } = await prescribe(2, { medicineId: medicine.id, medicineName: medicine.name });
  const billed = await post('/pharmacy/bill', { prescriptionId: prescription.id, paymentMode: 'UPI', paymentReference: 'S4', items: [{ medicineId: medicine.id, quantity: 2 }] });
  assert.equal(billed.status, 201, await billed.clone().text());
  const bill = await billed.json();
  assert.equal(bill.amount, 25);
  assert.match(bill.billNumber, /^PHRM-\d{8}-\d{3}$/);

  const today = await (await get('/pharmacy/bills')).json();
  assert.ok(today.some((b) => b.id === bill.id), "the bill is on today's list");
  const reprint = await post(`/pharmacy/bills/${bill.id}/reprint`, {});
  assert.equal(reprint.status, 200);
  const again = await reprint.json();
  assert.equal(again.billNumber, bill.billNumber);
  assert.equal(again.items[0].medicine.name, medicine.name);
  const logs = JSON.stringify(await (await get('/audit-logs?action=PHARMACY_BILL_REPRINTED')).json());
  assert.ok(logs.includes(bill.billNumber), 'the reprint is in the audit log');
  assert.equal((await post('/pharmacy/bills/not-a-bill/reprint', {})).status, 404);
});

test('patient photos are not public files', async () => {
  assert.equal((await fetch(`${API}/uploads/patient-photo-1-aa.jpg`)).status, 404, 'the uploads folder is not served');
  assert.equal((await fetch(`${API}/api/patients/photo/patient-photo-1-aa.jpg`)).status, 401, 'a photo needs sign-in');
  assert.equal((await get('/patients/photo/patient-photo-1-aa.jpg')).status, 404);
  assert.equal((await get('/patients/photo/..%2F..%2Fpackage.json')).status, 404, 'only photo file names are accepted');
});
