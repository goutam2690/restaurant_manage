import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { parseRange } from '../utils/dates.js';
import { getPagination, paged } from '../utils/pagination.js';
import { resolveBranchId } from '../middleware/auth.js';
import { storeImage } from '../services/upload.service.js';
import { adminDashboard, buildReport, managerDashboard, reportToPdf, reportToXlsx } from '../services/report.service.js';

export const uploadImage = async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No image provided');
  const folder = ['menu', 'categories', 'restaurant'].includes(req.body.folder) ? req.body.folder : 'misc';
  const data = await storeImage(req.file, folder);
  res.status(201).json({ success: true, data });
};

export const getAdminDashboard = async (req, res) => {
  const { from, to, branchId } = req.valid.query;
  const range = parseRange(from, to, 30);
  res.json({ success: true, data: await adminDashboard({ branchId, ...range }) });
};

export const getManagerDashboard = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  if (!branchId) throw ApiError.badRequest('Select a branch');
  res.json({ success: true, data: await managerDashboard(branchId) });
};

export const getReport = async (req, res) => {
  const { from, to, branchId, type = 'daily', format = 'json' } = req.valid.query;
  const range = parseRange(from, to, 30);
  const report = await buildReport(type, { branchId, ...range });
  if (format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="dineflow-${type}-report.xlsx"`);
    return res.send(await reportToXlsx(report, range));
  }
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="dineflow-${type}-report.pdf"`);
    return res.send(await reportToPdf(report, range));
  }
  res.json({ success: true, data: { ...report, from: range.start, to: range.end } });
};

export const listNotifications = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const where = branchId ? { branchId } : {};
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.notification.count({ where: { ...where, isRead: false } }),
  ]);
  res.json({ success: true, data: { items, unread } });
};

export const markNotificationsRead = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : null;
  await prisma.notification.updateMany({
    where: { ...(branchId ? { branchId } : {}), ...(ids ? { id: { in: ids } } : {}), isRead: false },
    data: { isRead: true },
  });
  res.json({ success: true });
};

export const listAuditLogs = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 30, max: 100 });
  const where = {};
  if (req.query.entity) where.entity = String(req.query.entity);
  if (req.query.userId) where.userId = Number(req.query.userId);
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.auditLog.count({ where }),
  ]);
  res.json({ success: true, data: paged(items, total, { page, limit }) });
};
