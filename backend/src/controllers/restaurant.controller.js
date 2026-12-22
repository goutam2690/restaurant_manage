import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { randomToken } from '../utils/tokens.js';
import { audit } from '../services/audit.service.js';

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60) || 'restaurant';

const include = {
  settings: true,
  branches: { orderBy: { createdAt: 'asc' }, include: { _count: { select: { tables: true, staff: true } } } },
  _count: { select: { categories: true, menuItems: true } },
};

export const listRestaurants = async (req, res) => {
  const where = req.user.role === 'ADMIN' ? {} : { id: req.user.restaurantId ?? -1 };
  const data = await prisma.restaurant.findMany({ where, include, orderBy: { createdAt: 'asc' } });
  res.json({ success: true, data });
};

export const getRestaurant = async (req, res) => {
  const { id } = req.valid.params;
  if (req.user.role !== 'ADMIN' && req.user.restaurantId !== id) throw ApiError.forbidden();
  const data = await prisma.restaurant.findUnique({ where: { id }, include });
  if (!data) throw ApiError.notFound('Restaurant not found');
  res.json({ success: true, data });
};

export const createRestaurant = async (req, res) => {
  const body = req.valid.body;
  let slug = slugify(body.name);
  if (await prisma.restaurant.findUnique({ where: { slug } })) slug = `${slug}-${randomToken(3).toLowerCase()}`;
  const data = await prisma.restaurant.create({ data: { ...body, slug, settings: { create: {} } }, include });
  await audit(req, 'CREATE', 'Restaurant', data.id, { name: data.name });
  res.status(201).json({ success: true, data });
};

export const updateRestaurant = async (req, res) => {
  const { id } = req.valid.params;
  const data = await prisma.restaurant.update({ where: { id }, data: req.valid.body, include });
  await audit(req, 'UPDATE', 'Restaurant', id, req.valid.body);
  res.json({ success: true, data });
};

export const updateSettings = async (req, res) => {
  const { id } = req.valid.params;
  const data = await prisma.restaurantSetting.upsert({
    where: { restaurantId: id },
    create: { restaurantId: id, ...req.valid.body },
    update: req.valid.body,
  });
  await audit(req, 'UPDATE_SETTINGS', 'Restaurant', id, req.valid.body);
  res.json({ success: true, data });
};

// ── Branches ──

export const listBranches = async (req, res) => {
  const where = {};
  if (req.user.role !== 'ADMIN') where.id = req.user.branchId ?? -1;
  if (req.query.restaurantId) where.restaurantId = Number(req.query.restaurantId);
  const data = await prisma.branch.findMany({
    where,
    include: { restaurant: { select: { id: true, name: true } }, _count: { select: { tables: true, staff: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ success: true, data });
};

export const createBranch = async (req, res) => {
  const data = await prisma.branch.create({ data: req.valid.body });
  await audit(req, 'CREATE', 'Branch', data.id, { name: data.name });
  res.status(201).json({ success: true, data });
};

export const updateBranch = async (req, res) => {
  const { id } = req.valid.params;
  const { restaurantId, ...rest } = req.valid.body;
  const data = await prisma.branch.update({ where: { id }, data: rest });
  await audit(req, 'UPDATE', 'Branch', id, rest);
  res.json({ success: true, data });
};

export const deleteBranch = async (req, res) => {
  const { id } = req.valid.params;
  const orders = await prisma.order.count({ where: { branchId: id } });
  if (orders) throw ApiError.conflict('This branch has order history. Deactivate it instead of deleting.');
  await prisma.branch.delete({ where: { id } });
  await audit(req, 'DELETE', 'Branch', id);
  res.json({ success: true, message: 'Branch deleted' });
};
