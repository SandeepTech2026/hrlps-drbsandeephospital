import { Request, Response } from 'express';
import prisma from '../config/db';
import { sendMockNotification } from '../services/notification.service';
import { signPatientToken } from '../services/token.service';

// NOTE: this module is frozen until the portal is rebuilt. Every route is
// behind requirePortalEnabled, which can never be on in production, because
// the one-time password below is a fixed demo value.

export const requestOtp = async (req: Request, res: Response) => {
  try {
    const { mobile } = req.body;
    const patient = await prisma.patient.findFirst({ where: { mobile, isDeleted: false } });
    
    if (!patient) {
      res.status(404).json({ error: 'No patient found with this mobile number' });
      return;
    }

    // For MVP, we use a static OTP or just mock it.
    const otp = '1234';
    
    // Send via mock notification service
    await sendMockNotification(patient.id, 'SMS', `Your HRLPS Portal OTP is ${otp}. Valid for 10 minutes.`);

    res.json({ message: 'OTP sent successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to request OTP' });
  }
};

export const verifyOtp = async (req: Request, res: Response) => {
  try {
    const { mobile, otp } = req.body;
    
    if (otp !== '1234') {
      res.status(401).json({ error: 'Invalid OTP' });
      return;
    }

    const patient = await prisma.patient.findFirst({ where: { mobile, isDeleted: false } });
    if (!patient) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    const token = signPatientToken(patient.id);

    res.json({ token, patient });
  } catch (error) {
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
};

export const getPatientHistory = async (req: Request, res: Response) => {
  try {
    const patientId = req.patient?.patientId;
    if (!patientId) {
      res.status(401).json({ error: 'Unauthorized access' });
      return;
    }

    const prescriptions = await prisma.prescription.findMany({
      where: { patientId, isDeleted: false },
      include: { items: true, consultation: { include: { doctor: { select: { username: true } } } } },
      orderBy: { createdAt: 'desc' }
    });

    const labReports = await prisma.labOrder.findMany({
      where: { patientId, isDeleted: false, status: 'COMPLETED' },
      include: { service: true },
      orderBy: { createdAt: 'desc' }
    });

    const bills = await prisma.dischargeBill.findMany({
      where: { patientId, isDeleted: false },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ prescriptions, labReports, bills });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch patient history' });
  }
};
