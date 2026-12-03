import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';

/**
 * Audit Log viewer. Read-only by design — audit entries are an immutable
 * record written by logAudit() from every mutating controller across the
 * app; nothing here creates, edits or deletes them.
 */

function buildWhere(req: Request): Prisma.AuditLogWhereInput {
  const { module, action, search, from, to } = req.query;
  // The owner sees the log of their own hospital only.
  const where: Prisma.AuditLogWhereInput = { isDeleted: false, hospitalId: req.user!.hospitalId };

  if (typeof module === 'string' && module) where.module = module;
  if (typeof action === 'string' && action) where.action = { contains: action, mode: 'insensitive' };
  if (typeof from === 'string' && from) where.timestamp = { ...(where.timestamp as object), gte: new Date(from) };
  if (typeof to === 'string' && to) where.timestamp = { ...(where.timestamp as object), lte: new Date(to) };

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim();
    where.OR = [
      { action: { contains: q, mode: 'insensitive' } },
      { module: { contains: q, mode: 'insensitive' } },
      { ipAddress: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  return where;
}

export const listAuditLogs = async (req: Request, res: Response) => {
  try {
    const where = buildWhere(req);
    const { page = '1', pageSize = '25' } = req.query;

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const sizeNum = Math.min(200, Math.max(1, parseInt(String(pageSize), 10) || 25));

    const [data, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { id: true, username: true, role: true } } },
        orderBy: { timestamp: 'desc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ data, total, page: pageNum, pageSize: sizeNum });
  } catch (error) {
    console.error('[audit.list] error', error);
    res.status(500).json({ error: 'Failed to load audit logs' });
  }
};

/** Distinct modules/actions currently in the log, for populating filter dropdowns. */
export const getAuditFacets = async (req: Request, res: Response) => {
  try {
    const [modules, actions] = await Promise.all([
      prisma.auditLog.findMany({ where: { isDeleted: false, hospitalId: req.user!.hospitalId }, select: { module: true }, distinct: ['module'], orderBy: { module: 'asc' } }),
      prisma.auditLog.findMany({ where: { isDeleted: false, hospitalId: req.user!.hospitalId }, select: { action: true }, distinct: ['action'], orderBy: { action: 'asc' } }),
    ]);
    res.json({ modules: modules.map((m) => m.module), actions: actions.map((a) => a.action) });
  } catch (error) {
    console.error('[audit.facets] error', error);
    res.status(500).json({ error: 'Failed to load audit filter options' });
  }
};

const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const exportAuditLogsCsv = async (req: Request, res: Response) => {
  try {
    const where = buildWhere(req);

    const logs = await prisma.auditLog.findMany({
      where,
      include: { user: { select: { username: true, role: true } } },
      orderBy: { timestamp: 'desc' },
      take: 5000, // safety cap for a single export
    });

    const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Module', 'IP Address', 'Old Value', 'New Value'];
    const rows = logs.map((l) =>
      [
        l.timestamp.toISOString(),
        l.user?.username ?? 'System',
        l.user?.role ?? '',
        l.action,
        l.module,
        l.ipAddress ?? '',
        l.oldValue ?? '',
        l.newValue ?? '',
      ]
        .map(csvEscape)
        .join(',')
    );

    const csv = [header.map(csvEscape).join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('[audit.export] error', error);
    res.status(500).json({ error: 'Failed to export audit logs' });
  }
};
