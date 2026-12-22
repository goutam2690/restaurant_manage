import { prisma, Prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { orderNumber, randomToken } from '../utils/tokens.js';
import { emitToBranchStaff, emitToKitchen, emitToSession } from '../sockets/index.js';
import { notifyBranch } from './notification.service.js';
import { priceCart } from './pricing.service.js';

export const ORDER_INCLUDE = {
  items: { include: { addons: true, kitchenTask: true }, orderBy: { id: 'asc' } },
  table: { select: { id: true, tableNumber: true, label: true } },
  branch: { select: { id: true, name: true, code: true } },
  payment: { include: { transactions: { orderBy: { createdAt: 'desc' } } } },
  acceptedBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
  coupon: { select: { id: true, code: true } },
};

/** Valid manual transitions. PAYMENT_PENDING → PLACED happens only through verified payment. */
export const TRANSITIONS = {
  PAYMENT_PENDING: ['CANCELLED'],
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED'],
  SERVED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

const CUSTOMER_EVENTS = {
  PLACED: 'order_placed',
  ACCEPTED: 'order_accepted',
  PREPARING: 'order_preparing',
  READY: 'order_ready',
  SERVED: 'order_served',
  COMPLETED: 'order_completed',
  CANCELLED: 'order_cancelled',
};

const TIMESTAMP_FIELD = {
  PLACED: 'placedAt',
  ACCEPTED: 'acceptedAt',
  PREPARING: 'preparingAt',
  READY: 'readyAt',
  SERVED: 'servedAt',
  COMPLETED: 'completedAt',
  CANCELLED: 'cancelledAt',
};

export const ACTIVE_STATUSES = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

/** The subset of an order a customer is allowed to see. */
export const serializeForCustomer = (order) => ({
  id: order.id,
  publicId: order.publicId,
  orderNumber: order.orderNumber,
  status: order.status,
  paymentStatus: order.paymentStatus,
  paymentMethod: order.paymentMethod,
  tableNumber: order.table?.tableNumber,
  branchName: order.branch?.name,
  customerName: order.customerName,
  notes: order.notes,
  items: (order.items || []).map((i) => ({
    id: i.id,
    itemName: i.itemName,
    isVeg: i.isVeg,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    lineTotal: i.lineTotal,
    specialInstructions: i.specialInstructions,
    addons: i.addons.map((a) => ({ type: a.type, groupName: a.groupName, name: a.name, price: a.price })),
    kitchenStatus: i.kitchenTask?.status ?? null,
  })),
  subtotal: order.subtotal,
  discountAmount: order.discountAmount,
  gstPercent: order.gstPercent,
  gstAmount: order.gstAmount,
  serviceChargePercent: order.serviceChargePercent,
  serviceChargeAmount: order.serviceChargeAmount,
  totalAmount: order.totalAmount,
  estimatedPrepMinutes: order.estimatedPrepMinutes,
  cancelReason: order.cancelReason,
  isRejected: order.isRejected,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
  placedAt: order.placedAt,
  acceptedAt: order.acceptedAt,
  preparingAt: order.preparingAt,
  readyAt: order.readyAt,
  servedAt: order.servedAt,
  completedAt: order.completedAt,
  cancelledAt: order.cancelledAt,
});

export const loadOrder = (id, db = prisma) => db.order.findUnique({ where: { id }, include: ORDER_INCLUDE });

/** Pushes an order change to the branch staff, kitchen (if relevant) and the owning customer. */
export const broadcastOrder = (order, staffEvent = 'order_updated') => {
  emitToBranchStaff(order.branchId, staffEvent, order);
  if (['ACCEPTED', 'PREPARING', 'READY', 'CANCELLED', 'SERVED'].includes(order.status) && order.acceptedAt) {
    emitToKitchen(order.branchId, 'kitchen_order_updated', order);
  }
  const customerPayload = serializeForCustomer(order);
  emitToSession(order.tableSessionId, 'order_status', customerPayload);
  const evt = CUSTOMER_EVENTS[order.status];
  if (evt) emitToSession(order.tableSessionId, evt, customerPayload);
};

/** Side effects that happen when an order becomes visible to the restaurant (PLACED). */
const applyPlacementEffects = async (tx, order) => {
  const items = await tx.orderItem.findMany({ where: { orderId: order.id }, select: { menuItemId: true, quantity: true } });
  for (const it of items) {
    if (!it.menuItemId) continue;
    await tx.menuItem.updateMany({
      where: { id: it.menuItemId, stockQuantity: { not: null } },
      data: { stockQuantity: { decrement: it.quantity } },
    });
  }
  await tx.menuItem.updateMany({ where: { stockQuantity: { lt: 0 } }, data: { stockQuantity: 0 } });
  if (order.couponId) await tx.coupon.update({ where: { id: order.couponId }, data: { usedCount: { increment: 1 } } });
  await tx.restaurantTable.updateMany({
    where: { id: order.tableId, status: { in: ['AVAILABLE', 'RESERVED'] } },
    data: { status: 'OCCUPIED' },
  });
};

const restoreStock = async (tx, orderId) => {
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { menuItemId: true, quantity: true } });
  for (const it of items) {
    if (!it.menuItemId) continue;
    await tx.menuItem.updateMany({
      where: { id: it.menuItemId, stockQuantity: { not: null } },
      data: { stockQuantity: { increment: it.quantity } },
    });
  }
};

const announceNewOrder = async (order) => {
  emitToBranchStaff(order.branchId, 'new_order', order);
  await notifyBranch(order.branchId, {
    type: 'NEW_ORDER',
    title: `New order · Table ${order.table.tableNumber}`,
    message: `${order.orderNumber} – ${order.items.length} item(s), ₹${Number(order.totalAmount)}`,
    data: { orderId: order.id },
  });
};

/**
 * Creates an order for a validated table session.
 * Idempotent: the same idempotency key returns the existing order instead of creating a duplicate.
 */
export const createOrder = async (customer, input) => {
  const existing = await prisma.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: ORDER_INCLUDE });
  if (existing) {
    if (existing.tableSessionId !== customer.sessionId) throw ApiError.conflict('Duplicate request');
    return { order: existing, duplicate: true };
  }

  const [restaurant, table] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: customer.restaurantId }, include: { settings: true } }),
    prisma.restaurantTable.findUnique({ where: { id: customer.tableId }, include: { branch: true } }),
  ]);
  if (!restaurant?.isActive || !table?.isActive || !table.branch.isActive) {
    throw ApiError.badRequest('This table is not accepting orders right now. Please ask the staff for help.');
  }
  const settings = restaurant.settings;
  if (input.paymentMethod === 'CASH' && settings && !settings.cashPaymentEnabled) throw ApiError.badRequest('Pay at counter is not available');
  if (input.paymentMethod === 'ONLINE' && settings && !settings.onlinePaymentEnabled) throw ApiError.badRequest('Online payment is not available');

  const pricing = await priceCart(customer.restaurantId, input.items, { couponCode: input.couponCode });
  const isCash = input.paymentMethod === 'CASH';
  const now = new Date();

  let order;
  try {
    order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber: orderNumber(),
          publicId: randomToken(18),
          idempotencyKey: input.idempotencyKey,
          restaurantId: customer.restaurantId,
          branchId: customer.branchId,
          tableId: customer.tableId,
          tableSessionId: customer.sessionId,
          couponId: pricing.coupon?.id ?? null,
          customerName: input.customerName || null,
          customerPhone: input.customerPhone || null,
          notes: input.notes || null,
          paymentMethod: input.paymentMethod,
          // Cash orders go straight to the restaurant but remain unpaid until cash is collected.
          status: isCash ? 'PLACED' : 'PAYMENT_PENDING',
          paymentStatus: 'PENDING',
          placedAt: isCash ? now : null,
          subtotal: pricing.subtotal,
          discountAmount: pricing.discountAmount,
          gstPercent: pricing.gstPercent,
          gstAmount: pricing.gstAmount,
          serviceChargePercent: pricing.serviceChargePercent,
          serviceChargeAmount: pricing.serviceChargeAmount,
          totalAmount: pricing.totalAmount,
          estimatedPrepMinutes: pricing.estimatedPrepMinutes,
          items: {
            create: pricing.lines.map((l) => ({
              menuItemId: l.menuItemId,
              itemName: l.itemName,
              categoryName: l.categoryName,
              isVeg: l.isVeg,
              unitBasePrice: l.unitBasePrice,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
              lineTotal: l.lineTotal,
              prepTimeMinutes: l.prepTimeMinutes,
              specialInstructions: l.specialInstructions,
              addons: { create: l.selections.map((s) => ({ type: s.type, groupName: s.groupName, name: s.name, price: s.price })) },
            })),
          },
          payment: isCash
            ? { create: { provider: 'CASH', status: 'PENDING', amount: pricing.totalAmount, currency: settings?.currency || 'INR', method: 'cash' } }
            : undefined,
        },
      });
      if (isCash) await applyPlacementEffects(tx, created);
      return tx.order.findUnique({ where: { id: created.id }, include: ORDER_INCLUDE });
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const dup = await prisma.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: ORDER_INCLUDE });
      if (dup && dup.tableSessionId === customer.sessionId) return { order: dup, duplicate: true };
    }
    throw err;
  }

  if (isCash) {
    await announceNewOrder(order);
    broadcastOrder(order, 'order_updated');
  }
  return { order, duplicate: false };
};

/**
 * The single place an order becomes PAID. Idempotent and safe under concurrent
 * verify + webhook calls: a conditional update guarantees only one caller wins.
 */
export const markOrderPaid = async (orderId, { providerPaymentId, method, amount, type, eventId, rawPayload, userId, provider }) => {
  const result = await prisma.$transaction(async (tx) => {
    if (eventId) {
      const seen = await tx.paymentTransaction.findUnique({ where: { providerEventId: eventId } });
      if (seen) return { duplicate: true };
    }
    const payment = await tx.payment.findUnique({ where: { orderId }, include: { order: true } });
    if (!payment) throw ApiError.notFound('Payment not found for this order');

    const won = await tx.payment.updateMany({
      where: { id: payment.id, status: { notIn: ['SUCCESS', 'REFUNDED', 'PARTIALLY_REFUNDED'] } },
      data: {
        status: 'SUCCESS',
        razorpayPaymentId: providerPaymentId ?? payment.razorpayPaymentId,
        method: method ?? payment.method,
        provider: provider ?? payment.provider,
        paidAt: new Date(),
        failureReason: null,
      },
    });

    await tx.paymentTransaction.create({
      data: {
        paymentId: payment.id,
        type,
        status: won.count ? 'SUCCESS' : 'ALREADY_PROCESSED',
        amount: amount ?? payment.amount,
        providerRef: providerPaymentId ?? null,
        providerEventId: eventId ?? null,
        rawPayload: rawPayload ?? undefined,
        createdById: userId ?? null,
      },
    });

    if (!won.count) return { alreadyPaid: true };

    const order = payment.order;
    const becomesPlaced = order.status === 'PAYMENT_PENDING';
    await tx.order.update({
      where: { id: orderId },
      data: { paymentStatus: 'PAID', ...(becomesPlaced ? { status: 'PLACED', placedAt: new Date() } : {}) },
    });
    if (becomesPlaced) await applyPlacementEffects(tx, order);
    return { becomesPlaced, wasCancelled: order.status === 'CANCELLED' };
  });

  if (result.duplicate || result.alreadyPaid) return result;

  const order = await loadOrder(orderId);
  emitToBranchStaff(order.branchId, 'payment_confirmed', order);
  emitToSession(order.tableSessionId, 'payment_confirmed', serializeForCustomer(order));
  if (result.becomesPlaced) await announceNewOrder(order);
  if (result.wasCancelled) {
    await notifyBranch(order.branchId, {
      type: 'REFUND_REQUIRED',
      title: 'Payment received for cancelled order',
      message: `${order.orderNumber} was paid after cancellation. Please refund ₹${Number(order.totalAmount)}.`,
      data: { orderId: order.id },
    });
  }
  broadcastOrder(order);
  return { ...result, order };
};

export const markPaymentFailed = async (orderId, { reason, providerPaymentId, eventId, rawPayload, type = 'FAILED' }) => {
  await prisma.$transaction(async (tx) => {
    if (eventId && (await tx.paymentTransaction.findUnique({ where: { providerEventId: eventId } }))) return;
    const payment = await tx.payment.findUnique({ where: { orderId } });
    if (!payment) return;
    await tx.paymentTransaction.create({
      data: { paymentId: payment.id, type, status: 'FAILED', providerRef: providerPaymentId ?? null, providerEventId: eventId ?? null, rawPayload: rawPayload ?? undefined, amount: payment.amount },
    });
    // Never downgrade a successful payment.
    await tx.payment.updateMany({
      where: { id: payment.id, status: { in: ['CREATED', 'PENDING', 'FAILED'] } },
      data: { status: 'FAILED', failureReason: reason?.slice(0, 500) || 'Payment failed' },
    });
    await tx.order.updateMany({ where: { id: orderId, paymentStatus: 'PENDING' }, data: { paymentStatus: 'FAILED' } });
  });
  const order = await loadOrder(orderId);
  if (order) emitToSession(order.tableSessionId, 'order_status', serializeForCustomer(order));
  return order;
};

/** Validated status change performed by staff. */
export const changeOrderStatus = async (actor, orderId, to, { reason } = {}) => {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw ApiError.notFound('Order not found');
  if (actor.role !== 'ADMIN' && actor.branchId !== order.branchId) throw ApiError.forbidden('You can only manage orders of your branch');

  const from = order.status;
  if (!TRANSITIONS[from]?.includes(to)) throw ApiError.badRequest(`Cannot change order from ${from} to ${to}`);
  if (to === 'CANCELLED') {
    if (!reason?.trim()) throw ApiError.badRequest('A reason is required to cancel or reject an order');
    if (from === 'PREPARING' && actor.role !== 'ADMIN') throw ApiError.forbidden('Only an admin can cancel an order that is being prepared');
  }
  if (to === 'COMPLETED' && order.paymentStatus !== 'PAID') {
    throw ApiError.badRequest('Payment has not been received for this order yet. Collect payment before completing it.');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const data = { status: to, [TIMESTAMP_FIELD[to]]: now };
    if (to === 'ACCEPTED') data.acceptedById = actor.id;
    if (to === 'CANCELLED') {
      data.cancelReason = reason.trim();
      data.cancelledById = actor.id;
      data.isRejected = from === 'PLACED';
    }
    // Conditional update: fails if someone else changed the order meanwhile.
    const res = await tx.order.updateMany({ where: { id: orderId, status: from }, data });
    if (!res.count) throw ApiError.conflict('This order was updated by someone else. Please refresh.');

    if (to === 'ACCEPTED') {
      await tx.kitchenTask.createMany({
        data: order.items.map((i) => ({ orderId, orderItemId: i.id, branchId: order.branchId, status: 'NEW' })),
        skipDuplicates: true,
      });
    }
    if (to === 'READY') {
      await tx.kitchenTask.updateMany({ where: { orderId, status: { not: 'READY' } }, data: { status: 'READY', readyAt: now } });
    }
    if (to === 'CANCELLED') {
      if (from !== 'PAYMENT_PENDING') await restoreStock(tx, orderId);
      if (order.paymentStatus === 'PENDING') {
        await tx.payment.updateMany({ where: { orderId, status: { in: ['CREATED', 'PENDING'] } }, data: { status: 'FAILED', failureReason: 'Order cancelled' } });
      }
    }
  });

  const updated = await loadOrder(orderId);
  broadcastOrder(updated);
  if (to === 'ACCEPTED') emitToKitchen(updated.branchId, 'kitchen_new_order', updated);
  if (to === 'CANCELLED' && updated.paymentStatus === 'PAID') {
    await notifyBranch(updated.branchId, {
      type: 'REFUND_REQUIRED',
      title: 'Refund required',
      message: `${updated.orderNumber} was cancelled after payment (₹${Number(updated.totalAmount)}).`,
      data: { orderId },
    });
  }
  return updated;
};

/** Manager records cash collected at the counter. */
export const collectCash = async (actor, orderId, { amount }) => {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { payment: true } });
  if (!order) throw ApiError.notFound('Order not found');
  if (actor.role !== 'ADMIN' && actor.branchId !== order.branchId) throw ApiError.forbidden();
  if (order.paymentMethod !== 'CASH') throw ApiError.badRequest('This order is not a pay-at-counter order');
  if (order.paymentStatus === 'PAID') throw ApiError.badRequest('Payment has already been recorded');
  if (order.status === 'CANCELLED') throw ApiError.badRequest('This order is cancelled');
  if (Number(amount) < Number(order.totalAmount)) {
    throw ApiError.badRequest(`Amount received is less than the bill total of ₹${Number(order.totalAmount)}`);
  }
  if (!order.payment) {
    await prisma.payment.create({ data: { orderId, provider: 'CASH', status: 'PENDING', amount: order.totalAmount, method: 'cash' } });
  }
  return markOrderPaid(orderId, { type: 'CASH_COLLECTED', amount: order.totalAmount, userId: actor.id, method: 'cash', provider: 'CASH', rawPayload: { received: Number(amount) } });
};

const KITCHEN_FLOW = { NEW: ['PREPARING', 'READY'], PREPARING: ['READY'], READY: [] };

export const updateKitchenTask = async (actor, taskId, to) => {
  const task = await prisma.kitchenTask.findUnique({ where: { id: taskId }, include: { order: true, orderItem: true } });
  if (!task) throw ApiError.notFound('Kitchen task not found');
  if (actor.role !== 'ADMIN' && actor.branchId !== task.branchId) throw ApiError.forbidden();
  if (!['ACCEPTED', 'PREPARING'].includes(task.order.status)) throw ApiError.badRequest(`Order is ${task.order.status.toLowerCase()} and can no longer be changed in the kitchen`);
  if (!KITCHEN_FLOW[task.status].includes(to)) throw ApiError.badRequest(`Cannot move item from ${task.status} to ${to}`);

  const now = new Date();
  let orderAdvanced = false;
  await prisma.$transaction(async (tx) => {
    await tx.kitchenTask.update({
      where: { id: taskId },
      data: { status: to, ...(to === 'PREPARING' ? { startedAt: now } : {}), ...(to === 'READY' ? { readyAt: now, startedAt: task.startedAt ?? now } : {}) },
    });
    // The first item the kitchen starts moves the whole order into PREPARING.
    if (task.order.status === 'ACCEPTED') {
      const r = await tx.order.updateMany({ where: { id: task.orderId, status: 'ACCEPTED' }, data: { status: 'PREPARING', preparingAt: now } });
      orderAdvanced = r.count > 0;
    }
  });

  const order = await loadOrder(task.orderId);
  const allReady = order.items.every((i) => i.kitchenTask?.status === 'READY');
  const payload = { order, taskId, itemName: task.orderItem.itemName, status: to, allReady };

  emitToKitchen(order.branchId, 'kitchen_order_updated', order);
  emitToBranchStaff(order.branchId, 'kitchen_status_updated', payload);
  if (to === 'READY') emitToKitchen(order.branchId, 'kitchen_item_ready', payload);
  if (orderAdvanced) broadcastOrder(order);
  else emitToSession(order.tableSessionId, 'order_status', serializeForCustomer(order));

  if (allReady) {
    emitToBranchStaff(order.branchId, 'kitchen_all_ready', payload);
    await notifyBranch(order.branchId, {
      type: 'KITCHEN_READY',
      title: `Kitchen done · Table ${order.table.tableNumber}`,
      message: `All items for ${order.orderNumber} are ready to serve.`,
      data: { orderId: order.id },
    });
  }
  return order;
};

/** Cancels online orders whose payment was never completed (abandoned checkouts). */
export const expireAbandonedOrders = async (olderThanMinutes = 30) => {
  const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: { status: 'PAYMENT_PENDING', createdAt: { lt: cutoff } },
    select: { id: true },
    take: 200,
  });
  for (const { id } of stale) {
    await prisma.$transaction(async (tx) => {
      const r = await tx.order.updateMany({
        where: { id, status: 'PAYMENT_PENDING', paymentStatus: { not: 'PAID' } },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: 'Payment not completed in time' },
      });
      if (r.count) {
        await tx.payment.updateMany({ where: { orderId: id, status: { in: ['CREATED', 'PENDING'] } }, data: { status: 'FAILED', failureReason: 'Payment window expired' } });
      }
    });
  }
  return stale.length;
};
