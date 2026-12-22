import { prisma } from '../config/prisma.js';
import { audit } from '../services/audit.service.js';

const crud = (model, entity, include) => ({
  list: async (req, res) => {
    const where = req.query.restaurantId ? { restaurantId: Number(req.query.restaurantId) } : {};
    const data = await prisma[model].findMany({ where, include, orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data });
  },
  create: async (req, res) => {
    const data = await prisma[model].create({ data: req.valid.body, include });
    await audit(req, 'CREATE', entity, data.id, req.valid.body);
    res.status(201).json({ success: true, data });
  },
  update: async (req, res) => {
    const { id } = req.valid.params;
    const { restaurantId, ...rest } = req.valid.body;
    const data = await prisma[model].update({ where: { id }, data: rest, include });
    await audit(req, 'UPDATE', entity, id, rest);
    res.json({ success: true, data });
  },
  remove: async (req, res) => {
    const { id } = req.valid.params;
    await prisma[model].delete({ where: { id } });
    await audit(req, 'DELETE', entity, id);
    res.json({ success: true, message: `${entity} deleted` });
  },
});

export const coupons = crud('coupon', 'Coupon', { _count: { select: { orders: true } } });
export const discounts = crud('discount', 'Discount', { category: { select: { id: true, name: true } }, menuItem: { select: { id: true, name: true } } });
