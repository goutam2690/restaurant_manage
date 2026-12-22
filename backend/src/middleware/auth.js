import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

const bearer = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

export const verifyStaffToken = async (token) => {
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.accessSecret);
  } catch {
    throw ApiError.unauthorized('Invalid or expired access token');
  }
  if (payload.type !== 'staff') throw ApiError.unauthorized('Invalid access token');
  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
    include: { role: true, branch: { select: { id: true, name: true, restaurantId: true, isActive: true } } },
  });
  if (!user || !user.isActive) throw ApiError.unauthorized('Account is inactive or no longer exists');
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role.name,
    branchId: user.branchId,
    restaurantId: user.branch?.restaurantId ?? null,
  };
};

export const verifyCustomerToken = async (token) => {
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.customerSecret);
  } catch {
    throw ApiError.unauthorized('Your table session has expired. Please scan the QR code again.');
  }
  if (payload.type !== 'customer') throw ApiError.unauthorized('Invalid table session');
  const session = await prisma.tableSession.findUnique({
    where: { publicId: payload.sid },
    include: { table: { include: { branch: true } } },
  });
  if (!session) throw ApiError.unauthorized('Table session not found. Please scan the QR code again.');
  const active = session.status === 'ACTIVE' && session.expiresAt > new Date();
  return {
    sessionId: session.id,
    sessionPublicId: session.publicId,
    tableId: session.tableId,
    tableNumber: session.table.tableNumber,
    branchId: session.table.branchId,
    restaurantId: session.table.branch.restaurantId,
    active,
  };
};

/** Staff (admin / manager / kitchen) authentication. */
export const authenticate = async (req, _res, next) => {
  const token = bearer(req);
  if (!token) throw ApiError.unauthorized();
  req.user = await verifyStaffToken(token);
  next();
};

/** Customer table-session authentication. `requireActive` rejects closed/expired sessions. */
export const authenticateCustomer = ({ requireActive = true } = {}) => async (req, _res, next) => {
  const token = req.headers['x-table-session'] || bearer(req);
  if (!token) throw ApiError.unauthorized('Please scan the QR code on your table to continue.');
  const customer = await verifyCustomerToken(token);
  if (requireActive && !customer.active) {
    throw ApiError.unauthorized('Your table session has ended. Please scan the QR code again.');
  }
  req.customer = customer;
  next();
};

/** Accepts either a staff token (Authorization) or a customer session (X-Table-Session). */
export const authenticateAny = async (req, _res, next) => {
  const customerToken = req.headers['x-table-session'];
  const token = bearer(req);
  if (token) {
    try {
      req.user = await verifyStaffToken(token);
      return next();
    } catch (err) {
      if (!customerToken) throw err;
    }
  }
  if (customerToken) {
    req.customer = await verifyCustomerToken(customerToken);
    return next();
  }
  throw ApiError.unauthorized();
};

export const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  if (!roles.includes(req.user.role)) throw ApiError.forbidden();
  next();
};

/**
 * Returns the branch id a staff member may act on.
 * Managers / kitchen staff are always pinned to their assigned branch;
 * admins may pass any branch (or none, meaning "all").
 */
export const resolveBranchId = (req, requested) => {
  const reqId = requested !== undefined && requested !== null && requested !== '' ? Number(requested) : undefined;
  if (req.user.role === 'ADMIN') return reqId;
  if (!req.user.branchId) throw ApiError.forbidden('Your account is not assigned to a branch');
  if (reqId && reqId !== req.user.branchId) throw ApiError.forbidden('You can only access your assigned branch');
  return req.user.branchId;
};

/** Throws unless the staff member may act on the given branch. */
export const assertBranchAccess = (req, branchId) => {
  if (req.user.role === 'ADMIN') return;
  if (req.user.branchId !== branchId) throw ApiError.forbidden('You can only access your assigned branch');
};
