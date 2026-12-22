import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { randomToken } from '../utils/tokens.js';
import { signCustomerToken } from '../services/token.service.js';

const sessionPayload = (session, table, restaurant) => ({
  session: { id: session.publicId, expiresAt: session.expiresAt },
  table: { id: table.id, tableNumber: table.tableNumber, label: table.label, capacity: table.capacity },
  branch: { id: table.branch.id, name: table.branch.name, openingTime: table.branch.openingTime, closingTime: table.branch.closingTime },
  restaurant: {
    id: restaurant.id,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl,
    bannerUrl: restaurant.bannerUrl,
    description: restaurant.description,
    phone: restaurant.phone,
    address: restaurant.address,
  },
});

/**
 * QR entry point. Validates the table token and issues a customer session token.
 * The table is identified only by the unguessable token – never by a table number.
 */
export const startSession = async (req, res) => {
  const { token } = req.valid.body;
  const tableToken = await prisma.tableToken.findUnique({
    where: { token },
    include: { table: { include: { branch: { include: { restaurant: { include: { settings: true } } } } } } },
  });
  if (!tableToken || !tableToken.isActive) {
    throw ApiError.notFound('This QR code is not valid anymore. Please ask the staff for help.');
  }
  const { table } = tableToken;
  const restaurant = table.branch.restaurant;
  if (!table.isActive) throw ApiError.badRequest('This table is not taking orders right now.');
  if (!table.branch.isActive || !restaurant.isActive) throw ApiError.badRequest('The restaurant is not taking orders right now.');

  const minutes = restaurant.settings?.sessionDurationMinutes ?? 240;
  const expiresAt = new Date(Date.now() + minutes * 60 * 1000);
  const session = await prisma.tableSession.create({
    data: {
      publicId: randomToken(24),
      tableId: table.id,
      tableTokenId: tableToken.id,
      expiresAt,
      userAgent: req.headers['user-agent']?.slice(0, 500),
      ip: req.ip,
    },
  });

  res.status(201).json({
    success: true,
    data: { sessionToken: signCustomerToken(session, expiresAt), ...sessionPayload(session, table, restaurant), settings: publicSettings(restaurant.settings) },
  });
};

export const publicSettings = (s) => ({
  currency: s?.currency || 'INR',
  gstPercent: Number(s?.gstPercent ?? 0),
  serviceChargePercent: Number(s?.serviceChargePercent ?? 0),
  onlinePaymentEnabled: s?.onlinePaymentEnabled ?? true,
  cashPaymentEnabled: s?.cashPaymentEnabled ?? true,
  welcomeMessage: s?.welcomeMessage || null,
  offerText: s?.offerText || null,
});

/** Lets the customer app check whether its stored session is still usable. */
export const currentSession = async (req, res) => {
  const session = await prisma.tableSession.findUnique({
    where: { id: req.customer.sessionId },
    include: { table: { include: { branch: { include: { restaurant: { include: { settings: true } } } } } } },
  });
  res.json({
    success: true,
    data: {
      active: req.customer.active,
      ...sessionPayload(session, session.table, session.table.branch.restaurant),
      settings: publicSettings(session.table.branch.restaurant.settings),
    },
  });
};
