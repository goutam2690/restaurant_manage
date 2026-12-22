import PDFDocument from 'pdfkit';

const rs = (v) => `Rs. ${Number(v).toFixed(2)}`;

/** Generates a GST invoice PDF for an order. */
export const invoicePdf = (order, restaurant) => {
  const doc = new PDFDocument({ size: 'A5', margin: 28 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  const W = doc.page.width - 56;

  doc.fillColor('#EA580C').font('Helvetica-Bold').fontSize(16).text(restaurant.name, { align: 'center' });
  doc.fillColor('#525252').font('Helvetica').fontSize(8);
  if (restaurant.address) doc.text(restaurant.address, { align: 'center' });
  if (restaurant.phone) doc.text(`Phone: ${restaurant.phone}`, { align: 'center' });
  doc.moveDown(0.6);
  doc.fillColor('#171717').font('Helvetica-Bold').fontSize(11).text(order.paymentStatus === 'PAID' ? 'TAX INVOICE' : 'BILL (UNPAID)', { align: 'center' });
  doc.moveDown(0.5);

  doc.font('Helvetica').fontSize(8.5);
  doc.text(`Order: ${order.orderNumber}`);
  doc.text(`Date: ${new Date(order.placedAt || order.createdAt).toLocaleString('en-IN')}`);
  doc.text(`Branch: ${order.branch.name}   Table: ${order.table.tableNumber}`);
  if (order.customerName) doc.text(`Customer: ${order.customerName}${order.customerPhone ? ` (${order.customerPhone})` : ''}`);
  doc.moveDown(0.5);

  const line = () => { doc.moveTo(28, doc.y).lineTo(28 + W, doc.y).lineWidth(0.5).strokeColor('#D4D4D4').stroke(); doc.moveDown(0.3); };
  const row = (a, b, c, d, bold) => {
    const y = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#171717');
    doc.text(a, 28, y, { width: W * 0.52 });
    const h = doc.y - y;
    doc.text(b, 28 + W * 0.52, y, { width: W * 0.12, align: 'right' });
    doc.text(c, 28 + W * 0.64, y, { width: W * 0.17, align: 'right' });
    doc.text(d, 28 + W * 0.81, y, { width: W * 0.19, align: 'right' });
    doc.y = y + Math.max(h, 11);
  };

  line();
  row('Item', 'Qty', 'Rate', 'Amount', true);
  line();
  for (const i of order.items) {
    const extras = i.addons.map((a) => a.name).join(', ');
    row(`${i.itemName}${extras ? `\n  + ${extras}` : ''}`, String(i.quantity), Number(i.unitPrice).toFixed(2), Number(i.lineTotal).toFixed(2));
  }
  line();
  const total = (label, value, bold) => {
    const y = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 10 : 8.5);
    doc.text(label, 28, y, { width: W * 0.7, align: 'right' });
    doc.text(value, 28 + W * 0.7, y, { width: W * 0.3, align: 'right' });
    doc.moveDown(0.2);
  };
  total('Subtotal', rs(order.subtotal));
  if (Number(order.discountAmount) > 0) total('Discount', `- ${rs(order.discountAmount)}`);
  const half = Number(order.gstPercent) / 2;
  total(`CGST (${half}%)`, rs(Number(order.gstAmount) / 2));
  total(`SGST (${half}%)`, rs(Number(order.gstAmount) / 2));
  if (Number(order.serviceChargeAmount) > 0) total(`Service charge (${Number(order.serviceChargePercent)}%)`, rs(order.serviceChargeAmount));
  line();
  total('Grand total', rs(order.totalAmount), true);
  doc.moveDown(0.5);
  doc.font('Helvetica').fontSize(8).fillColor('#525252');
  const pay = order.payment;
  doc.text(`Payment: ${order.paymentMethod === 'CASH' ? 'Cash at counter' : `Online${pay?.method ? ` (${pay.method.toUpperCase()})` : ''}`} – ${order.paymentStatus}`);
  if (pay?.razorpayPaymentId) doc.text(`Transaction ID: ${pay.razorpayPaymentId}`);
  doc.moveDown();
  doc.fillColor('#EA580C').text('Thank you for dining with us!', { align: 'center' });
  doc.end();
  return done;
};
