import { Prisma, QueueStatus } from '@prisma/client';
import prisma from '../config/db';
import { emitToAll } from './socket.service';

type Tx = Prisma.TransactionClient;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfTomorrow = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

const ACTIVE_STATUSES: QueueStatus[] = [
  QueueStatus.WAITING,
  QueueStatus.WITH_DOCTOR,
  QueueStatus.CONSULTATION_COMPLETED,
  QueueStatus.LAB_PENDING,
  QueueStatus.PHARMACY_PENDING,
  QueueStatus.BILLING_PENDING,
];

/**
 * Internal-only status transition — there is deliberately no HTTP route for
 * this. Reception may only create the initial WAITING entry (via OP visit
 * creation) and assign a doctor; every other transition below is triggered
 * server-side by the module that actually changed the patient's state
 * (consultation/lab/pharmacy controllers), never by a reception-callable
 * endpoint.
 */
export async function transitionQueueStatus(queueEntryId: string, status: QueueStatus) {
  try {
    const data: Prisma.QueueEntryUpdateInput = { status };
    if (status === QueueStatus.WITH_DOCTOR) data.calledAt = new Date();
    const terminal: QueueStatus[] = [QueueStatus.COMPLETED, QueueStatus.CANCELLED, QueueStatus.SKIPPED, QueueStatus.REFERRED];
    if (terminal.includes(status)) {
      data.completedAt = new Date();
    }

    const updated = await prisma.queueEntry.update({ where: { id: queueEntryId }, data });
    emitToAll('queue:updated', { queueEntryId: updated.id, patientId: updated.patientId, status: updated.status });
    return updated;
  } catch (error) {
    console.error('[queue.service] failed to transition queue status', error);
    return null;
  }
}

/**
 * Convenience wrapper for callers that only know the patientId (consultation,
 * lab, pharmacy controllers don't carry a queueEntryId) — finds that
 * patient's active (today, not completed/cancelled) queue entry and
 * transitions it. Silently no-ops if none exists (e.g. a consultation created
 * outside the reception-driven OP flow) so it never blocks the caller's
 * primary action.
 */
export async function transitionPatientQueueStatus(patientId: string, status: QueueStatus) {
  const now = new Date();
  const entry = await prisma.queueEntry.findFirst({
    where: {
      patientId,
      isDeleted: false,
      status: { in: ACTIVE_STATUSES },
      queuedAt: { gte: startOfDay(now), lt: startOfTomorrow(now) },
    },
    orderBy: { queuedAt: 'desc' },
  });
  if (!entry) return null;
  return transitionQueueStatus(entry.id, status);
}
