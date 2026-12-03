import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { normalizePaymentMode, PAYMENT_MODE_LABELS } from '../utils/validation';
import { formatDateIN, formatDateTimeIN } from '../utils/format';

type Doc = InstanceType<typeof PDFDocument>;

/** The hospital details printed at the top of every document. */
export interface Letterhead {
  name: string;
  /** Street address, city, state and PIN code on one line. */
  addressLine?: string | null;
  phone?: string | null;
  email?: string | null;
  registrationNumber?: string | null;
  gstin?: string | null;
  drugLicenceNumber?: string | null;
  /** Short note printed at the foot of receipts and bills. */
  receiptNote?: string | null;
}

/**
 * Draws the hospital's letterhead and a rule under it. Lines that are not
 * filled in are left off. With no hospital at all nothing is drawn: a
 * document must never carry a made-up hospital name.
 */
const drawLetterhead = (doc: Doc, hospital: Letterhead | null | undefined) => {
  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  if (!hospital?.name) return;

  doc.font('Helvetica-Bold').fontSize(18).fillColor('black').text(hospital.name, left, doc.y, { width, align: 'center' });
  doc.font('Helvetica').fontSize(9).fillColor('#444444');
  if (hospital.addressLine) doc.text(hospital.addressLine, left, doc.y, { width, align: 'center' });
  const contact = [hospital.phone ? `Phone: ${hospital.phone}` : null, hospital.email ? `Email: ${hospital.email}` : null]
    .filter(Boolean)
    .join('   |   ');
  if (contact) doc.text(contact, left, doc.y, { width, align: 'center' });
  const numbers = [
    hospital.registrationNumber ? `Regn. No: ${hospital.registrationNumber}` : null,
    hospital.gstin ? `GSTIN: ${hospital.gstin}` : null,
  ]
    .filter(Boolean)
    .join('   |   ');
  if (numbers) doc.text(numbers, left, doc.y, { width, align: 'center' });
  doc.fillColor('black').moveDown(0.6);
  doc.moveTo(left, doc.y).lineTo(left + width, doc.y).strokeColor('#999999').stroke();
  doc.moveDown(0.8);
};

export interface OpReceiptDetails {
  hospital?: Letterhead | null;
  receiptNumber: string;
  opNumber: string;
  tokenNumber: string | null;
  patientName: string;
  patientCode: string;
  /** Already written as it should be printed, e.g. "Dr. Aisha Mehta". */
  doctorName: string | null;
  visitDate: Date;
  amountPaid: number;
  status: string;
  consultationValidUntil: Date;
  paymentMode?: string | null;
  paymentReference?: string | null;
  collectedByName?: string | null;
  /** Encoded in the QR code so the receipt can be checked as genuine. Left out when no public address is configured. */
  verifyUrl?: string | null;
}

export const generateOpReceiptPDF = async (details: OpReceiptDetails): Promise<Buffer> => {
  // Built before the document starts so a QR failure rejects cleanly.
  const qrPng = details.verifyUrl ? await QRCode.toBuffer(details.verifyUrl, { width: 110, margin: 1 }) : null;

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      const left = doc.page.margins.left;
      const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const isFree = details.status === 'FREE_FOLLOW_UP';

      drawLetterhead(doc, details.hospital);

      doc.font('Helvetica-Bold').fontSize(13).text('OP RECEIPT', left, doc.y, { width, align: 'center' });
      doc.moveDown(1);

      // Two columns: the visit on the left, the patient on the right.
      const blockTop = doc.y;
      const row = (label: string, value: string, x: number, y: number, colWidth: number) => {
        doc.font('Helvetica').fontSize(10).fillColor('#555555').text(label, x, y, { width: 80 });
        doc.font('Helvetica-Bold').fillColor('black').text(value, x + 80, y, { width: colWidth - 80 });
        return doc.y;
      };
      const colWidth = width / 2 - 10;
      let yLeft = blockTop;
      yLeft = row('Receipt No', details.receiptNumber, left, yLeft, colWidth) + 4;
      yLeft = row('OP No', details.opNumber, left, yLeft, colWidth) + 4;
      if (details.tokenNumber) yLeft = row('Token No', details.tokenNumber, left, yLeft, colWidth) + 4;
      yLeft = row('Date', formatDateTimeIN(details.visitDate), left, yLeft, colWidth) + 4;

      const rightX = left + width / 2 + 10;
      let yRight = blockTop;
      yRight = row('Patient', details.patientName, rightX, yRight, colWidth) + 4;
      yRight = row('Patient ID', details.patientCode, rightX, yRight, colWidth) + 4;
      if (details.doctorName) yRight = row('Doctor', details.doctorName, rightX, yRight, colWidth) + 4;

      doc.x = left;
      doc.y = Math.max(yLeft, yRight) + 10;

      // Charge line
      const tableTop = doc.y;
      doc.rect(left, tableTop, width, 20).fill('#eeeeee');
      doc.font('Helvetica-Bold').fontSize(10).fillColor('black');
      doc.text('Particulars', left + 8, tableTop + 6, { width: width - 130 });
      doc.text('Amount (Rs.)', left + width - 120, tableTop + 6, { width: 112, align: 'right' });
      const lineTop = tableTop + 28;
      doc.font('Helvetica').fontSize(10);
      doc.text(isFree ? 'Follow-up consultation (free, within validity of the earlier visit)' : 'OP consultation fee', left + 8, lineTop, { width: width - 140 });
      const afterLine = doc.y;
      doc.text(details.amountPaid.toFixed(2), left + width - 120, lineTop, { width: 112, align: 'right' });
      const totalTop = Math.max(afterLine, doc.y) + 8;
      doc.moveTo(left, totalTop).lineTo(left + width, totalTop).strokeColor('#999999').stroke();
      doc.font('Helvetica-Bold').fontSize(11);
      doc.text('Amount paid', left + 8, totalTop + 8, { width: width - 140 });
      doc.text(`Rs. ${details.amountPaid.toFixed(2)}`, left + width - 160, totalTop + 8, { width: 152, align: 'right' });

      doc.x = left;
      doc.y = totalTop + 34;
      doc.font('Helvetica').fontSize(10);
      if (details.amountPaid > 0 && details.paymentMode) {
        const mode = normalizePaymentMode(details.paymentMode);
        const label = mode ? PAYMENT_MODE_LABELS[mode] : details.paymentMode;
        doc.text(`Paid by: ${label}${details.paymentReference ? ` (Ref: ${details.paymentReference})` : ''}`, left, doc.y, { width });
      }
      if (details.amountPaid > 0 && details.collectedByName) doc.text(`Collected by: ${details.collectedByName}`, left, doc.y, { width });
      doc.text(`Consultation valid until: ${formatDateIN(details.consultationValidUntil)}`, left, doc.y, { width });

      doc.moveDown(1.5);
      const footerTop = doc.y;
      if (qrPng) {
        doc.image(qrPng, left, footerTop, { width: 80 });
        doc.font('Helvetica').fontSize(8).fillColor('grey').text('Scan to check this receipt', left, footerTop + 84, { width: 120 });
      }
      doc.fillColor('#444444').fontSize(9);
      const noteX = qrPng ? left + 140 : left;
      const noteWidth = qrPng ? width - 140 : width;
      const noteAlign = qrPng ? 'right' : 'center';
      let noteY = footerTop + (qrPng ? 30 : 0);
      if (details.hospital?.receiptNote) {
        doc.text(details.hospital.receiptNote, noteX, noteY, { width: noteWidth, align: noteAlign });
        noteY = doc.y + 4;
      }
      doc.fillColor('grey').text('This is a computer-generated receipt.', noteX, noteY, { width: noteWidth, align: noteAlign });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

export const generateDischargeBillPDF = (details: any): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 });
      const buffers: Buffer[] = [];
      doc.on("data", buffers.push.bind(buffers));
      doc.on("end", () => resolve(Buffer.concat(buffers)));

      drawLetterhead(doc, details.hospital);

      doc.font("Helvetica").fontSize(16).text("Discharge Bill & Summary", { align: "center" });
      doc.moveDown(2);

      doc.fontSize(12).text(`Bill No: ${details.billNumber}`);
      doc.text(`Date: ${formatDateTimeIN(details.billDate)}`);
      doc.moveDown();

      doc.text(`Patient: ${details.patientName} (${details.patientCode})`);
      doc.text(`Mobile: ${details.patientMobile || "N/A"}`);
      doc.moveDown();

      doc.text(`Admission No: ${details.admissionNumber}`);
      doc.text(`Admitted On: ${formatDateTimeIN(details.admissionDate)}`);
      doc.text(`Discharged On: ${formatDateTimeIN(details.dischargeDate)}`);
      doc.text(`Reason: ${details.reasonForAdmission}`);
      doc.moveDown();

      doc.fontSize(14).text("Charges", { underline: true });
      doc.fontSize(12).text(`Total Amount: Rs. ${details.totalAmount.toFixed(2)}`);
      doc.text(`Payment Mode: ${details.paymentMode}`);
      
      doc.moveDown(4);
      doc.fillColor("grey").fontSize(10).text("This is a digitally generated document.", { align: "center" });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

export interface PrescriptionPdfDetails {
  hospital?: Letterhead | null;
  /** Already written as it should be printed, e.g. "Dr. Aisha Mehta". */
  doctorName: string;
  doctorSpecialization?: string;
  doctorRegistrationNumber?: string;
  /** The day the patient was seen; printed as the prescription date. */
  consultationDate: Date;
  patientName: string;
  patientCode: string;
  /** Date of birth; the age in years is derived from it. */
  patientAge?: Date | null;
  patientGender?: string | null;
  diagnosis?: string | null;
  diagnosisIcdCode?: string;
  notes?: string;
  chiefComplaint?: string;
  advice?: string;
  vitals?: {
    temperature?: number;
    pulse?: number;
    bpSystolic?: number;
    bpDiastolic?: number;
    heightCm?: number;
    weightKg?: number;
    spo2?: number;
    sugar?: number;
  };
  medicines: Array<{
    medicineName: string;
    strength?: string;
    morningDose: number;
    afternoonDose: number;
    nightDose: number;
    duration: string;
    quantity?: number;
    instructions?: string;
  }>;
  labOrders?: Array<{ name: string; priority?: string; instructions?: string }>;
  referralOut?: { hospitalName: string; reason: string };
  /** Encoded in the QR code so the prescription can be checked as genuine. Left out when no public address is configured. */
  verifyUrl?: string | null;
}

const ageInYears = (dateOfBirth: Date, on: Date = new Date()): number => {
  let age = on.getFullYear() - dateOfBirth.getFullYear();
  const beforeBirthday =
    on.getMonth() < dateOfBirth.getMonth() ||
    (on.getMonth() === dateOfBirth.getMonth() && on.getDate() < dateOfBirth.getDate());
  if (beforeBirthday) age -= 1;
  return Math.max(age, 0);
};

/**
 * Prescription PDF for a completed consultation, used by
 * consultation.controller.downloadPrescriptionPDF.
 */
export const generatePrescriptionPDF = async (details: PrescriptionPdfDetails): Promise<Buffer> => {
  // Built before the document starts so a QR failure rejects cleanly.
  const qrPng = details.verifyUrl ? await QRCode.toBuffer(details.verifyUrl, { width: 110, margin: 1 }) : null;

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      const left = doc.page.margins.left;
      const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;

      const sectionTitle = (title: string) => {
        doc.moveDown(0.8);
        doc.font('Helvetica-Bold').fontSize(11).fillColor('black').text(title, left);
        doc.font('Helvetica').fontSize(10);
        doc.moveDown(0.2);
      };

      drawLetterhead(doc, details.hospital);

      // Doctor and patient
      const blockTop = doc.y;
      doc.font('Helvetica-Bold').fontSize(11).text(details.doctorName, left, blockTop, { width: width / 2 });
      doc.font('Helvetica').fontSize(9);
      if (details.doctorSpecialization) doc.text(details.doctorSpecialization, { width: width / 2 });
      if (details.doctorRegistrationNumber) doc.text(`Reg. No: ${details.doctorRegistrationNumber}`, { width: width / 2 });
      doc.text(`Date: ${formatDateIN(details.consultationDate)}`, { width: width / 2 });
      const doctorBlockBottom = doc.y;

      const patientLines = [
        `Patient: ${details.patientName}`,
        `ID: ${details.patientCode}`,
        [
          details.patientAge ? `Age: ${ageInYears(details.patientAge)} yrs` : null,
          details.patientGender ? `Gender: ${details.patientGender.charAt(0)}${details.patientGender.slice(1).toLowerCase()}` : null,
        ]
          .filter(Boolean)
          .join('   '),
      ].filter(Boolean);
      doc.font('Helvetica').fontSize(10).text(patientLines.join('\n'), left + width / 2, blockTop, {
        width: width / 2,
        align: 'right',
      });
      doc.x = left;
      doc.y = Math.max(doc.y, doctorBlockBottom, blockTop + 48);

      // Vitals
      const v = details.vitals ?? {};
      const vitals = [
        v.temperature !== undefined ? `Temp: ${v.temperature} \u00B0F` : null,
        v.pulse !== undefined ? `Pulse: ${v.pulse}/min` : null,
        v.bpSystolic !== undefined && v.bpDiastolic !== undefined ? `BP: ${v.bpSystolic}/${v.bpDiastolic} mmHg` : null,
        v.spo2 !== undefined ? `SpO2: ${v.spo2}%` : null,
        v.heightCm !== undefined ? `Height: ${v.heightCm} cm` : null,
        v.weightKg !== undefined ? `Weight: ${v.weightKg} kg` : null,
        v.sugar !== undefined ? `Sugar: ${v.sugar} mg/dL` : null,
      ].filter(Boolean);
      if (vitals.length) {
        sectionTitle('Vitals');
        doc.text(vitals.join('    '), left, doc.y, { width });
      }

      if (details.chiefComplaint) {
        sectionTitle('Chief complaint');
        doc.text(details.chiefComplaint, left, doc.y, { width });
      }

      if (details.diagnosis) {
        sectionTitle('Diagnosis');
        doc.text(details.diagnosisIcdCode ? `${details.diagnosis} (ICD: ${details.diagnosisIcdCode})` : details.diagnosis, left, doc.y, { width });
      }

      // Medicines
      sectionTitle('Rx');
      if (details.medicines.length === 0) {
        doc.fillColor('grey').text('No medicines prescribed.', left, doc.y, { width }).fillColor('black');
      }
      details.medicines.forEach((m, index) => {
        const name = [m.medicineName, m.strength].filter(Boolean).join(' ');
        doc.font('Helvetica-Bold').fontSize(10).text(`${index + 1}. ${name}`, left, doc.y, { width });
        const line = [
          `Dose: ${m.morningDose}-${m.afternoonDose}-${m.nightDose} (morning-afternoon-night)`,
          m.duration ? `Duration: ${m.duration}` : null,
          m.quantity !== undefined ? `Qty: ${m.quantity}` : null,
        ]
          .filter(Boolean)
          .join('    ');
        doc.font('Helvetica').fontSize(9.5).text(line, left + 14, doc.y, { width: width - 14 });
        if (m.instructions) doc.fillColor('#444444').text(m.instructions, left + 14, doc.y, { width: width - 14 }).fillColor('black');
        doc.moveDown(0.35);
      });

      if (details.labOrders?.length) {
        sectionTitle('Investigations advised');
        details.labOrders.forEach((order) => {
          const suffix = [order.priority && order.priority !== 'ROUTINE' ? order.priority : null, order.instructions].filter(Boolean).join(' - ');
          doc.text(`- ${order.name}${suffix ? ` (${suffix})` : ''}`, left, doc.y, { width });
        });
      }

      if (details.advice) {
        sectionTitle('Advice');
        doc.text(details.advice, left, doc.y, { width });
      }

      if (details.notes) {
        sectionTitle('Notes');
        doc.text(details.notes, left, doc.y, { width });
      }

      if (details.referralOut) {
        sectionTitle('Referral');
        doc.text(`Referred to ${details.referralOut.hospitalName}: ${details.referralOut.reason}`, left, doc.y, { width });
      }

      // Verification QR and signature line, kept together on one page.
      const footerHeight = 130;
      if (doc.y + footerHeight > doc.page.height - doc.page.margins.bottom) doc.addPage();
      doc.moveDown(1.5);
      const footerTop = doc.y;
      if (qrPng) {
        doc.image(qrPng, left, footerTop, { width: 80 });
        doc.font('Helvetica').fontSize(8).fillColor('grey').text('Scan to check this prescription', left, footerTop + 84, { width: 120 });
      }
      doc.fillColor('black').fontSize(10).text('Doctor\'s signature', left + width - 160, footerTop + 60, { width: 160, align: 'center' });
      doc.moveTo(left + width - 160, footerTop + 55).lineTo(left + width, footerTop + 55).strokeColor('#666666').stroke();

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};
