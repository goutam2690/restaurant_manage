// End-to-end API tests. Requires the API running (npm run dev) against a seeded database.
//   npm test
// Uses mock payments (PAYMENT_MOCK_MODE=true, no Razorpay keys) and RAZORPAY_WEBHOOK_SECRET from .env.
import 'dotenv/config';
import crypto from 'node:crypto';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { PrismaClient } from '@prisma/client';

const API = process.env.TEST_API_URL || 'http://localhost:5000';
const prisma = new PrismaClient();

const call = async (method, path, { body, token, session, raw, headers = {} } = {}) => {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: {
      ...(body && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(session ? { 'X-Table-Session': session } : {}),
      ...headers,
    },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
};

const waitFor = (socket, event, predicate = () => true, ms = 5000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), ms);
    const handler = (payload) => {
      if (predicate(payload)) {
        clearTimeout(t);
        socket.off(event, handler);
        resolve(payload);
      }
    };
    socket.on(event, handler);
  });

const connect = (auth) =>
  new Promise((resolve, reject) => {
    const s = io(API, { auth, transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

const ctx = {};

before(async () => {
  const admin = await call('POST', '/auth/login', { body: { email: 'admin@dineflow.com', password: 'Admin@123', portal: 'admin' } });
  assert.equal(admin.status, 200, JSON.stringify(admin.data));
  ctx.admin = admin.data.data.accessToken;
  const mgr = await call('POST', '/auth/login', { body: { email: 'manager@dineflow.com', password: 'Manager@123', portal: 'manager' } });
  assert.equal(mgr.status, 200);
  ctx.manager = mgr.data.data.accessToken;
  ctx.branchId = mgr.data.data.user.branchId;
  const kit = await call('POST', '/auth/login', { body: { email: 'kitchen@dineflow.com', password: 'Kitchen@123', portal: 'kitchen' } });
  ctx.kitchen = kit.data.data.accessToken;

  // Fresh table for this run so occupancy from earlier runs does not interfere.
  const tableNumber = `E2E${Date.now().toString().slice(-6)}`;
  const t = await call('POST', '/tables', { token: ctx.admin, body: { branchId: ctx.branchId, tableNumber, capacity: 4 } });
  assert.equal(t.status, 201, JSON.stringify(t.data));
  ctx.table = t.data.data;
  ctx.tableToken = new URL(ctx.table.qr.url).searchParams.get('table');
  ctx.managerSocket = await connect({ token: ctx.manager });
  ctx.kitchenSocket = await connect({ token: ctx.kitchen });
});

after(async () => {
  ctx.managerSocket?.close();
  ctx.kitchenSocket?.close();
  ctx.customerSocket?.close();
  await prisma.$disconnect();
});

test('auth: wrong password and wrong portal are rejected', async () => {
  const bad = await call('POST', '/auth/login', { body: { email: 'admin@dineflow.com', password: 'nope' } });
  assert.equal(bad.status, 401);
  const portal = await call('POST', '/auth/login', { body: { email: 'kitchen@dineflow.com', password: 'Kitchen@123', portal: 'admin' } });
  assert.equal(portal.status, 403);
});

test('rbac: manager cannot use admin endpoints, unauthenticated requests are refused', async () => {
  assert.equal((await call('GET', '/admin/dashboard', { token: ctx.manager })).status, 403);
  assert.equal((await call('POST', '/categories', { token: ctx.manager, body: { restaurantId: 1, name: 'Hack' } })).status, 403);
  assert.equal((await call('GET', '/orders')).status, 401);
  assert.equal((await call('GET', '/kitchen/tasks', { token: ctx.kitchen })).status, 200);
  assert.equal((await call('GET', '/orders', { token: ctx.kitchen })).status, 403);
});

test('qr: invalid table token is rejected, valid token opens a session', async () => {
  const bad = await call('POST', '/table-sessions', { body: { token: 'T01-guessing-table-number' } });
  assert.equal(bad.status, 404);
  const ok = await call('POST', '/table-sessions', { body: { token: ctx.tableToken } });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.data.table.tableNumber, ctx.table.tableNumber);
  ctx.session = ok.data.data.sessionToken;
  ctx.customerSocket = await connect({ sessionToken: ctx.session });
});

test('menu: public menu loads categories and items from the database', async () => {
  const menu = await call('GET', '/menu', { session: ctx.session });
  assert.equal(menu.status, 200);
  assert.ok(menu.data.data.categories.length > 0);
  ctx.items = menu.data.data.items;
  ctx.pizza = ctx.items.find((i) => i.name === 'Margherita Pizza');
  ctx.samosa = ctx.items.find((i) => i.name.startsWith('Crispy Samosa'));
  ctx.donut = ctx.items.find((i) => i.name.startsWith('Glazed Donuts'));
  assert.ok(ctx.pizza && ctx.samosa && ctx.donut);
});

test('pricing: server computes price from DB, ignores client prices, enforces rules', async () => {
  const size = ctx.pizza.customizationGroups.find((g) => g.name === 'Size');
  const large = size.options.find((o) => o.name === 'Large');
  const cheese = ctx.pizza.addons.find((a) => a.name === 'Extra cheese');
  const q = await call('POST', '/orders/quote', {
    session: ctx.session,
    body: { items: [{ menuItemId: ctx.pizza.id, quantity: 2, optionIds: [large.id], addonIds: [cheese.id], price: 1 }] },
  });
  assert.equal(q.status, 200, JSON.stringify(q.data));
  // (149 + 200 + 30) × 2 = 758 ; GST 5% = 37.90
  assert.equal(q.data.data.subtotal, 758);
  assert.equal(q.data.data.gstAmount, 37.9);
  assert.equal(q.data.data.totalAmount, 795.9);

  const missingRequired = await call('POST', '/orders/quote', { session: ctx.session, body: { items: [{ menuItemId: ctx.pizza.id, quantity: 1 }] } });
  assert.equal(missingRequired.status, 400);
  const unavailable = await call('POST', '/orders/quote', { session: ctx.session, body: { items: [{ menuItemId: ctx.donut.id, quantity: 1 }] } });
  assert.equal(unavailable.status, 400);
  const foreignOption = await call('POST', '/orders/quote', { session: ctx.session, body: { items: [{ menuItemId: ctx.samosa.id, quantity: 1, optionIds: [large.id] }] } });
  assert.equal(foreignOption.status, 400);

  const coupon = await call('POST', '/orders/quote', {
    session: ctx.session,
    body: { items: [{ menuItemId: ctx.pizza.id, quantity: 2, optionIds: [large.id], addonIds: [cheese.id] }], couponCode: 'welcome10' },
  });
  assert.equal(coupon.data.data.discountAmount, 75.8);
});

test('online order: payment pending → mock payment → manager notified → full lifecycle', async () => {
  const size = ctx.pizza.customizationGroups.find((g) => g.name === 'Size');
  const idempotencyKey = crypto.randomUUID();
  const body = {
    idempotencyKey,
    paymentMethod: 'ONLINE',
    customerName: 'Test Guest',
    items: [
      { menuItemId: ctx.pizza.id, quantity: 1, optionIds: [size.options[0].id], specialInstructions: 'Well done' },
      { menuItemId: ctx.samosa.id, quantity: 2 },
    ],
  };
  const created = await call('POST', '/orders', { session: ctx.session, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const order = created.data.data;
  assert.equal(order.status, 'PAYMENT_PENDING');
  assert.equal(order.paymentStatus, 'PENDING');

  // Same idempotency key → same order, no duplicate.
  const dup = await call('POST', '/orders', { session: ctx.session, body });
  assert.equal(dup.status, 200);
  assert.equal(dup.data.data.id, order.id);
  assert.equal(await prisma.order.count({ where: { idempotencyKey } }), 1);

  // Unpaid online order is not visible in the manager's list.
  const list = await call('GET', `/orders?tableId=${ctx.table.id}`, { token: ctx.manager });
  assert.ok(!list.data.data.items.some((o) => o.id === order.id));

  const pay = await call('POST', '/payments/create-order', { session: ctx.session, body: { orderId: order.publicId } });
  assert.equal(pay.status, 200, JSON.stringify(pay.data));
  assert.equal(pay.data.data.mock, true);
  assert.equal(pay.data.data.amount, Math.round(order.totalAmount * 100));

  const newOrder = waitFor(ctx.managerSocket, 'new_order', (o) => o.id === order.id);
  const paidEvt = waitFor(ctx.customerSocket, 'payment_confirmed', (o) => o.id === order.id);
  const paid = await call('POST', '/payments/mock/complete', { session: ctx.session, body: { orderId: order.publicId, outcome: 'success', method: 'upi' } });
  assert.equal(paid.status, 200, JSON.stringify(paid.data));
  assert.equal(paid.data.data.paymentStatus, 'PAID');
  assert.equal(paid.data.data.status, 'PLACED');
  await newOrder;
  await paidEvt;

  // Paying again is refused.
  assert.equal((await call('POST', '/payments/create-order', { session: ctx.session, body: { orderId: order.publicId } })).status, 409);

  // Invalid transition is rejected.
  assert.equal((await call('PUT', `/orders/${order.id}/status`, { token: ctx.manager, body: { status: 'SERVED' } })).status, 400);

  const accepted = waitFor(ctx.customerSocket, 'order_accepted', (o) => o.id === order.id);
  const kitchenNew = waitFor(ctx.kitchenSocket, 'kitchen_new_order', (o) => o.id === order.id);
  assert.equal((await call('PUT', `/orders/${order.id}/status`, { token: ctx.manager, body: { status: 'ACCEPTED' } })).status, 200);
  await accepted;
  const kOrder = await kitchenNew;
  assert.equal(kOrder.items.length, 2);

  // Kitchen marks each item; first one moves the order to PREPARING, last one notifies the manager.
  const board = await call('GET', '/kitchen/tasks', { token: ctx.kitchen });
  const kitchenOrder = board.data.data.find((o) => o.id === order.id);
  const taskIds = kitchenOrder.items.map((i) => i.kitchenTask.id);
  const preparing = waitFor(ctx.customerSocket, 'order_preparing', (o) => o.id === order.id);
  assert.equal((await call('PUT', `/kitchen/tasks/${taskIds[0]}/status`, { token: ctx.kitchen, body: { status: 'PREPARING' } })).status, 200);
  await preparing;
  const allReady = waitFor(ctx.managerSocket, 'kitchen_all_ready', (p) => p.order.id === order.id);
  for (const id of taskIds) await call('PUT', `/kitchen/tasks/${id}/status`, { token: ctx.kitchen, body: { status: 'READY' } });
  await allReady;

  for (const status of ['READY', 'SERVED', 'COMPLETED']) {
    const r = await call('PUT', `/orders/${order.id}/status`, { token: ctx.manager, body: { status } });
    assert.equal(r.status, 200, `${status}: ${JSON.stringify(r.data)}`);
  }
  const final = await call('GET', `/orders/${order.publicId}`, { session: ctx.session });
  assert.equal(final.data.data.status, 'COMPLETED');
  assert.ok(final.data.data.acceptedAt && final.data.data.completedAt);

  // Invoice PDF
  const inv = await call('GET', `/orders/${order.publicId}/invoice`, { session: ctx.session });
  assert.equal(inv.status, 200);
  assert.equal(Buffer.from(inv.data).subarray(0, 4).toString(), '%PDF');
});

test('cash order: placed unpaid, cannot complete until cash is collected', async () => {
  const created = await call('POST', '/orders', {
    session: ctx.session,
    body: { idempotencyKey: crypto.randomUUID(), paymentMethod: 'CASH', items: [{ menuItemId: ctx.samosa.id, quantity: 1 }] },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const order = created.data.data;
  assert.equal(order.status, 'PLACED');
  assert.equal(order.paymentStatus, 'PENDING');
  for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'SERVED']) {
    assert.equal((await call('PUT', `/orders/${order.id}/status`, { token: ctx.manager, body: { status } })).status, 200);
  }
  const blocked = await call('PUT', `/orders/${order.id}/status`, { token: ctx.manager, body: { status: 'COMPLETED' } });
  assert.equal(blocked.status, 400);
  assert.equal((await call('POST', `/orders/${order.id}/collect-cash`, { token: ctx.manager, body: { amount: 1 } })).status, 400);
  const cash = await call('POST', `/orders/${order.id}/collect-cash`, { token: ctx.manager, body: { amount: order.totalAmount } });
  assert.equal(cash.status, 200, JSON.stringify(cash.data));
  assert.equal(cash.data.data.paymentStatus, 'PAID');
  assert.equal((await call('PUT', `/orders/${order.id}/status`, { token: ctx.manager, body: { status: 'COMPLETED' } })).status, 200);
});

test('reject: manager rejects with reason; customer is notified', async () => {
  const created = await call('POST', '/orders', {
    session: ctx.session,
    body: { idempotencyKey: crypto.randomUUID(), paymentMethod: 'CASH', items: [{ menuItemId: ctx.samosa.id, quantity: 1 }] },
  });
  const order = created.data.data;
  assert.equal((await call('POST', `/orders/${order.id}/cancel`, { token: ctx.manager, body: { reason: '' } })).status, 400);
  const evt = waitFor(ctx.customerSocket, 'order_cancelled', (o) => o.id === order.id);
  const r = await call('POST', `/orders/${order.id}/cancel`, { token: ctx.manager, body: { reason: 'Kitchen closing' } });
  assert.equal(r.status, 200);
  const payload = await evt;
  assert.equal(payload.isRejected, true);
  assert.equal(payload.cancelReason, 'Kitchen closing');
});

test('webhook: invalid signature rejected, valid event processed once, duplicates ignored', async () => {
  const created = await call('POST', '/orders', {
    session: ctx.session,
    body: { idempotencyKey: crypto.randomUUID(), paymentMethod: 'ONLINE', items: [{ menuItemId: ctx.samosa.id, quantity: 1 }] },
  });
  const order = created.data.data;
  const pay = await call('POST', '/payments/create-order', { session: ctx.session, body: { orderId: order.publicId } });
  const event = {
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_test_${Date.now()}`, order_id: pay.data.data.razorpayOrderId, amount: pay.data.data.amount, method: 'card', status: 'captured' } } },
    created_at: Math.floor(Date.now() / 1000),
  };
  const raw = JSON.stringify(event);
  const sig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
  const eventId = `evt_${Date.now()}`;
  const headers = { 'Content-Type': 'application/json', 'X-Razorpay-Event-Id': eventId };

  const bad = await call('POST', '/payments/webhook', { raw, headers: { ...headers, 'X-Razorpay-Signature': 'deadbeef' } });
  assert.equal(bad.status, 400);
  const tampered = await call('POST', '/payments/webhook', { raw: raw.replace('card', 'upi'), headers: { ...headers, 'X-Razorpay-Signature': sig } });
  assert.equal(tampered.status, 400);

  const ok = await call('POST', '/payments/webhook', { raw, headers: { ...headers, 'X-Razorpay-Signature': sig } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.status, 'processed');
  const again = await call('POST', '/payments/webhook', { raw, headers: { ...headers, 'X-Razorpay-Signature': sig } });
  assert.equal(again.data.status, 'duplicate');

  const o = await prisma.order.findUnique({ where: { id: order.id }, include: { payment: { include: { transactions: true } } } });
  assert.equal(o.paymentStatus, 'PAID');
  assert.equal(o.status, 'PLACED');
  assert.equal(o.payment.transactions.filter((t) => t.providerEventId === eventId).length, 1);
  ctx.webhookPaymentId = o.payment.id;
});

test('refund: admin refunds a paid order', async () => {
  const r = await call('POST', `/payments/${ctx.webhookPaymentId}/refund`, { token: ctx.admin, body: { reason: 'Test refund' } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.data.status, 'REFUNDED');
  assert.equal((await call('POST', `/payments/${ctx.webhookPaymentId}/refund`, { token: ctx.admin, body: {} })).status, 400);
});

test('failed payment: order stays unpaid and can be retried', async () => {
  const created = await call('POST', '/orders', {
    session: ctx.session,
    body: { idempotencyKey: crypto.randomUUID(), paymentMethod: 'ONLINE', items: [{ menuItemId: ctx.samosa.id, quantity: 1 }] },
  });
  const order = created.data.data;
  await call('POST', '/payments/create-order', { session: ctx.session, body: { orderId: order.publicId } });
  const failed = await call('POST', '/payments/mock/complete', { session: ctx.session, body: { orderId: order.publicId, outcome: 'failed' } });
  assert.equal(failed.data.data.paymentStatus, 'FAILED');
  assert.equal(failed.data.data.status, 'PAYMENT_PENDING');
  const retry = await call('POST', '/payments/create-order', { session: ctx.session, body: { orderId: order.publicId } });
  assert.equal(retry.status, 200);
  const ok = await call('POST', '/payments/mock/complete', { session: ctx.session, body: { orderId: order.publicId, outcome: 'success' } });
  assert.equal(ok.data.data.paymentStatus, 'PAID');
});

test('isolation: another table session cannot read this order', async () => {
  const other = await prisma.restaurantTable.findFirst({ where: { tableNumber: 'T02' }, include: { tokens: { where: { isActive: true } } } });
  const s = await call('POST', '/table-sessions', { body: { token: other.tokens[0].token } });
  const mine = await call('GET', '/orders/my', { session: ctx.session });
  const target = mine.data.data[0];
  const r = await call('GET', `/orders/${target.publicId}`, { session: s.data.data.sessionToken });
  assert.equal(r.status, 404);
});

test('service request: customer request reaches manager in real time', async () => {
  const evt = waitFor(ctx.managerSocket, 'service_request_created', (r) => r.table.id === ctx.table.id);
  const r = await call('POST', '/service-requests', { session: ctx.session, body: { type: 'CALL_WAITER' } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const created = await evt;
  const update = waitFor(ctx.customerSocket, 'service_request_updated', (x) => x.id === created.id);
  assert.equal((await call('PUT', `/service-requests/${created.id}/status`, { token: ctx.manager, body: { status: 'COMPLETED' } })).status, 200);
  assert.equal((await update).status, 'COMPLETED');
});

test('dashboards and reports return real data and exports', async () => {
  const d = await call('GET', '/admin/dashboard', { token: ctx.admin });
  assert.equal(d.status, 200);
  assert.ok(d.data.data.stats.totalOrders > 0);
  const m = await call('GET', '/manager/dashboard', { token: ctx.manager });
  assert.equal(m.status, 200);
  for (const type of ['daily', 'items', 'gst', 'managers', 'payments']) {
    const r = await call('GET', `/admin/reports?type=${type}`, { token: ctx.admin });
    assert.equal(r.status, 200, type);
  }
  const x = await call('GET', '/admin/reports?type=daily&format=xlsx', { token: ctx.admin });
  assert.equal(Buffer.from(x.data).subarray(0, 2).toString(), 'PK');
  const p = await call('GET', '/admin/reports?type=items&format=pdf', { token: ctx.admin });
  assert.equal(Buffer.from(p.data).subarray(0, 4).toString(), '%PDF');
  const qr = await call('GET', '/tables/qr/pdf', { token: ctx.admin });
  assert.equal(Buffer.from(qr.data).subarray(0, 4).toString(), '%PDF');
});

test('qr regenerate: old token stops working', async () => {
  const r = await call('POST', `/tables/${ctx.table.id}/generate-qr`, { token: ctx.admin });
  assert.equal(r.status, 200);
  assert.equal((await call('POST', '/table-sessions', { body: { token: ctx.tableToken } })).status, 404);
  const newToken = new URL(r.data.data.qr.url).searchParams.get('table');
  assert.equal((await call('POST', '/table-sessions', { body: { token: newToken } })).status, 201);
});
