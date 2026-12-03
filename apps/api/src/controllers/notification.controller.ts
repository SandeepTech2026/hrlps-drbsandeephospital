import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';

/* ---------------------------------- Templates ------------------------------------ */

export const listTemplates = async (req: Request, res: Response) => {
  try {
    const { status = 'active', channel, search } = req.query;
    const where: Prisma.NotificationTemplateWhereInput = {};

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;

    if (typeof channel === 'string' && channel) where.channel = channel;
    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [{ name: { contains: q, mode: 'insensitive' } }, { key: { contains: q, mode: 'insensitive' } }];
    }

    const templates = await prisma.notificationTemplate.findMany({ where, orderBy: { name: 'asc' } });
    res.json(templates);
  } catch (error) {
    console.error('[notification.templates.list] error', error);
    res.status(500).json({ error: 'Failed to load templates' });
  }
};

export const createTemplate = async (req: Request, res: Response) => {
  try {
    const { name, key, channel, subject, body } = req.body;
    if (!name || !key || !channel || !body) {
      res.status(400).json({ error: 'name, key, channel and body are required' });
      return;
    }

    const existing = await prisma.notificationTemplate.findUnique({ where: { key } });
    if (existing) {
      res.status(400).json({ error: 'Template key already exists' });
      return;
    }

    const created = await prisma.notificationTemplate.create({
      data: { name, key, channel, subject: subject || null, body },
    });

    await logAudit(req.user!.userId, 'CREATE_NOTIFICATION_TEMPLATE', 'NOTIFICATIONS', null, created, req.ip);

    res.status(201).json(created);
  } catch (error) {
    console.error('[notification.templates.create] error', error);
    res.status(500).json({ error: 'Failed to create template' });
  }
};

export const updateTemplate = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.notificationTemplate.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    const { name, key, channel, subject, body } = req.body;

    if (key && key !== existing.key) {
      const keyTaken = await prisma.notificationTemplate.findUnique({ where: { key } });
      if (keyTaken) {
        res.status(400).json({ error: 'Template key already exists' });
        return;
      }
    }

    const updated = await prisma.notificationTemplate.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(key !== undefined && { key }),
        ...(channel !== undefined && { channel }),
        ...(subject !== undefined && { subject: subject || null }),
        ...(body !== undefined && { body }),
      },
    });

    await logAudit(req.user!.userId, 'UPDATE_NOTIFICATION_TEMPLATE', 'NOTIFICATIONS', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[notification.templates.update] error', error);
    res.status(500).json({ error: 'Failed to update template' });
  }
};

export const deactivateTemplate = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.notificationTemplate.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    const updated = await prisma.notificationTemplate.update({ where: { id }, data: { isDeleted: true, isActive: false } });

    await logAudit(req.user!.userId, 'DEACTIVATE_NOTIFICATION_TEMPLATE', 'NOTIFICATIONS', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[notification.templates.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate template' });
  }
};

export const reactivateTemplate = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.notificationTemplate.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    const updated = await prisma.notificationTemplate.update({ where: { id }, data: { isDeleted: false, isActive: true } });

    await logAudit(req.user!.userId, 'REACTIVATE_NOTIFICATION_TEMPLATE', 'NOTIFICATIONS', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[notification.templates.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate template' });
  }
};

/* ------------------------------------ Logs (read-only) ---------------------------- */

export const listNotificationLogs = async (req: Request, res: Response) => {
  try {
    const { channel, status, search, page = '1', pageSize = '20' } = req.query;
    const where: Prisma.NotificationLogWhereInput = { isDeleted: false };

    if (typeof channel === 'string' && channel) where.channel = channel;
    if (typeof status === 'string' && status) where.status = status;
    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { message: { contains: q, mode: 'insensitive' } },
        { patient: { firstName: { contains: q, mode: 'insensitive' } } },
        { patient: { lastName: { contains: q, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const sizeNum = Math.min(100, Math.max(1, parseInt(String(pageSize), 10) || 20));

    const [data, total] = await Promise.all([
      prisma.notificationLog.findMany({
        where,
        include: { patient: { select: { id: true, patientCode: true, firstName: true, lastName: true } } },
        orderBy: { sentAt: 'desc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
      }),
      prisma.notificationLog.count({ where }),
    ]);

    res.json({ data, total, page: pageNum, pageSize: sizeNum });
  } catch (error) {
    console.error('[notification.logs.list] error', error);
    res.status(500).json({ error: 'Failed to load notification logs' });
  }
};
