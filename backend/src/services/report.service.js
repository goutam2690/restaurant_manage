import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { prisma } from '../config/prisma.js';
import { addDays, dayKey, endOfDay, monthKey, startOfDay, weekKey } from '../utils/dates.js';
import { fromPaise, toPaise } from '../utils/money.js';
import { ApiError } from '../utils/ApiError.js';

const PLACED_STATUSES = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED'];

/** Revenue actually kept by the restaurant for an order, in paise. */
const netPaise = (o) => {
  if (o.paymentStatus === 'PAID') return toPaise(o.totalAmount);
  if (o.paymentStatus === 'PARTIALLY_REFUNDED') return toPaise(o.totalAmount) - toPaise(o.payment?.refundedAmount || 0);
  return 0;
};

const branchWhere = (branchId) => (branchId ? { branchId } : {});

const ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  paymentStatus: true,
  paymentMethod: true,
  subtotal: true,
  discountAmount: true,
  gstPercent: true,
  gstAmount: true,
  serviceChargeAmount: true,
  totalAmount: true,
  createdAt: true,
  acceptedAt: true,
  placedAt: true,
  acceptedById: true,
  tableId: true,
  branchId: true,
  customerName: true,
  table: { select: { tableNumber: true } },
  branch: { select: { name: true } },
  payment: { select: { method: true, provider: true, refundedAmount: true, status: true } },
  items: { select: { itemName: true, categoryName: true, quantity: true, lineTotal: true } },
};

const fetchOrders = (branchId, start, end) =>
  prisma.order.findMany({
    where: { ...branchWhere(branchId), status: { in: PLACED_STATUSES }, createdAt: { gte: start, lte: end } },
    select: ORDER_SELECT,
    orderBy: { createdAt: 'asc' },
  });

const bucketRevenue = (orders, keyFn, seedKeys = []) => {
  const map = new Map(seedKeys.map((k) => [k, { period: k, orders: 0, revenue: 0 }]));
  for (const o of orders) {
    const k = keyFn(o.createdAt);
    const row = map.get(k) || { period: k, orders: 0, revenue: 0 };
    if (o.status !== 'CANCELLED') row.orders += 1;
    row.revenue += netPaise(o);
    map.set(k, row);
  }
  return [...map.values()].map((r) => ({ ...r, revenue: fromPaise(r.revenue) }));
};

const topItems = (orders, limit = 8) => {
  const m = new Map();
  for (const o of orders) {
    if (o.status === 'CANCELLED' || !netPaise(o)) continue;
    for (const i of o.items) {
      const r = m.get(i.itemName) || { name: i.itemName, category: i.categoryName, quantity: 0, revenue: 0 };
      r.quantity += i.quantity;
      r.revenue += toPaise(i.lineTotal);
      m.set(i.itemName, r);
    }
  }
  return [...m.values()].sort((a, b) => b.quantity - a.quantity).slice(0, limit).map((r) => ({ ...r, revenue: fromPaise(r.revenue) }));
};

const topCategories = (orders) => {
  const m = new Map();
  for (const o of orders) {
    if (o.status === 'CANCELLED' || !netPaise(o)) continue;
    for (const i of o.items) {
      const k = i.categoryName || 'Uncategorised';
      const r = m.get(k) || { name: k, quantity: 0, revenue: 0 };
      r.quantity += i.quantity;
      r.revenue += toPaise(i.lineTotal);
      m.set(k, r);
    }
  }
  return [...m.values()].sort((a, b) => b.revenue - a.revenue).map((r) => ({ ...r, revenue: fromPaise(r.revenue) }));
};

const paymentLabel = (o) => (o.paymentMethod === 'CASH' ? 'Cash' : (o.payment?.method || 'Online').toUpperCase());

const paymentBreakdown = (orders) => {
  const m = new Map();
  for (const o of orders) {
    const v = netPaise(o);
    if (!v) continue;
    const k = paymentLabel(o);
    const r = m.get(k) || { name: k, count: 0, amount: 0 };
    r.count += 1;
    r.amount += v;
    m.set(k, r);
  }
  return [...m.values()].map((r) => ({ ...r, amount: fromPaise(r.amount) }));
};

const statusDistribution = (orders) => {
  const m = new Map();
  for (const o of orders) m.set(o.status, (m.get(o.status) || 0) + 1);
  return [...m.entries()].map(([status, count]) => ({ status, count }));
};

const daysBetween = (start, end) => {
  const keys = [];
  for (let d = startOfDay(start); d <= end; d = addDays(d, 1)) keys.push(dayKey(d));
  return keys;
};

export const adminDashboard = async ({ branchId, start, end }) => {
  const todayStart = startOfDay();
  const todayEnd = endOfDay();
  const yearAgo = startOfDay(addDays(new Date(), -365));
  const tableWhere = branchId ? { branchId, isActive: true } : { isActive: true };

  const [rangeOrders, todayOrders, allTime, monthlyOrders, tableGroups, liveGroups, customers, recent] = await Promise.all([
    fetchOrders(branchId, start, end),
    fetchOrders(branchId, todayStart, todayEnd),
    prisma.order.aggregate({ where: { ...branchWhere(branchId), paymentStatus: 'PAID' }, _sum: { totalAmount: true } }),
    fetchOrders(branchId, yearAgo, todayEnd),
    prisma.restaurantTable.groupBy({ by: ['status'], where: tableWhere, _count: true }),
    prisma.order.groupBy({ by: ['status'], where: { ...branchWhere(branchId), status: { in: PLACED_STATUSES } }, _count: true }),
    prisma.order.findMany({ where: { ...branchWhere(branchId), status: { in: PLACED_STATUSES } }, distinct: ['tableSessionId'], select: { tableSessionId: true } }),
    prisma.order.findMany({
      where: { ...branchWhere(branchId), status: { in: PLACED_STATUSES } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalAmount: true, createdAt: true, table: { select: { tableNumber: true } }, branch: { select: { name: true } } },
    }),
  ]);

  const partialRefunds = await prisma.payment.aggregate({ where: { status: 'PARTIALLY_REFUNDED', order: branchWhere(branchId) }, _sum: { amount: true, refundedAmount: true } });
  const totalRevenue = Number(allTime._sum.totalAmount || 0) + Number(partialRefunds._sum.amount || 0) - Number(partialRefunds._sum.refundedAmount || 0);
  const count = (s) => liveGroups.find((g) => g.status === s)?._count || 0;
  const tableCount = (s) => tableGroups.find((g) => g.status === s)?._count || 0;
  const totalTables = tableGroups.reduce((s, g) => s + g._count, 0);

  const rangeRevenue = rangeOrders.reduce((s, o) => s + netPaise(o), 0);
  const weekKeys = Array.from({ length: 8 }, (_, i) => weekKey(addDays(new Date(), -7 * (7 - i))));
  const monthKeys = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (11 - i)); return monthKey(d); });

  return {
    stats: {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      todayRevenue: fromPaise(todayOrders.reduce((s, o) => s + netPaise(o), 0)),
      rangeRevenue: fromPaise(rangeRevenue),
      totalOrders: liveGroups.reduce((s, g) => s + g._count, 0),
      todayOrders: todayOrders.filter((o) => o.status !== 'CANCELLED').length,
      rangeOrders: rangeOrders.filter((o) => o.status !== 'CANCELLED').length,
      pendingOrders: count('PLACED'),
      preparingOrders: count('ACCEPTED') + count('PREPARING'),
      readyOrders: count('READY'),
      completedOrders: count('COMPLETED'),
      cancelledOrders: count('CANCELLED'),
      totalCustomers: customers.length,
      totalTables,
      occupiedTables: tableCount('OCCUPIED'),
      availableTables: tableCount('AVAILABLE'),
      reservedTables: tableCount('RESERVED'),
      cleaningTables: tableCount('NEEDS_CLEANING'),
      averageOrderValue: rangeOrders.length ? fromPaise(rangeRevenue / Math.max(1, rangeOrders.filter((o) => netPaise(o)).length)) : 0,
    },
    revenueChart: bucketRevenue(rangeOrders, dayKey, daysBetween(start, end)),
    weeklyChart: bucketRevenue(monthlyOrders.filter((o) => o.createdAt >= addDays(new Date(), -56)), weekKey, weekKeys).filter((r) => weekKeys.includes(r.period)),
    monthlyChart: bucketRevenue(monthlyOrders, monthKey, monthKeys).filter((r) => monthKeys.includes(r.period)),
    popularItems: topItems(rangeOrders),
    topCategories: topCategories(rangeOrders),
    paymentBreakdown: paymentBreakdown(rangeOrders),
    statusDistribution: statusDistribution(rangeOrders),
    recentOrders: recent,
  };
};

export const managerDashboard = async (branchId) => {
  const todayStart = startOfDay();
  const todayEnd = endOfDay();
  const [orders, live, activeTables, pendingRequests] = await Promise.all([
    fetchOrders(branchId, todayStart, todayEnd),
    prisma.order.groupBy({ by: ['status'], where: { branchId, status: { in: ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'] } }, _count: true }),
    prisma.restaurantTable.count({ where: { branchId, status: 'OCCUPIED', isActive: true } }),
    prisma.serviceRequest.count({ where: { branchId, status: { in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] } } }),
  ]);
  const count = (s) => live.find((g) => g.status === s)?._count || 0;
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, '0')}:00`, orders: 0, revenue: 0 }));
  for (const o of orders) {
    if (o.status === 'CANCELLED') continue;
    const h = o.createdAt.getHours();
    hours[h].orders += 1;
    hours[h].revenue += Number(o.totalAmount);
  }
  const firstHour = Math.min(...orders.map((o) => o.createdAt.getHours()), new Date().getHours(), 9);
  const recent = await prisma.order.findMany({
    where: { branchId, status: { not: 'PAYMENT_PENDING' } },
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { id: true, orderNumber: true, status: true, paymentStatus: true, paymentMethod: true, totalAmount: true, createdAt: true, table: { select: { tableNumber: true } } },
  });
  return {
    stats: {
      todayOrders: orders.filter((o) => o.status !== 'CANCELLED').length,
      newOrders: count('PLACED'),
      acceptedOrders: count('ACCEPTED'),
      preparingOrders: count('PREPARING'),
      readyOrders: count('READY'),
      servedOrders: count('SERVED'),
      completedOrders: orders.filter((o) => o.status === 'COMPLETED').length,
      todayRevenue: fromPaise(orders.reduce((s, o) => s + netPaise(o), 0)),
      activeTables,
      pendingRequests,
    },
    activityChart: hours.slice(firstHour, Math.max(new Date().getHours() + 1, firstHour + 1)),
    recentOrders: recent,
  };
};

// ─────────────────────────── Reports ───────────────────────────

export const REPORT_TYPES = ['daily', 'weekly', 'monthly', 'yearly', 'items', 'categories', 'tables', 'payments', 'gst', 'managers'];

const revenueRows = (orders, keyFn) => {
  const m = new Map();
  for (const o of orders) {
    const k = keyFn(o.createdAt);
    const r = m.get(k) || { period: k, orders: 0, cancelled: 0, subtotal: 0, discount: 0, gst: 0, serviceCharge: 0, revenue: 0 };
    if (o.status === 'CANCELLED') r.cancelled += 1;
    const net = netPaise(o);
    if (net) {
      r.orders += 1;
      r.subtotal += toPaise(o.subtotal);
      r.discount += toPaise(o.discountAmount);
      r.gst += toPaise(o.gstAmount);
      r.serviceCharge += toPaise(o.serviceChargeAmount);
      r.revenue += net;
    }
    m.set(k, r);
  }
  return [...m.values()].map((r) => ({ ...r, subtotal: fromPaise(r.subtotal), discount: fromPaise(r.discount), gst: fromPaise(r.gst), serviceCharge: fromPaise(r.serviceCharge), revenue: fromPaise(r.revenue) }));
};

const REVENUE_COLUMNS = [
  { key: 'period', header: 'Period' }, { key: 'orders', header: 'Paid orders' }, { key: 'cancelled', header: 'Cancelled' },
  { key: 'subtotal', header: 'Subtotal (₹)' }, { key: 'discount', header: 'Discount (₹)' }, { key: 'gst', header: 'GST (₹)' },
  { key: 'serviceCharge', header: 'Service charge (₹)' }, { key: 'revenue', header: 'Net revenue (₹)' },
];

export const buildReport = async (type, { branchId, start, end }) => {
  if (!REPORT_TYPES.includes(type)) throw ApiError.badRequest('Unknown report type');

  if (type === 'payments') {
    const payments = await prisma.payment.findMany({
      where: { createdAt: { gte: start, lte: end }, order: branchWhere(branchId) },
      include: { order: { select: { orderNumber: true, table: { select: { tableNumber: true } }, branch: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      title: 'Payment report',
      columns: [
        { key: 'date', header: 'Date' }, { key: 'orderNumber', header: 'Order' }, { key: 'branch', header: 'Branch' }, { key: 'table', header: 'Table' },
        { key: 'provider', header: 'Provider' }, { key: 'method', header: 'Method' }, { key: 'status', header: 'Status' },
        { key: 'amount', header: 'Amount (₹)' }, { key: 'refunded', header: 'Refunded (₹)' }, { key: 'transactionId', header: 'Transaction ID' },
      ],
      rows: payments.map((p) => ({
        date: p.createdAt.toISOString().replace('T', ' ').slice(0, 16), orderNumber: p.order.orderNumber, branch: p.order.branch.name, table: p.order.table.tableNumber,
        provider: p.provider, method: p.method || '-', status: p.status, amount: Number(p.amount), refunded: Number(p.refundedAmount), transactionId: p.razorpayPaymentId || p.razorpayOrderId || '-',
      })),
    };
  }

  const orders = await fetchOrders(branchId, start, end);

  switch (type) {
    case 'daily': return { title: 'Daily revenue', columns: REVENUE_COLUMNS, rows: revenueRows(orders, dayKey) };
    case 'weekly': return { title: 'Weekly revenue (week starting)', columns: REVENUE_COLUMNS, rows: revenueRows(orders, weekKey) };
    case 'monthly': return { title: 'Monthly revenue', columns: REVENUE_COLUMNS, rows: revenueRows(orders, monthKey) };
    case 'yearly': return { title: 'Yearly revenue', columns: REVENUE_COLUMNS, rows: revenueRows(orders, (d) => String(d.getFullYear())) };
    case 'items':
      return {
        title: 'Item-wise sales',
        columns: [{ key: 'name', header: 'Item' }, { key: 'category', header: 'Category' }, { key: 'quantity', header: 'Qty sold' }, { key: 'revenue', header: 'Sales (₹)' }],
        rows: topItems(orders, 1000),
      };
    case 'categories':
      return {
        title: 'Category-wise sales',
        columns: [{ key: 'name', header: 'Category' }, { key: 'quantity', header: 'Qty sold' }, { key: 'revenue', header: 'Sales (₹)' }],
        rows: topCategories(orders),
      };
    case 'tables': {
      const m = new Map();
      for (const o of orders) {
        const k = `${o.branch.name}|${o.table.tableNumber}`;
        const r = m.get(k) || { branch: o.branch.name, table: o.table.tableNumber, orders: 0, revenue: 0 };
        if (o.status !== 'CANCELLED') r.orders += 1;
        r.revenue += netPaise(o);
        m.set(k, r);
      }
      return {
        title: 'Table-wise orders',
        columns: [{ key: 'branch', header: 'Branch' }, { key: 'table', header: 'Table' }, { key: 'orders', header: 'Orders' }, { key: 'revenue', header: 'Revenue (₹)' }],
        rows: [...m.values()].sort((a, b) => b.revenue - a.revenue).map((r) => ({ ...r, revenue: fromPaise(r.revenue) })),
      };
    }
    case 'gst': {
      const m = new Map();
      for (const o of orders) {
        if (!netPaise(o)) continue;
        const k = `${dayKey(o.createdAt)}|${Number(o.gstPercent)}`;
        const r = m.get(k) || { date: dayKey(o.createdAt), gstPercent: Number(o.gstPercent), orders: 0, taxable: 0, cgst: 0, sgst: 0, gst: 0, total: 0 };
        r.orders += 1;
        r.taxable += toPaise(o.subtotal) - toPaise(o.discountAmount);
        r.gst += toPaise(o.gstAmount);
        r.total += toPaise(o.totalAmount);
        m.set(k, r);
      }
      return {
        title: 'GST report',
        columns: [
          { key: 'date', header: 'Date' }, { key: 'gstPercent', header: 'GST %' }, { key: 'orders', header: 'Invoices' }, { key: 'taxable', header: 'Taxable value (₹)' },
          { key: 'cgst', header: 'CGST (₹)' }, { key: 'sgst', header: 'SGST (₹)' }, { key: 'gst', header: 'Total GST (₹)' }, { key: 'total', header: 'Invoice total (₹)' },
        ],
        rows: [...m.values()].map((r) => ({ ...r, taxable: fromPaise(r.taxable), cgst: fromPaise(r.gst / 2), sgst: fromPaise(r.gst - Math.round(r.gst / 2)), gst: fromPaise(r.gst), total: fromPaise(r.total) })),
      };
    }
    case 'managers': {
      const managers = await prisma.user.findMany({
        where: { role: { name: 'MANAGER' }, ...(branchId ? { branchId } : {}) },
        select: { id: true, name: true, email: true, branch: { select: { name: true } } },
      });
      const rows = managers.map((mgr) => {
        const mine = orders.filter((o) => o.acceptedById === mgr.id);
        const accSecs = mine.filter((o) => o.acceptedAt && o.placedAt).map((o) => (o.acceptedAt - o.placedAt) / 1000);
        return {
          name: mgr.name, email: mgr.email, branch: mgr.branch?.name || '-',
          accepted: mine.length,
          completed: mine.filter((o) => o.status === 'COMPLETED').length,
          cancelled: mine.filter((o) => o.status === 'CANCELLED').length,
          revenue: fromPaise(mine.reduce((s, o) => s + netPaise(o), 0)),
          avgAcceptMinutes: accSecs.length ? Math.round((accSecs.reduce((a, b) => a + b, 0) / accSecs.length / 60) * 10) / 10 : 0,
        };
      });
      return {
        title: 'Manager performance',
        columns: [
          { key: 'name', header: 'Manager' }, { key: 'email', header: 'Email' }, { key: 'branch', header: 'Branch' }, { key: 'accepted', header: 'Orders accepted' },
          { key: 'completed', header: 'Completed' }, { key: 'cancelled', header: 'Cancelled' }, { key: 'revenue', header: 'Revenue (₹)' }, { key: 'avgAcceptMinutes', header: 'Avg. accept time (min)' },
        ],
        rows,
      };
    }
    default:
      throw ApiError.badRequest('Unknown report type');
  }
};

export const reportToXlsx = async (report, { start, end }) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DineFlow';
  const ws = wb.addWorksheet(report.title.slice(0, 31));
  ws.addRow([report.title]).font = { bold: true, size: 14 };
  ws.addRow([`Period: ${dayKey(start)} to ${dayKey(end)}`]);
  ws.addRow([]);
  const header = ws.addRow(report.columns.map((c) => c.header));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEA580C' } }; });
  for (const r of report.rows) ws.addRow(report.columns.map((c) => r[c.key]));
  report.columns.forEach((c, i) => { ws.getColumn(i + 1).width = Math.max(12, c.header.length + 4); });
  return Buffer.from(await wb.xlsx.writeBuffer());
};

export const reportToPdf = (report, { start, end }) => {
  const doc = new PDFDocument({ size: 'A4', layout: report.columns.length > 6 ? 'landscape' : 'portrait', margin: 32 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  // PDFKit's built-in fonts have no ₹ glyph, so headers use "Rs."
  const headers = report.columns.map((c) => c.header.replace('₹', 'Rs.'));
  doc.fillColor('#EA580C').font('Helvetica-Bold').fontSize(18).text('DineFlow');
  doc.fillColor('#171717').fontSize(14).text(report.title);
  doc.font('Helvetica').fontSize(9).fillColor('#525252').text(`Period: ${dayKey(start)} to ${dayKey(end)} · Generated ${new Date().toLocaleString('en-IN')}`);
  doc.moveDown();

  const width = doc.page.width - 64;
  const colW = width / headers.length;
  const drawRow = (cells, bold) => {
    const y = doc.y;
    if (y > doc.page.height - 60) { doc.addPage(); }
    const yy = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor('#171717');
    let h = 0;
    cells.forEach((c, i) => {
      const text = c === null || c === undefined ? '-' : String(c);
      doc.text(text, 32 + i * colW, yy, { width: colW - 4 });
      h = Math.max(h, doc.heightOfString(text, { width: colW - 4 }));
    });
    doc.y = yy + h + 4;
    doc.moveTo(32, doc.y - 2).lineTo(32 + width, doc.y - 2).lineWidth(0.3).strokeColor('#E5E5E5').stroke();
  };
  drawRow(headers, true);
  for (const r of report.rows) drawRow(report.columns.map((c) => r[c.key]), false);
  if (!report.rows.length) doc.fontSize(10).text('No data for this period.');
  doc.end();
  return done;
};
