import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { resolveBranchId, assertBranchAccess } from '../middleware/auth.js';
import { emitToBranchStaff, emitToSession } from '../sockets/index.js';
import { notifyBranch } from '../services/notification.service.js';

const LABELS = {
  CALL_WAITER: 'Call waiter',
  WATER: 'Water',
  EXTRA_PLATES: 'Extra plates',
  CUTLERY: 'Cutlery',
  BILL: 'Bill',
  ASSISTANCE: 'Assistance',
};

const include = { table: { select: { id: true, tableNumber: true } }, handledBy: { select: { id: true, name: true } } };

const forCustomer = (r) => ({ id: r.id, type: r.type, label: LABELS[r.type], status: r.status, note: r.note, createdAt: r.createdAt, updatedAt: r.updatedAt });

export const createRequest = async (req, res) => {
  const { type, note } = req.valid.body;
  const c = req.customer;
  // Avoid duplicates: an open request of the same type is returned instead of creating another.
  const open = await prisma.serviceRequest.findFirst({
    where: { tableSessionId: c.sessionId, type, status: { in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] } },
    include,
  });
  if (open) return res.json({ success: true, data: forCustomer(open), duplicate: true });

  const request = await prisma.serviceRequest.create({
    data: { branchId: c.branchId, tableId: c.tableId, tableSessionId: c.sessionId, type, note: note || null },
    include,
  });
  emitToBranchStaff(c.branchId, 'service_request_created', request);
  await notifyBranch(c.branchId, {
    type: 'SERVICE_REQUEST',
    title: `${LABELS[type]} · Table ${request.table.tableNumber}`,
    message: note || `Table ${request.table.tableNumber} requested: ${LABELS[type]}`,
    data: { serviceRequestId: request.id },
  });
  res.status(201).json({ success: true, data: forCustomer(request) });
};

export const myRequests = async (req, res) => {
  const data = await prisma.serviceRequest.findMany({ where: { tableSessionId: req.customer.sessionId }, orderBy: { createdAt: 'desc' }, take: 20 });
  res.json({ success: true, data: data.map(forCustomer) });
};

export const listRequests = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const status = req.query.status ? String(req.query.status).split(',') : ['PENDING', 'ACCEPTED', 'IN_PROGRESS'];
  const data = await prisma.serviceRequest.findMany({
    where: { ...(branchId ? { branchId } : {}), ...(req.query.status === 'ALL' ? {} : { status: { in: status } }) },
    include,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  res.json({ success: true, data });
};

const ORDER = ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED'];

export const updateRequestStatus = async (req, res) => {
  const { id } = req.valid.params;
  const { status } = req.valid.body;
  const existing = await prisma.serviceRequest.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Service request not found');
  assertBranchAccess(req, existing.branchId);
  if (existing.status === 'COMPLETED') throw ApiError.badRequest('This request is already completed');
  if (ORDER.indexOf(status) < ORDER.indexOf(existing.status)) throw ApiError.badRequest('Requests cannot move backwards');

  const now = new Date();
  const data = await prisma.serviceRequest.update({
    where: { id },
    data: {
      status,
      handledById: req.user.id,
      ...(status === 'ACCEPTED' && !existing.acceptedAt ? { acceptedAt: now } : {}),
      ...(status === 'COMPLETED' ? { completedAt: now } : {}),
    },
    include,
  });
  emitToBranchStaff(data.branchId, 'service_request_updated', data);
  emitToSession(data.tableSessionId, 'service_request_updated', forCustomer(data));
  res.json({ success: true, data });
};
