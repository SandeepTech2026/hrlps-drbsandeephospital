import prisma from '../config/db';

export const sendMockNotification = async (patientId: string, channel: string, message: string) => {
  try {
    // In a real scenario, this would integrate with Twilio or a similar service API.
    // For now, we mock the sending logic and just log it to the database.
    console.log(`[MOCK NOTIFICATION] To Patient ${patientId} via ${channel}: ${message}`);

    const log = await prisma.notificationLog.create({
      data: {
        patientId,
        channel,
        message,
        status: 'SENT'
      }
    });

    return log;
  } catch (error) {
    console.error('Failed to send notification', error);
  }
};
