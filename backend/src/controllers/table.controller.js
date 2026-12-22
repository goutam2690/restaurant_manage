import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { assertBranchAccess, resolveBranchId } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';
import { getActiveToken, issueTableToken, qrDataUrl, qrPng, tableMenuUrl, tablesQrPdf } from '../services/qr.service.js';
import { emitToBranchStaff } from '../sockets/index.js';
import { ACTIVE_STATUSES } from '../services/order.service.js';

const withQr = (t) => {
  const token = t.tokens?.[0];
  const { tokens, ...rest } = t;
  return { ...rest, qr: token ? { id: token.id, isActive: token.isActive, url: tableMenuUrl(token.token), createdAt: token.createdAt } : null };
};

const tableInclude = {
  branch: { select: { id: true, name: true, restaurantId: true } },
  tokens: { orderBy: { createdAt: 'desc' }, take: 1 },
};

export const listTables = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const tables = await prisma.restaurantTable.findMany({
    where: { ...(branchId ? { branchId } : {}) },
    include: {
      ...tableInclude,
      orders: {
        where: { status: { in: ACTIVE_STATUSES } },
        select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalAmount: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      },
      serviceRequests: { where: { status: { in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] } }, select: { id: true, type: true, status: true } },
    },
    orderBy: [{ branchId: 'asc' }, { tableNumber: 'asc' }],
  });
  res.json({ success: true, data: tables.map(withQr) });
};

export const createTable = async (req, res) => {
  const body = req.valid.body;
  const table = await prisma.$transaction(async (tx) => {
    const t = await tx.restaurantTable.create({ data: body });
    await issueTableToken(t.id, tx);
    return tx.restaurantTable.findUnique({ where: { id: t.id }, include: tableInclude });
  });
  await audit(req, 'CREATE', 'RestaurantTable', table.id, { tableNumber: table.tableNumber });
  res.status(201).json({ success: true, data: withQr(table) });
};

export const updateTable = async (req, res) => {
  const { id } = req.valid.params;
  const { branchId, ...rest } = req.valid.body;
  const table = await prisma.restaurantTable.update({ where: { id }, data: rest, include: tableInclude });
  await audit(req, 'UPDATE', 'RestaurantTable', id, rest);
  emitToBranchStaff(table.branchId, 'table_updated', withQr(table));
  res.json({ success: true, data: withQr(table) });
};

export const deleteTable = async (req, res) => {
  const { id } = req.valid.params;
  const orders = await prisma.order.count({ where: { tableId: id } });
  if (orders) throw ApiError.conflict('This table has order history. Deactivate it instead of deleting.');
  await prisma.restaurantTable.delete({ where: { id } });
  await audit(req, 'DELETE', 'RestaurantTable', id);
  res.json({ success: true, message: 'Table deleted' });
};

/** Managers and admins update table occupancy (e.g. mark available after cleaning). */
export const updateTableStatus = async (req, res) => {
  const { id } = req.valid.params;
  const { status } = req.valid.body;
  const existing = await prisma.restaurantTable.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Table not found');
  assertBranchAccess(req, existing.branchId);

  if (status === 'AVAILABLE') {
    const active = await prisma.order.count({ where: { tableId: id, status: { in: ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'] } } });
    if (active) throw ApiError.conflict('This table still has orders in progress');
  }
  const table = await prisma.$transaction(async (tx) => {
    // Freeing a table ends the previous guests' sessions; new guests must scan again.
    if (status === 'AVAILABLE' || status === 'NEEDS_CLEANING') {
      await tx.tableSession.updateMany({ where: { tableId: id, status: 'ACTIVE' }, data: { status: 'CLOSED', closedAt: new Date() } });
    }
    return tx.restaurantTable.update({ where: { id }, data: { status }, include: tableInclude });
  });
  await audit(req, 'UPDATE_STATUS', 'RestaurantTable', id, { status });
  emitToBranchStaff(table.branchId, 'table_updated', withQr(table));
  res.json({ success: true, data: withQr(table) });
};

export const regenerateQr = async (req, res) => {
  const { id } = req.valid.params;
  await prisma.$transaction((tx) => issueTableToken(id, tx));
  const table = await prisma.restaurantTable.findUnique({ where: { id }, include: tableInclude });
  if (!table) throw ApiError.notFound('Table not found');
  await audit(req, 'REGENERATE_QR', 'RestaurantTable', id);
  res.json({ success: true, data: withQr(table) });
};

export const setQrStatus = async (req, res) => {
  const { id } = req.valid.params;
  const { isActive } = req.valid.body;
  const latest = await prisma.tableToken.findFirst({ where: { tableId: id }, orderBy: { createdAt: 'desc' } });
  if (!latest) throw ApiError.notFound('No QR code for this table. Generate one first.');
  await prisma.tableToken.update({ where: { id: latest.id }, data: { isActive, revokedAt: isActive ? null : new Date() } });
  const table = await prisma.restaurantTable.findUnique({ where: { id }, include: tableInclude });
  await audit(req, isActive ? 'ACTIVATE_QR' : 'DEACTIVATE_QR', 'RestaurantTable', id);
  res.json({ success: true, data: withQr(table) });
};

export const getQr = async (req, res) => {
  const { id } = req.valid.params;
  const table = await prisma.restaurantTable.findUnique({ where: { id }, include: { branch: { include: { restaurant: true } } } });
  if (!table) throw ApiError.notFound('Table not found');
  assertBranchAccess(req, table.branchId);
  const token = await getActiveToken(id);
  if (!token) throw ApiError.notFound('This table has no active QR code');
  const url = tableMenuUrl(token.token);

  if (req.query.format === 'png') {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="table-${table.tableNumber}-qr.png"`);
    return res.send(await qrPng(url, 1000));
  }
  if (req.query.format === 'pdf') {
    const pdf = await tablesQrPdf([{ tableNumber: table.tableNumber, token: token.token }], table.branch.restaurant.name);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="table-${table.tableNumber}-qr.pdf"`);
    return res.send(pdf);
  }
  res.json({ success: true, data: { url, dataUrl: await qrDataUrl(url), tableNumber: table.tableNumber } });
};

export const allQrPdf = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const tables = await prisma.restaurantTable.findMany({
    where: { isActive: true, ...(branchId ? { branchId } : {}) },
    include: { tokens: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 }, branch: { include: { restaurant: true } } },
    orderBy: [{ branchId: 'asc' }, { tableNumber: 'asc' }],
  });
  const name = tables[0]?.branch.restaurant.name || 'DineFlow';
  const pdf = await tablesQrPdf(tables.map((t) => ({ tableNumber: t.tableNumber, token: t.tokens[0]?.token })), name);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="table-qr-codes.pdf"');
  res.send(pdf);
};
