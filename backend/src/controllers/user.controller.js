import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { audit } from '../services/audit.service.js';

const select = {
  id: true, name: true, email: true, phone: true, isActive: true, lastLoginAt: true, createdAt: true, branchId: true,
  role: { select: { name: true } },
  branch: { select: { id: true, name: true, restaurant: { select: { id: true, name: true } } } },
  _count: { select: { acceptedOrders: true } },
};

const shape = (u) => ({ ...u, role: u.role.name });

const roleId = async (name) => {
  const role = await prisma.role.findUnique({ where: { name } });
  if (!role) throw ApiError.badRequest(`Role ${name} does not exist. Run the database seed.`);
  return role.id;
};

export const listUsers = async (req, res) => {
  const where = {};
  if (req.query.role) where.role = { name: String(req.query.role) };
  if (req.query.branchId) where.branchId = Number(req.query.branchId);
  if (req.query.search) where.OR = [{ name: { contains: String(req.query.search) } }, { email: { contains: String(req.query.search) } }];
  const users = await prisma.user.findMany({ where, select, orderBy: { createdAt: 'desc' } });
  res.json({ success: true, data: users.map(shape) });
};

export const createUser = async (req, res) => {
  const { password, role, ...body } = req.valid.body;
  if (role !== 'ADMIN' && !body.branchId) throw ApiError.badRequest('Managers and kitchen staff must be assigned to a branch');
  const user = await prisma.user.create({
    data: { ...body, branchId: role === 'ADMIN' ? null : body.branchId, roleId: await roleId(role), passwordHash: await bcrypt.hash(password, 12) },
    select,
  });
  await audit(req, 'CREATE', 'User', user.id, { email: user.email, role });
  res.status(201).json({ success: true, data: shape(user) });
};

export const updateUser = async (req, res) => {
  const { id } = req.valid.params;
  const { role, ...body } = req.valid.body;
  const data = { ...body };
  if (role) data.roleId = await roleId(role);
  if (role === 'ADMIN') data.branchId = null;
  if (id === req.user.id && (role && role !== 'ADMIN')) throw ApiError.badRequest('You cannot remove your own admin role');
  const user = await prisma.user.update({ where: { id }, data, select });
  await audit(req, 'UPDATE', 'User', id, req.valid.body);
  res.json({ success: true, data: shape(user) });
};

export const setUserStatus = async (req, res) => {
  const { id } = req.valid.params;
  const { isActive } = req.valid.body;
  if (id === req.user.id && !isActive) throw ApiError.badRequest('You cannot deactivate your own account');
  const user = await prisma.user.update({ where: { id }, data: { isActive }, select });
  if (!isActive) await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(req, isActive ? 'ACTIVATE' : 'DEACTIVATE', 'User', id);
  res.json({ success: true, data: shape(user) });
};

export const adminResetPassword = async (req, res) => {
  const { id } = req.valid.params;
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(req.valid.body.password, 12) } }),
    prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await audit(req, 'ADMIN_RESET_PASSWORD', 'User', id);
  res.json({ success: true, message: 'Password has been reset' });
};

/** Manager activity: audit trail and orders handled. */
export const userActivity = async (req, res) => {
  const { id } = req.valid.params;
  const [user, logs, orders] = await Promise.all([
    prisma.user.findUnique({ where: { id }, select }),
    prisma.auditLog.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.order.findMany({
      where: { acceptedById: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalAmount: true, createdAt: true, table: { select: { tableNumber: true } } },
    }),
  ]);
  if (!user) throw ApiError.notFound('User not found');
  res.json({ success: true, data: { user: shape(user), logs, orders } });
};
