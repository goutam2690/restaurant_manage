import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paged } from '../utils/pagination.js';
import { parseRange } from '../utils/dates.js';
import { resolveBranchId, assertBranchAccess } from '../middleware/auth.js';
import { priceCart } from '../services/pricing.service.js';
import { ORDER_INCLUDE, changeOrderStatus, collectCash, createOrder, serializeForCustomer } from '../services/order.service.js';
import { invoicePdf } from '../services/invoice.service.js';
import { audit } from '../services/audit.service.js';

export const quote = async (req, res) => {
  const pricing = await priceCart(req.customer.restaurantId, req.valid.body.items, { couponCode: req.valid.body.couponCode });
  const { totalPaise, ...data } = pricing;
  res.json({ success: true, data });
};

export const placeOrder = async (req, res) => {
  const { order, duplicate } = await createOrder(req.customer, req.valid.body);
  res.status(duplicate ? 200 : 201).json({ success: true, data: serializeForCustomer(order), duplicate });
};

export const listOrders = async (req, res) => {
  const q = req.valid.query;
  const branchId = resolveBranchId(req, q.branchId);
  const { page, limit, skip } = getPagination(q);
  const where = {};
  if (branchId) where.branchId = branchId;
  if (q.status) where.status = { in: q.status.split(',').map((s) => s.trim().toUpperCase()) };
  else if (!q.includePending) where.status = { not: 'PAYMENT_PENDING' };
  if (q.paymentStatus) where.paymentStatus = q.paymentStatus;
  if (q.paymentMethod) where.paymentMethod = q.paymentMethod;
  if (q.tableId) where.tableId = q.tableId;
  if (q.managerId) where.acceptedById = q.managerId;
  if (q.search) where.OR = [{ orderNumber: { contains: q.search } }, { customerName: { contains: q.search } }, { customerPhone: { contains: q.search } }];
  if (q.from || q.to) {
    const { start, end } = parseRange(q.from, q.to);
    where.createdAt = { gte: start, lte: end };
  }

  const [items, total] = await Promise.all([
    prisma.order.findMany({ where, include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.order.count({ where }),
  ]);
  res.json({ success: true, data: paged(items, total, { page, limit }) });
};

/** Orders of the customer's current table session. */
export const myOrders = async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { tableSessionId: req.customer.sessionId },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: orders.map(serializeForCustomer) });
};

const findOrderForRequester = async (req, idParam) => {
  const isNumeric = /^\d+$/.test(idParam);
  if (req.user) {
    const order = await prisma.order.findUnique({ where: isNumeric ? { id: Number(idParam) } : { publicId: idParam }, include: ORDER_INCLUDE });
    if (!order) throw ApiError.notFound('Order not found');
    assertBranchAccess(req, order.branchId);
    return order;
  }
  // Customers may only see orders that belong to their own table session.
  const order = await prisma.order.findUnique({ where: { publicId: idParam }, include: ORDER_INCLUDE });
  if (!order || order.tableSessionId !== req.customer.sessionId) throw ApiError.notFound('Order not found');
  return order;
};

export const getOrder = async (req, res) => {
  const order = await findOrderForRequester(req, req.params.id);
  res.json({ success: true, data: req.user ? order : serializeForCustomer(order) });
};

export const getInvoice = async (req, res) => {
  const order = await findOrderForRequester(req, req.params.id);
  if (order.status === 'PAYMENT_PENDING') throw ApiError.badRequest('Invoice is available once the order is placed');
  const restaurant = await prisma.restaurant.findUnique({ where: { id: order.restaurantId } });
  const pdf = await invoicePdf(order, restaurant);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-${order.orderNumber}.pdf"`);
  res.send(pdf);
};

export const updateStatus = async (req, res) => {
  const { status, reason } = req.valid.body;
  const order = await changeOrderStatus(req.user, req.valid.params.id, status, { reason });
  await audit(req, `ORDER_${status}`, 'Order', order.id, reason ? { reason } : undefined);
  res.json({ success: true, data: order });
};

export const cancelOrder = async (req, res) => {
  const order = await changeOrderStatus(req.user, req.valid.params.id, 'CANCELLED', { reason: req.valid.body.reason });
  await audit(req, 'ORDER_CANCELLED', 'Order', order.id, { reason: req.valid.body.reason });
  res.json({ success: true, data: order });
};

export const collectCashPayment = async (req, res) => {
  const result = await collectCash(req.user, req.valid.params.id, req.valid.body);
  await audit(req, 'CASH_COLLECTED', 'Order', req.valid.params.id, req.valid.body);
  res.json({ success: true, data: result.order });
};

export const tableOrders = async (req, res) => {
  const tableId = Number(req.params.tableId);
  const table = await prisma.restaurantTable.findUnique({ where: { id: tableId } });
  if (!table) throw ApiError.notFound('Table not found');
  assertBranchAccess(req, table.branchId);
  const orders = await prisma.order.findMany({
    where: { tableId, status: { not: 'PAYMENT_PENDING' } },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: Math.min(Number(req.query.limit) || 30, 100),
  });
  res.json({ success: true, data: orders });
};
