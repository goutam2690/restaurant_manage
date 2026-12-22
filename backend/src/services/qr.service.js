import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { randomToken } from '../utils/tokens.js';

export const tableMenuUrl = (token) => `${env.frontendUrl}/menu?table=${encodeURIComponent(token)}`;

/** Revokes existing tokens and issues a fresh, non-guessable one. */
export const issueTableToken = async (tableId, db = prisma) => {
  const now = new Date();
  await db.tableToken.updateMany({ where: { tableId, isActive: true }, data: { isActive: false, revokedAt: now } });
  return db.tableToken.create({ data: { tableId, token: randomToken(36) } });
};

export const getActiveToken = (tableId) =>
  prisma.tableToken.findFirst({ where: { tableId, isActive: true }, orderBy: { createdAt: 'desc' } });

export const qrPng = (url, width = 600) =>
  QRCode.toBuffer(url, { type: 'png', width, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#171717', light: '#FFFFFF' } });

export const qrDataUrl = (url) => QRCode.toDataURL(url, { width: 400, margin: 2, errorCorrectionLevel: 'M' });

/** Printable A4 PDF with one QR card per table (2 × 3 grid). */
export const tablesQrPdf = async (tables, restaurantName) => {
  const doc = new PDFDocument({ size: 'A4', margin: 36 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const cols = 2;
  const rows = 3;
  const cardW = (doc.page.width - 72 - 24) / cols;
  const cardH = (doc.page.height - 72 - 48) / rows;

  for (let i = 0; i < tables.length; i += 1) {
    const t = tables[i];
    const slot = i % (cols * rows);
    if (i > 0 && slot === 0) doc.addPage();
    const x = 36 + (slot % cols) * (cardW + 24);
    const y = 36 + Math.floor(slot / cols) * (cardH + 24);

    doc.roundedRect(x, y, cardW, cardH, 12).lineWidth(1).strokeColor('#EA580C').stroke();
    doc.fillColor('#EA580C').font('Helvetica-Bold').fontSize(14).text(restaurantName, x, y + 14, { width: cardW, align: 'center' });
    doc.fillColor('#171717').fontSize(22).text(`Table ${t.tableNumber}`, x, y + 34, { width: cardW, align: 'center' });
    if (t.token) {
      const png = await qrPng(tableMenuUrl(t.token), 400);
      const size = Math.min(cardW - 60, cardH - 110);
      doc.image(png, x + (cardW - size) / 2, y + 66, { width: size, height: size });
    } else {
      doc.fontSize(11).fillColor('#DC2626').text('QR code is inactive', x, y + cardH / 2, { width: cardW, align: 'center' });
    }
    doc.font('Helvetica').fontSize(10).fillColor('#525252').text('Scan to view the menu & order', x, y + cardH - 28, { width: cardW, align: 'center' });
  }
  if (!tables.length) doc.fontSize(14).text('No tables found.');
  doc.end();
  return done;
};
