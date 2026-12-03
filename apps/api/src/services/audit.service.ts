import prisma from '../config/db';

// userId -> hospitalId. A user's hospital never changes, so one lookup per
// user per process is enough to stamp every audit row with its hospital.
const hospitalByUser = new Map<string, string | null>();

async function resolveHospitalId(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const cached = hospitalByUser.get(userId);
  if (cached !== undefined) return cached;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { hospitalId: true } });
  const hospitalId = user?.hospitalId ?? null;
  hospitalByUser.set(userId, hospitalId);
  return hospitalId;
}

export const logAudit = async (
  userId: string | null,
  action: string,
  moduleName: string,
  oldValue?: any,
  newValue?: any,
  ipAddress?: string,
  userAgent?: string
) => {
  try {
    await prisma.auditLog.create({
      data: {
        userId,
        hospitalId: await resolveHospitalId(userId),
        action,
        module: moduleName,
        oldValue: oldValue ? JSON.stringify(oldValue) : null,
        newValue: newValue ? JSON.stringify(newValue) : null,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null
      }
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
};
