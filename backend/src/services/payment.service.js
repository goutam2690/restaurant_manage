import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { razorpay } from '../config/razorpay.js';
import { ApiError } from '../utils/ApiError.js';
import { fromPaise, toPaise } from '../utils/money.js';
import { randomToken, safeEqual } from '../utils/tokens.js';
import { loadOrder, markOrderPaid, markPaymentFailed, serializeForCustomer } from './order.service.js';
import { emitToBranchStaff, emitToSession } from '../sockets/index.js';

const hmac = (secret, payload) => crypto.createHmac('sha256', secret).update(payload).digest('hex');

export const paymentConfig = () => ({
  razorpayEnabled: env.razorpay.enabled,
  mockMode: env.paymentMockMode && !env.razorpay.enabled,
  keyId: env.razorpay.enabled ? env.razorpay.keyId : null,
});

const findCustomerOrder = async (customer, orderPublicId) => {
  const order = await prisma.order.findUnique({
    where: { publicId: orderPublicId },
    include: { payment: true, restaurant: { include: { settings: true } }, table: true },
  });
  if (!order || order.tableSessionId !== customer.sessionId) throw ApiError.notFound('Order not found');
  return order;
};

/** Creates (or reuses) the Razorpay order for an order awaiting online payment. */
export const createPaymentOrder = async (customer, orderPublicId) => {
  const order = await findCustomerOrder(customer, orderPublicId);
  if (order.paymentMethod !== 'ONLINE') throw ApiError.badRequest('This order is set to pay at the counter');
  if (order.paymentStatus === 'PAID') throw ApiError.conflict('This order has already been paid');
  if (order.status !== 'PAYMENT_PENDING') throw ApiError.badRequest(`This order is ${order.status.toLowerCase()} and cannot be paid`);

  const amountPaise = toPaise(order.totalAmount);
  const currency = order.restaurant.settings?.currency || 'INR';
  const cfg = paymentConfig();

  let payment = order.payment;
  // Reuse an open gateway order only if it belongs to the provider that is active now
  // (e.g. a mock payment must not be reused after real Razorpay keys are configured).
  const activeProvider = cfg.razorpayEnabled ? 'RAZORPAY' : cfg.mockMode ? 'MOCK' : null;
  const reusable = payment?.razorpayOrderId && payment.provider === activeProvider
    && ['CREATED', 'PENDING', 'FAILED'].includes(payment.status) && toPaise(payment.amount) === amountPaise;

  if (!reusable) {
    let providerOrderId;
    let provider;
    let raw;
    if (cfg.razorpayEnabled) {
      const rp = await razorpay.orders.create({
        amount: amountPaise,
        currency,
        receipt: order.orderNumber,
        notes: { orderId: String(order.id), orderNumber: order.orderNumber, table: order.table.tableNumber },
      });
      providerOrderId = rp.id;
      provider = 'RAZORPAY';
      raw = rp;
    } else if (cfg.mockMode) {
      providerOrderId = `mock_order_${randomToken(10)}`;
      provider = 'MOCK';
      raw = { mock: true };
    } else {
      throw ApiError.badRequest('Online payments are not configured. Please choose pay at counter or ask the staff.');
    }

    payment = await prisma.payment.upsert({
      where: { orderId: order.id },
      create: { orderId: order.id, provider, status: 'CREATED', amount: order.totalAmount, currency, razorpayOrderId: providerOrderId },
      update: { provider, status: 'CREATED', amount: order.totalAmount, currency, razorpayOrderId: providerOrderId, failureReason: null },
    });
    await prisma.paymentTransaction.create({
      data: { paymentId: payment.id, type: 'ORDER_CREATED', status: 'CREATED', amount: order.totalAmount, providerRef: providerOrderId, rawPayload: raw },
    });
  } else if (payment.status === 'FAILED') {
    payment = await prisma.payment.update({ where: { id: payment.id }, data: { status: 'PENDING' } });
  }

  return {
    mock: payment.provider === 'MOCK',
    keyId: cfg.keyId,
    razorpayOrderId: payment.razorpayOrderId,
    amount: amountPaise,
    currency,
    orderId: order.id,
    orderPublicId: order.publicId,
    orderNumber: order.orderNumber,
    restaurantName: order.restaurant.name,
    restaurantLogo: order.restaurant.logoUrl,
    prefill: { name: order.customerName || '', contact: order.customerPhone || '' },
  };
};

/** Verifies the Razorpay Checkout signature server-side, then marks the order paid. */
export const verifyPayment = async (customer, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
  if (!env.razorpay.enabled) throw ApiError.badRequest('Razorpay is not configured');
  const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: razorpay_order_id }, include: { order: true } });
  if (!payment || payment.order.tableSessionId !== customer.sessionId) throw ApiError.notFound('Payment not found');

  const expected = hmac(env.razorpay.keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
  if (!safeEqual(expected, razorpay_signature)) {
    await prisma.paymentTransaction.create({
      data: { paymentId: payment.id, type: 'VERIFY', status: 'INVALID_SIGNATURE', providerRef: razorpay_payment_id, rawPayload: { razorpay_order_id, razorpay_payment_id } },
    });
    throw ApiError.badRequest('Payment verification failed. If money was deducted it will be confirmed automatically or refunded.');
  }

  let method = null;
  let rp = null;
  try {
    rp = await razorpay.payments.fetch(razorpay_payment_id);
    method = rp.method;
    if (rp.order_id !== razorpay_order_id) throw ApiError.badRequest('Payment does not belong to this order');
    if (rp.status === 'authorized') {
      rp = await razorpay.payments.capture(razorpay_payment_id, toPaise(payment.amount), payment.currency);
    }
    if (rp.status === 'failed') {
      await markPaymentFailed(payment.orderId, { reason: rp.error_description, providerPaymentId: razorpay_payment_id, type: 'VERIFY' });
      throw ApiError.badRequest('Payment failed. Please try again.');
    }
    if (rp.amount !== toPaise(payment.amount)) throw ApiError.badRequest('Paid amount does not match the order total');
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Signature is valid – Razorpay confirms the payment. Fetch failure only loses the method label.
    console.warn('[payment] could not fetch payment details', err?.error?.description || err.message);
  }

  const result = await markOrderPaid(payment.orderId, {
    type: 'VERIFY',
    providerPaymentId: razorpay_payment_id,
    method,
    amount: payment.amount,
    rawPayload: rp ? { id: rp.id, status: rp.status, method: rp.method } : { razorpay_payment_id },
  });
  const order = result.order || (await loadOrder(payment.orderId));
  return serializeForCustomer(order);
};

/** Development only – completes or fails a MOCK payment. */
export const completeMockPayment = async (customer, orderPublicId, { outcome, method }) => {
  if (!paymentConfig().mockMode) throw ApiError.forbidden('Mock payments are disabled');
  const order = await findCustomerOrder(customer, orderPublicId);
  if (!order.payment || order.payment.provider !== 'MOCK') throw ApiError.badRequest('No mock payment in progress for this order');

  if (outcome === 'failed') {
    const o = await markPaymentFailed(order.id, { reason: 'Payment declined (test mode)', providerPaymentId: null, type: 'VERIFY' });
    return serializeForCustomer(o);
  }
  const result = await markOrderPaid(order.id, {
    type: 'VERIFY',
    provider: 'MOCK',
    providerPaymentId: `mock_pay_${randomToken(10)}`,
    method: method || 'upi',
    amount: order.totalAmount,
    rawPayload: { mock: true },
  });
  return serializeForCustomer(result.order || (await loadOrder(order.id)));
};

/** Records a failure reported by Checkout (e.g. card declined) so the customer can retry. */
export const reportClientFailure = async (customer, orderPublicId, { reason, razorpay_payment_id }) => {
  const order = await findCustomerOrder(customer, orderPublicId);
  if (order.paymentStatus === 'PAID') return serializeForCustomer(await loadOrder(order.id));
  const o = await markPaymentFailed(order.id, { reason, providerPaymentId: razorpay_payment_id, type: 'VERIFY' });
  return serializeForCustomer(o);
};

/** Razorpay webhook. Signature is checked against the raw body; duplicate events are ignored. */
export const handleWebhook = async (rawBody, signature, eventId) => {
  if (!env.razorpay.webhookSecret) throw ApiError.badRequest('Webhook secret not configured');
  if (!signature || !safeEqual(hmac(env.razorpay.webhookSecret, rawBody), signature)) {
    throw ApiError.badRequest('Invalid webhook signature');
  }
  const event = JSON.parse(rawBody.toString('utf8'));
  const id = eventId || `${event.event}:${event.payload?.payment?.entity?.id || event.payload?.refund?.entity?.id || event.created_at}`;

  if (await prisma.paymentTransaction.findUnique({ where: { providerEventId: id } })) {
    return { status: 'duplicate' };
  }

  const pay = event.payload?.payment?.entity;
  const rpOrderId = pay?.order_id || event.payload?.order?.entity?.id;

  switch (event.event) {
    case 'payment.captured':
    case 'order.paid': {
      const payment = rpOrderId && (await prisma.payment.findUnique({ where: { razorpayOrderId: rpOrderId } }));
      if (!payment) return { status: 'ignored', reason: 'unknown order' };
      if (pay && pay.amount !== toPaise(payment.amount)) return { status: 'ignored', reason: 'amount mismatch' };
      await markOrderPaid(payment.orderId, { type: 'WEBHOOK', eventId: id, providerPaymentId: pay?.id, method: pay?.method, amount: payment.amount, rawPayload: event });
      return { status: 'processed' };
    }
    case 'payment.failed': {
      const payment = rpOrderId && (await prisma.payment.findUnique({ where: { razorpayOrderId: rpOrderId } }));
      if (!payment) return { status: 'ignored', reason: 'unknown order' };
      await markPaymentFailed(payment.orderId, { type: 'WEBHOOK', eventId: id, providerPaymentId: pay?.id, reason: pay?.error_description, rawPayload: event });
      return { status: 'processed' };
    }
    case 'refund.processed':
    case 'refund.failed': {
      const refund = event.payload?.refund?.entity;
      const payment = refund?.payment_id && (await prisma.payment.findUnique({ where: { razorpayPaymentId: refund.payment_id } }));
      if (!payment) return { status: 'ignored', reason: 'unknown payment' };
      await prisma.paymentTransaction.create({
        data: { paymentId: payment.id, type: 'REFUND', status: event.event === 'refund.processed' ? 'PROCESSED' : 'FAILED', amount: fromPaise(refund.amount), providerRef: refund.id, providerEventId: id, rawPayload: event },
      });
      return { status: 'processed' };
    }
    default:
      return { status: 'ignored' };
  }
};

/** Full or partial refund (admin). */
export const refundPayment = async (actor, paymentId, { amount, reason }) => {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { order: true } });
  if (!payment) throw ApiError.notFound('Payment not found');
  if (!['SUCCESS', 'PARTIALLY_REFUNDED'].includes(payment.status)) throw ApiError.badRequest('Only successful payments can be refunded');

  const remaining = toPaise(payment.amount) - toPaise(payment.refundedAmount);
  const refundPaise = amount ? toPaise(amount) : remaining;
  if (refundPaise <= 0 || refundPaise > remaining) throw ApiError.badRequest(`Refund amount must be between ₹0.01 and ₹${fromPaise(remaining)}`);

  let providerRef = null;
  let raw = { reason };
  if (payment.provider === 'RAZORPAY') {
    if (!razorpay) throw ApiError.badRequest('Razorpay is not configured');
    if (!payment.razorpayPaymentId) throw ApiError.badRequest('Missing Razorpay payment id');
    try {
      const r = await razorpay.payments.refund(payment.razorpayPaymentId, { amount: refundPaise, notes: { reason: reason || 'Refund', orderNumber: payment.order.orderNumber } });
      providerRef = r.id;
      raw = r;
    } catch (err) {
      throw ApiError.badRequest(`Razorpay refund failed: ${err?.error?.description || err.message}`);
    }
  } else {
    providerRef = `${payment.provider.toLowerCase()}_refund_${randomToken(8)}`;
  }

  const newRefunded = toPaise(payment.refundedAmount) + refundPaise;
  const full = newRefunded >= toPaise(payment.amount);
  await prisma.$transaction([
    prisma.payment.update({ where: { id: payment.id }, data: { refundedAmount: fromPaise(newRefunded), status: full ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } }),
    prisma.order.update({ where: { id: payment.orderId }, data: { paymentStatus: full ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } }),
    prisma.paymentTransaction.create({
      data: { paymentId: payment.id, type: 'REFUND', status: 'INITIATED', amount: fromPaise(refundPaise), providerRef, rawPayload: raw, createdById: actor.id },
    }),
  ]);

  const order = await loadOrder(payment.orderId);
  emitToBranchStaff(order.branchId, 'order_updated', order);
  emitToSession(order.tableSessionId, 'order_status', serializeForCustomer(order));
  return prisma.payment.findUnique({ where: { id: payment.id }, include: { transactions: { orderBy: { createdAt: 'desc' } }, order: true } });
};
