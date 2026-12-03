import { Request, Response } from 'express';
import { num } from '../utils/money';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { hasPermission } from '../rbac/permissions';
import { HttpError, isHttpError } from '../utils/http-error';
import { isNonNegativeNumber, isPositiveInteger, roundMoney, todayIST } from '../utils/validation';
import { nextPurchaseNumber } from '../services/sequence.service';

/**
 * Price and stock control
 * -----------------------------------------------------------------------------
 * Two things decide what a medicine sale is worth: its selling price and the
 * stock on hand. Neither may be changed as a side effect of an ordinary edit.
 *  - Prices change only for users holding `pricing:manage`.
 *  - Stock numbers change directly only for users holding `inventory:manage`.
 *    Everyone else moves stock through a purchase entry or a sale, both of
 *    which leave their own record.
 * The owner holds both through the wildcard; no other role has them by
 * default.
 */
const canManagePricing = (req: Request) => hasPermission(req.user?.permissions, 'pricing:manage');
const canManageStock = (req: Request) => hasPermission(req.user?.permissions, 'inventory:manage');

const parseExpiry = (value: unknown): Date | null => {
  if (typeof value !== 'string' && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Medicines (Phase 1)
export const addMedicine = async (req: Request, res: Response) => {
  try {
    const { name, purchasePrice, sellingPrice, stockQuantity, batchNumber, expiryDate, supplier } = req.body;

    // A new medicine fixes a selling price, so creating one is a pricing action.
    if (!canManagePricing(req)) {
      res.status(403).json({ error: 'Only a user allowed to manage prices can add a medicine', required: ['pricing:manage'] });
      return;
    }
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Medicine name is required' });
      return;
    }
    if (!isNonNegativeNumber(purchasePrice) || !isNonNegativeNumber(sellingPrice)) {
      res.status(400).json({ error: 'purchasePrice and sellingPrice must be numbers that are zero or more' });
      return;
    }
    if (typeof stockQuantity !== 'number' || !Number.isInteger(stockQuantity) || stockQuantity < 0) {
      res.status(400).json({ error: 'stockQuantity must be a whole number that is zero or more' });
      return;
    }
    if (stockQuantity > 0 && !canManageStock(req)) {
      res.status(403).json({ error: 'Opening stock must be entered through a purchase entry', required: ['inventory:manage'] });
      return;
    }
    if (typeof batchNumber !== 'string' || !batchNumber.trim()) {
      res.status(400).json({ error: 'batchNumber is required' });
      return;
    }
    const expiry = parseExpiry(expiryDate);
    if (!expiry) {
      res.status(400).json({ error: 'expiryDate must be a valid date' });
      return;
    }

    // Auto-generate medicine code
    const count = await prisma.medicine.count();
    const medicineCode = `MED-${String(count + 1).padStart(3, '0')}`;

    const medicine = await prisma.medicine.create({
      data: {
        medicineCode,
        name: name.trim(),
        purchasePrice,
        sellingPrice,
        stockQuantity,
        batchNumber: batchNumber.trim(),
        expiryDate: expiry,
        supplier,
        hospitalId: req.user!.hospitalId
      }
    });
    
    await logAudit(req.user!.userId, 'CREATE_MEDICINE', 'INVENTORY', null, medicine, req.ip as string);
    res.status(201).json(medicine);
  } catch (error) {
    res.status(500).json({ error: 'Failed to add medicine' });
  }
};

// Kept as a flat array (no pagination wrapper) — pharmacy-web's advanced
// inventory screen and prescribing screens across role apps depend on
// iterating this directly.
export const getMedicines = async (req: Request, res: Response) => {
  try {
    const { status = 'active', category, search } = req.query;
    const where: Prisma.MedicineWhereInput = { hospitalId: req.user!.hospitalId };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;
    else where.isDeleted = false; // default, preserves original always-active behavior when status is omitted

    if (typeof category === 'string' && category) where.category = category;
    if (typeof search === 'string' && search.trim()) {
      where.name = { contains: search.trim(), mode: 'insensitive' };
    }

    const medicines = await prisma.medicine.findMany({ where });
    res.json(medicines);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch medicines' });
  }
};

// Paginated/filtered view for the Super Admin catalog screen.
export const listMedicinesDirectory = async (req: Request, res: Response) => {
  try {
    const { status = 'active', category, search, page = '1', pageSize = '20' } = req.query;
    const where: Prisma.MedicineWhereInput = { hospitalId: req.user!.hospitalId };

    if (status === 'active') where.isDeleted = false;
    else if (status === 'inactive') where.isDeleted = true;

    if (typeof category === 'string' && category) where.category = category;
    if (typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { medicineCode: { contains: q, mode: 'insensitive' } },
        { batchNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const sizeNum = Math.min(100, Math.max(1, parseInt(String(pageSize), 10) || 20));

    const [data, total] = await Promise.all([
      prisma.medicine.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
        include: { supplierRel: { select: { id: true, supplierName: true } } },
      }),
      prisma.medicine.count({ where }),
    ]);

    res.json({ data, total, page: pageNum, pageSize: sizeNum });
  } catch (error) {
    console.error('[medicine.directory] error', error);
    res.status(500).json({ error: 'Failed to load medicines' });
  }
};

export const updateMedicine = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.medicine.findUnique({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Medicine not found' });
      return;
    }

    const { name, category, manufacturer, purchasePrice, sellingPrice, stockQuantity, reorderLevel, batchNumber, expiryDate, supplierId } =
      req.body;

    // Edit forms send every field back, so only a value that actually differs
    // from what is stored counts as a price or stock change.
    const priceChanged =
      (purchasePrice !== undefined && Number(purchasePrice) !== num(existing.purchasePrice)) ||
      (sellingPrice !== undefined && Number(sellingPrice) !== num(existing.sellingPrice));
    const stockChanged = stockQuantity !== undefined && Number(stockQuantity) !== existing.stockQuantity;

    if (priceChanged && !canManagePricing(req)) {
      res.status(403).json({ error: 'You are not allowed to change medicine prices', required: ['pricing:manage'] });
      return;
    }
    if (stockChanged && !canManageStock(req)) {
      res.status(403).json({
        error: 'Stock cannot be edited directly. Record a purchase, or ask the owner for a stock adjustment.',
        required: ['inventory:manage'],
      });
      return;
    }
    if (purchasePrice !== undefined && !isNonNegativeNumber(purchasePrice)) {
      res.status(400).json({ error: 'purchasePrice must be a number that is zero or more' });
      return;
    }
    if (sellingPrice !== undefined && !isNonNegativeNumber(sellingPrice)) {
      res.status(400).json({ error: 'sellingPrice must be a number that is zero or more' });
      return;
    }
    if (stockQuantity !== undefined && (typeof stockQuantity !== 'number' || !Number.isInteger(stockQuantity) || stockQuantity < 0)) {
      res.status(400).json({ error: 'stockQuantity must be a whole number that is zero or more' });
      return;
    }
    let expiry: Date | undefined;
    if (expiryDate !== undefined) {
      const parsed = parseExpiry(expiryDate);
      if (!parsed) {
        res.status(400).json({ error: 'expiryDate must be a valid date' });
        return;
      }
      expiry = parsed;
    }

    const updated = await prisma.medicine.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(category !== undefined && { category: category || null }),
        ...(manufacturer !== undefined && { manufacturer: manufacturer || null }),
        ...(purchasePrice !== undefined && { purchasePrice }),
        ...(sellingPrice !== undefined && { sellingPrice }),
        ...(stockQuantity !== undefined && { stockQuantity }),
        ...(reorderLevel !== undefined && { reorderLevel }),
        ...(batchNumber !== undefined && { batchNumber }),
        ...(expiry !== undefined && { expiryDate: expiry }),
        ...(supplierId !== undefined && { supplierId: supplierId || null }),
      },
    });

    await logAudit(req.user!.userId, 'UPDATE_MEDICINE', 'INVENTORY', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[medicine.update] error', error);
    res.status(500).json({ error: 'Failed to update medicine' });
  }
};

export const deactivateMedicine = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.medicine.findUnique({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Medicine not found' });
      return;
    }

    const updated = await prisma.medicine.update({ where: { id }, data: { isDeleted: true, status: 'INACTIVE' } });

    await logAudit(req.user!.userId, 'DEACTIVATE_MEDICINE', 'INVENTORY', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[medicine.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate medicine' });
  }
};

export const reactivateMedicine = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.medicine.findUnique({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!existing) {
      res.status(404).json({ error: 'Medicine not found' });
      return;
    }

    const updated = await prisma.medicine.update({ where: { id }, data: { isDeleted: false, status: 'ACTIVE' } });

    await logAudit(req.user!.userId, 'REACTIVATE_MEDICINE', 'INVENTORY', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[medicine.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate medicine' });
  }
};

export const updateMedicinePrice = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { sellingPrice } = req.body;

    if (!isNonNegativeNumber(sellingPrice)) {
      res.status(400).json({ error: 'sellingPrice must be a number that is zero or more' });
      return;
    }

    const oldMedicine = await prisma.medicine.findUnique({ where: { id, hospitalId: req.user!.hospitalId } });
    if (!oldMedicine) {
      res.status(404).json({ error: 'Medicine not found' });
      return;
    }
    
    const medicine = await prisma.medicine.update({
      where: { id },
      data: { sellingPrice }
    });
    
    await logAudit(req.user!.userId, 'UPDATE_MEDICINE_PRICE', 'INVENTORY', { sellingPrice: oldMedicine.sellingPrice }, { sellingPrice }, req.ip as string);
    
    res.json(medicine);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update medicine price' });
  }
};

// Suppliers
export const addSupplier = async (req: Request, res: Response) => {
  try {
    const { supplierName, contactPerson, mobile, email, address, gstNumber } = req.body;
    const supplier = await prisma.supplier.create({
      data: { hospitalId: req.user!.hospitalId, supplierName, contactPerson, mobile, email, address, gstNumber }
    });
    await logAudit(req.user!.userId, 'ADD_SUPPLIER', 'INVENTORY', null, supplier, req.ip as string);
    res.status(201).json(supplier);
  } catch (error) {
    res.status(500).json({ error: 'Failed to add supplier' });
  }
};

export const getSuppliers = async (req: Request, res: Response) => {
  try {
    const suppliers = await prisma.supplier.findMany({ where: { isDeleted: false } });
    res.json(suppliers);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
};

// Purchases
export const addPurchase = async (req: Request, res: Response) => {
  try {
    const { supplierId, invoiceNumber, invoiceDate, items } = req.body;
    const hospitalId = req.user!.hospitalId;

    if (typeof supplierId !== 'string' || !supplierId) {
      res.status(400).json({ error: 'supplierId is required' });
      return;
    }
    if (typeof invoiceNumber !== 'string' || !invoiceNumber.trim()) {
      res.status(400).json({ error: 'invoiceNumber is required' });
      return;
    }
    const parsedInvoiceDate = parseExpiry(invoiceDate);
    if (!parsedInvoiceDate) {
      res.status(400).json({ error: 'invoiceDate must be a valid date' });
      return;
    }
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one purchase item is required' });
      return;
    }
    for (const item of items) {
      if (!item || typeof item.medicineId !== 'string' || !isPositiveInteger(item.quantity) || !isNonNegativeNumber(item.purchasePrice)) {
        res.status(400).json({
          error: 'Every item needs a medicineId, a whole-number quantity above zero and a purchasePrice of zero or more',
        });
        return;
      }
    }

    const cleanInvoiceNumber = invoiceNumber.trim();

    const supplier = await prisma.supplier.findFirst({ where: { id: supplierId, hospitalId: req.user!.hospitalId, isDeleted: false } });
    if (!supplier) {
      res.status(404).json({ error: 'Supplier not found' });
      return;
    }


    const purchase = await prisma.$transaction(async (tx) => {
      // The same supplier invoice entered twice would add its stock twice.
      const duplicate = await tx.purchase.findFirst({
        where: { supplierId, invoiceNumber: cleanInvoiceNumber, isDeleted: false },
        select: { purchaseNumber: true },
      });
      if (duplicate) {
        throw new HttpError(409, `Invoice ${cleanInvoiceNumber} from this supplier is already recorded as ${duplicate.purchaseNumber}`, 'DUPLICATE_INVOICE');
      }

      // Create Purchase record
      const pur = await tx.purchase.create({
        data: {
          purchaseNumber: await nextPurchaseNumber(tx, req.user!.hospitalId, todayIST().slice(0, 4)),
          supplierId,
          invoiceNumber: cleanInvoiceNumber,
          invoiceDate: parsedInvoiceDate,
          totalAmount: 0 // Will update
        }
      });

      let totalAmount = 0;

      for (const item of items) {
        totalAmount += item.purchasePrice * item.quantity;

        await tx.purchaseItem.create({
          data: {
            purchaseId: pur.id,
            medicineId: item.medicineId,
            quantity: item.quantity,
            purchasePrice: item.purchasePrice
          }
        });

        // Update Stock. Scoped to this hospital so a purchase can never
        // raise the stock of another hospital's medicine.
        const stockUpdate = await tx.medicine.updateMany({
          where: { id: item.medicineId, hospitalId, isDeleted: false },
          data: { stockQuantity: { increment: item.quantity } }
        });
        if (stockUpdate.count !== 1) {
          throw new HttpError(404, `Medicine ${item.medicineId} was not found`);
        }
      }

      totalAmount = roundMoney(totalAmount);

      const updatedPur = await tx.purchase.update({
        where: { id: pur.id },
        data: { totalAmount }
      });

      // Automatically record expense transaction
      const txn = await tx.transaction.count();
      await tx.transaction.create({
        data: {
          transactionNumber: `TXN-${String(txn + 1).padStart(6, '0')}`,
          category: 'Purchase Expense',
          amount: totalAmount,
          paymentMode: 'Bank Transfer',
          sourceModule: 'INVENTORY'
        }
      });

      return updatedPur;
    });

    await logAudit(req.user!.userId, 'ADD_PURCHASE', 'INVENTORY', null, purchase, req.ip as string);

    res.status(201).json(purchase);
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[inventory.addPurchase] error', error);
    res.status(500).json({ error: 'Failed to add purchase' });
  }
};

// Stock Adjustments
export const adjustStock = async (req: Request, res: Response) => {
  try {
    const { medicineId, quantity, adjustmentType, reason } = req.body;
    const hospitalId = req.user!.hospitalId;
    // Quantity can be negative (Damaged/Lost) or positive (Correction)

    if (typeof medicineId !== 'string' || !medicineId) {
      res.status(400).json({ error: 'medicineId is required' });
      return;
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity === 0) {
      res.status(400).json({ error: 'quantity must be a whole number other than zero' });
      return;
    }
    if (typeof adjustmentType !== 'string' || !adjustmentType.trim()) {
      res.status(400).json({ error: 'adjustmentType is required' });
      return;
    }
    if (typeof reason !== 'string' || !reason.trim()) {
      res.status(400).json({ error: 'A reason is required for every stock adjustment' });
      return;
    }

    const adjustment = await prisma.$transaction(async (tx) => {
      // The stock change is conditional so a reduction can never take the
      // count below zero, even with two requests at the same moment.
      const stockUpdate = await tx.medicine.updateMany({
        where: {
          id: medicineId,
          hospitalId,
          ...(quantity < 0 ? { stockQuantity: { gte: -quantity } } : {}),
        },
        data: { stockQuantity: { increment: quantity } }
      });
      if (stockUpdate.count !== 1) {
        const exists = await tx.medicine.findFirst({ where: { id: medicineId, hospitalId }, select: { stockQuantity: true } });
        if (!exists) throw new HttpError(404, 'Medicine not found');
        throw new HttpError(400, `Cannot remove ${-quantity}; only ${exists.stockQuantity} in stock`, 'INSUFFICIENT_STOCK');
      }

      return tx.stockAdjustment.create({
        data: {
          medicineId,
          quantity,
          adjustmentType: adjustmentType.trim(),
          reason: reason.trim(),
          approvedBy: req.user!.userId
        }
      });
    });

    await logAudit(req.user!.userId, 'ADJUST_STOCK', 'INVENTORY', null, adjustment, req.ip as string);

    res.status(201).json(adjustment);
  } catch (error) {
    if (isHttpError(error)) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('[inventory.adjustStock] error', error);
    res.status(500).json({ error: 'Failed to adjust stock' });
  }
};
