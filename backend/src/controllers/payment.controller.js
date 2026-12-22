import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paged } from '../utils/pagination.js';
import { parseRange } from '../utils/dates.js';
import { resolveBranchId, assertBranchAccess } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';
import {
  completeMockPayment, createPaymentOrder, handleWebhook, paymentConfig, refundPayment, reportClientFailure, verifyPayment,
} from '../services/payment.service.js';

export const config = (_req, res) => res.json({ success: true, data: paymentConfig() });

export const createOrder = async (req, res) => {
  const data = await createPaymentOrder(req.customer, req.valid.body.orderId);
  res.json({ success: true, data });
};

export const verify = async (req, res) => {
  const data = await verifyPayment(req.customer, req.valid.body);
  res.json({ success: true, data, message: 'Payment verified' });
};

export const mockComplete = async (req, res) => {
  const { orderId, outcome, method } = req.valid.body;
  const data = await completeMockPayment(req.customer, orderId, { outcome, method });
  res.json({ success: true, data });
};

export const failure = async (req, res) => {
  const { orderId, reason, razorpay_payment_id } = req.valid.body;
  const data = await reportClientFailure(req.customer, orderId, { reason, razorpay_payment_id });
  res.json({ success: true, data });
};

/** Razorpay webhook – mounted with express.raw() so the signature can be checked on the exact bytes. */
export const webhook = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw ApiError.badRequest('Expected raw body');
  const result = await handleWebhook(req.body, req.headers['x-razorpay-signature'], req.headers['x-razorpay-event-id']);
  res.json({ success: true, ...result });
};

export const listPayments = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const { page, limit, skip } = getPagination(req.query);
  const where = { order: { ...(branchId ? { branchId } : {}) } };
  if (req.query.status) where.status = String(req.query.status);
  if (req.query.provider) where.provider = String(req.query.provider);
  if (req.query.search) {
    const s = String(req.query.search);
    where.OR = [{ razorpayPaymentId: { contains: s } }, { razorpayOrderId: { contains: s } }, { order: { orderNumber: { contains: s } } }];
  }
  if (req.query.from || req.query.to) {
    const { start, end } = parseRange(req.query.from, req.query.to);
    where.createdAt = { gte: start, lte: end };
  }
  const [items, total, summary] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: { order: { select: { id: true, orderNumber: true, status: true, paymentMethod: true, table: { select: { tableNumber: true } }, branch: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({ by: ['status'], where: { order: where.order, ...(where.createdAt ? { createdAt: where.createdAt } : {}) }, _count: true, _sum: { amount: true, refundedAmount: true } }),
  ]);
  const methods = await prisma.payment.groupBy({
    by: ['method'],
    where: { status: { in: ['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED'] }, order: where.order, ...(where.createdAt ? { createdAt: where.createdAt } : {}) },
    _count: true,
    _sum: { amount: true },
  });
  res.json({
    success: true,
    data: {
      ...paged(items, total, { page, limit }),
      summary: summary.map((s) => ({ status: s.status, count: s._count, amount: Number(s._sum.amount || 0), refunded: Number(s._sum.refundedAmount || 0) })),
      methods: methods.map((m) => ({ method: m.method || 'unknown', count: m._count, amount: Number(m._sum.amount || 0) })),
    },
  });
};

export const getPayment = async (req, res) => {
  const payment = await prisma.payment.findUnique({
    where: { id: req.valid.params.id },
    include: { transactions: { orderBy: { createdAt: 'desc' } }, order: { include: { table: true, branch: true } } },
  });
  if (!payment) throw ApiError.notFound('Payment not found');
  assertBranchAccess(req, payment.order.branchId);
  res.json({ success: true, data: payment });
};

export const refund = async (req, res) => {
  const data = await refundPayment(req.user, req.valid.params.id, req.valid.body);
  await audit(req, 'REFUND', 'Payment', req.valid.params.id, req.valid.body);
  res.json({ success: true, data, message: 'Refund initiated' });
};
