import { Request, Response } from 'express';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';

// Rooms
export const createRoom = async (req: Request, res: Response) => {
  try {
    const { roomNumber, roomType, dailyCharge, floorNumber } = req.body;
    const room = await prisma.room.create({
      data: { roomNumber, roomType, dailyCharge, floorNumber }
    });
    await logAudit(req.user!.userId, 'CREATE_ROOM', 'FACILITIES', null, room, req.ip as string);
    res.status(201).json(room);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create room' });
  }
};

export const getRooms = async (req: Request, res: Response) => {
  try {
    const rooms = await prisma.room.findMany({ where: { isDeleted: false }, include: { beds: { where: { isDeleted: false } } } });
    res.json(rooms);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch rooms' });
  }
};

// Beds
export const createBed = async (req: Request, res: Response) => {
  try {
    const { bedNumber, roomId, bedType, dailyCharge } = req.body;
    const bed = await prisma.bed.create({
      data: { bedNumber, roomId, bedType, dailyCharge }
    });
    await logAudit(req.user!.userId, 'CREATE_BED', 'FACILITIES', null, bed, req.ip as string);
    res.status(201).json(bed);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create bed' });
  }
};

export const getBeds = async (req: Request, res: Response) => {
  try {
    const beds = await prisma.bed.findMany({ where: { isDeleted: false }, include: { room: true } });
    res.json(beds);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch beds' });
  }
};
