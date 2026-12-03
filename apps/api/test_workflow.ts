import axios from 'axios';

const API_URL = 'http://localhost:5050/api';

async function testWorkflow() {
  try {
    console.log("--- 1. Login as Admin ---");
    const adminRes = await axios.post(`${API_URL}/auth/login`, { username: 'admin', password: 'admin123' });
    const adminToken = adminRes.data.accessToken;

    console.log("--- 2. Create Patient ---");
    const pRes = await axios.post(`${API_URL}/patients`, {
      firstName: 'TestWorkflow', lastName: 'Patient', gender: 'MALE', dateOfBirth: '1990-01-01', mobile: '9999999999', address: '123 Main St'
    }, { headers: { Authorization: `Bearer ${adminToken}` } });
    const patientId = pRes.data.id;
    console.log(`Created patient ${patientId}`);

    console.log("--- 3. Add to Queue for Dr. Iyer ---");
    // Find Dr. Iyer
    const doctorId = '460194b9-fb79-4801-8671-aee1aae64827';
    // Let's just create it directly
    const opRes = await axios.post(`${API_URL}/op-visits`, {
      patientId, departmentId: '1b41ba43-9824-4ab2-b6be-ca1fc35728a3', // any uuid, or maybe null? let's see if departmentId is required. Actually I'll query it from db. Wait, let's assume it's optional or we can fetch a valid dept.

    }, { headers: { Authorization: `Bearer ${adminToken}` } });
    const queueId = opRes.data.id;
    console.log(`Added to queue ${queueId}`);

    console.log("--- 4. Login as Dr. Iyer ---");
    const docRes = await axios.post(`${API_URL}/auth/login`, { username: 'dr.iyer', password: 'doctor123' });
    const docToken = docRes.data.accessToken;

    console.log("--- 5. Start & Complete Consultation ---");
    // Start consultation
    const consRes = await axios.post(`${API_URL}/consultations`, {
      patientId, queueEntryId: queueId, doctorId: drIyer.id
    }, { headers: { Authorization: `Bearer ${docToken}` } });
    const consId = consRes.data.id;

    // Get a medicine and a service
    const medRes = await axios.get(`${API_URL}/inventory/medicines`, { headers: { Authorization: `Bearer ${docToken}` } });
    const svcRes = await axios.get(`${API_URL}/services`, { headers: { Authorization: `Bearer ${docToken}` } });
    const medId = medRes.data[0].id;
    const labId = svcRes.data.find((s: any) => s.type === 'LAB_TEST').id;

    // Complete it
    await axios.put(`${API_URL}/consultations/${consId}/complete`, {
      medicines: [{ medicineId: medId, medicineName: medRes.data[0].name, quantity: 1, dosage: '1', frequency: 'OD', duration: '1 day' }],
      labOrders: [{ serviceId: labId }],
      procedureServiceIds: []
    }, { headers: { Authorization: `Bearer ${docToken}` } });
    console.log("Consultation completed with medicine and lab order!");

    console.log("--- 6. Login as Pharmacist ---");
    const phRes = await axios.post(`${API_URL}/auth/login`, { username: 'pharmacist1', password: 'staff123' });
    const phToken = phRes.data.accessToken;
    const pendingRx = await axios.get(`${API_URL}/pharmacy/prescriptions/pending`, { headers: { Authorization: `Bearer ${phToken}` } });
    console.log(`Found ${pendingRx.data.length} pending prescriptions. Validating...`);
    if (!pendingRx.data.find((p: any) => p.patientId === patientId)) {
      throw new Error("Prescription not found in pharmacy!");
    } else {
      console.log("Prescription successfully reached pharmacy!");
    }

    console.log("--- 7. Login as Lab Tech ---");
    const labRes = await axios.post(`${API_URL}/auth/login`, { username: 'labtech1', password: 'staff123' });
    const labToken = labRes.data.accessToken;
    const pendingLab = await axios.get(`${API_URL}/lab/orders/pending`, { headers: { Authorization: `Bearer ${labToken}` } });
    console.log(`Found ${pendingLab.data.length} pending lab orders. Validating...`);
    if (!pendingLab.data.find((l: any) => l.patientId === patientId)) {
      throw new Error("Lab order not found in lab!");
    } else {
      console.log("Lab order successfully reached laboratory!");
    }

    console.log("ALL SUCCESSFUL!");
  } catch (err: any) {
    console.error("ERROR:", err.response?.data || err.message);
  }
}

testWorkflow();
