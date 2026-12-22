import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { audit } from '../services/audit.service.js';
import { verifyCustomerToken } from '../middleware/auth.js';
import { publicSettings } from './tableSession.controller.js';

const itemInclude = {
  category: { select: { id: true, name: true } },
  addons: { orderBy: { id: 'asc' } },
  customizationGroups: { orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }], include: { options: { orderBy: { id: 'asc' } } } },
};

const resolveRestaurantId = async (req) => {
  const sessionToken = req.headers['x-table-session'];
  if (sessionToken) {
    const c = await verifyCustomerToken(sessionToken);
    return c.restaurantId;
  }
  if (req.query.restaurantId) return Number(req.query.restaurantId);
  if (req.user?.restaurantId) return req.user.restaurantId;
  const first = await prisma.restaurant.findFirst({ where: { isActive: true }, orderBy: { id: 'asc' }, select: { id: true } });
  if (!first) throw ApiError.notFound('No restaurant has been set up yet');
  return first.id;
};

/** Public customer menu: active categories with their items (unavailable items are flagged, not hidden). */
export const getPublicMenu = async (req, res) => {
  const restaurantId = await resolveRestaurantId(req);
  const restaurant = await prisma.restaurant.findUnique({ where: { id: restaurantId }, include: { settings: true } });
  if (!restaurant || !restaurant.isActive) throw ApiError.notFound('Restaurant not found');

  const [categories, items, discounts] = await Promise.all([
    prisma.category.findMany({ where: { restaurantId, isActive: true }, orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }] }),
    prisma.menuItem.findMany({
      where: { restaurantId, category: { isActive: true } },
      include: {
        addons: { where: { isAvailable: true }, orderBy: { id: 'asc' } },
        customizationGroups: {
          orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
          include: { options: { where: { isAvailable: true }, orderBy: { id: 'asc' } } },
        },
      },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.discount.findMany({ where: { restaurantId, isActive: true, OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }] } }),
  ]);

  res.json({
    success: true,
    data: {
      restaurant: { id: restaurant.id, name: restaurant.name, description: restaurant.description, logoUrl: restaurant.logoUrl, bannerUrl: restaurant.bannerUrl, phone: restaurant.phone, address: restaurant.address },
      settings: publicSettings(restaurant.settings),
      categories,
      items: items.map((i) => ({ ...i, isAvailable: i.isAvailable && (i.stockQuantity === null || i.stockQuantity > 0) })),
      offers: discounts.filter((d) => !d.startsAt || d.startsAt <= new Date()).map((d) => ({ id: d.id, name: d.name, discountType: d.discountType, value: d.value, minOrderAmount: d.minOrderAmount })),
    },
  });
};

// ── Categories ──

export const listCategories = async (req, res) => {
  const restaurantId = await resolveRestaurantId(req);
  const data = await prisma.category.findMany({
    where: { restaurantId },
    include: { _count: { select: { menuItems: true } } },
    orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
  });
  res.json({ success: true, data });
};

export const createCategory = async (req, res) => {
  const body = req.valid.body;
  if (body.displayOrder === undefined) {
    const max = await prisma.category.aggregate({ where: { restaurantId: body.restaurantId }, _max: { displayOrder: true } });
    body.displayOrder = (max._max.displayOrder ?? -1) + 1;
  }
  const data = await prisma.category.create({ data: body });
  await audit(req, 'CREATE', 'Category', data.id, { name: data.name });
  res.status(201).json({ success: true, data });
};

export const updateCategory = async (req, res) => {
  const { id } = req.valid.params;
  const { restaurantId, ...rest } = req.valid.body;
  const data = await prisma.category.update({ where: { id }, data: rest });
  await audit(req, 'UPDATE', 'Category', id, rest);
  res.json({ success: true, data });
};

export const reorderCategories = async (req, res) => {
  await prisma.$transaction(req.valid.body.items.map((i) => prisma.category.update({ where: { id: i.id }, data: { displayOrder: i.displayOrder } })));
  res.json({ success: true, message: 'Order updated' });
};

export const deleteCategory = async (req, res) => {
  const { id } = req.valid.params;
  const count = await prisma.menuItem.count({ where: { categoryId: id } });
  if (count) throw ApiError.conflict(`Move or delete the ${count} item(s) in this category first`);
  await prisma.category.delete({ where: { id } });
  await audit(req, 'DELETE', 'Category', id);
  res.json({ success: true, message: 'Category deleted' });
};

// ── Items ──

export const listItems = async (req, res) => {
  const restaurantId = await resolveRestaurantId(req);
  const { categoryId, search, availability } = req.query;
  const data = await prisma.menuItem.findMany({
    where: {
      restaurantId,
      ...(categoryId ? { categoryId: Number(categoryId) } : {}),
      ...(search ? { name: { contains: String(search) } } : {}),
      ...(availability === 'available' ? { isAvailable: true } : availability === 'unavailable' ? { isAvailable: false } : {}),
    },
    include: itemInclude,
    orderBy: [{ category: { displayOrder: 'asc' } }, { displayOrder: 'asc' }, { name: 'asc' }],
  });
  res.json({ success: true, data });
};

export const getItem = async (req, res) => {
  const data = await prisma.menuItem.findUnique({ where: { id: req.valid.params.id }, include: itemInclude });
  if (!data) throw ApiError.notFound('Menu item not found');
  res.json({ success: true, data });
};

const assertCategory = async (restaurantId, categoryId) => {
  const cat = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!cat || cat.restaurantId !== restaurantId) throw ApiError.badRequest('Category does not belong to this restaurant');
};

const groupData = (g, i) => ({
  name: g.name,
  selectionType: g.selectionType,
  isRequired: g.isRequired ?? false,
  maxSelect: g.selectionType === 'MULTIPLE' ? g.maxSelect ?? null : 1,
  displayOrder: g.displayOrder ?? i,
});
const optionData = (o) => ({ name: o.name, priceDelta: o.priceDelta ?? 0, isDefault: o.isDefault ?? false, isAvailable: o.isAvailable ?? true });
const addonData = (a) => ({ name: a.name, price: a.price, isAvailable: a.isAvailable ?? true });

export const createItem = async (req, res) => {
  const { customizationGroups = [], addons = [], ...body } = req.valid.body;
  await assertCategory(body.restaurantId, body.categoryId);
  const data = await prisma.menuItem.create({
    data: {
      ...body,
      addons: { create: addons.map(addonData) },
      customizationGroups: {
        create: customizationGroups.map((g, i) => ({ ...groupData(g, i), options: { create: g.options.map(optionData) } })),
      },
    },
    include: itemInclude,
  });
  await audit(req, 'CREATE', 'MenuItem', data.id, { name: data.name, price: body.price });
  res.status(201).json({ success: true, data });
};

/**
 * Updates an item and syncs its customization groups/options and add-ons by id,
 * so ids referenced by customers' carts stay stable when unchanged.
 */
export const updateItem = async (req, res) => {
  const { id } = req.valid.params;
  const { customizationGroups, addons, restaurantId, ...body } = req.valid.body;
  const existing = await prisma.menuItem.findUnique({ where: { id }, include: { customizationGroups: { include: { options: true } }, addons: true } });
  if (!existing) throw ApiError.notFound('Menu item not found');
  await assertCategory(existing.restaurantId, body.categoryId);

  await prisma.$transaction(async (tx) => {
    await tx.menuItem.update({ where: { id }, data: { ...body, discountedPrice: body.discountedPrice ?? null, stockQuantity: body.stockQuantity ?? null } });

    if (addons) {
      const keep = addons.filter((a) => a.id && existing.addons.some((e) => e.id === a.id)).map((a) => a.id);
      await tx.menuAddon.deleteMany({ where: { menuItemId: id, id: { notIn: keep } } });
      for (const a of addons) {
        if (a.id && keep.includes(a.id)) await tx.menuAddon.update({ where: { id: a.id }, data: addonData(a) });
        else await tx.menuAddon.create({ data: { ...addonData(a), menuItemId: id } });
      }
    }

    if (customizationGroups) {
      const keepGroups = customizationGroups.filter((g) => g.id && existing.customizationGroups.some((e) => e.id === g.id)).map((g) => g.id);
      await tx.customizationGroup.deleteMany({ where: { menuItemId: id, id: { notIn: keepGroups } } });
      for (const [i, g] of customizationGroups.entries()) {
        if (g.id && keepGroups.includes(g.id)) {
          await tx.customizationGroup.update({ where: { id: g.id }, data: groupData(g, i) });
          const prev = existing.customizationGroups.find((e) => e.id === g.id);
          const keepOpts = g.options.filter((o) => o.id && prev.options.some((p) => p.id === o.id)).map((o) => o.id);
          await tx.customizationOption.deleteMany({ where: { groupId: g.id, id: { notIn: keepOpts } } });
          for (const o of g.options) {
            if (o.id && keepOpts.includes(o.id)) await tx.customizationOption.update({ where: { id: o.id }, data: optionData(o) });
            else await tx.customizationOption.create({ data: { ...optionData(o), groupId: g.id } });
          }
        } else {
          await tx.customizationGroup.create({ data: { ...groupData(g, i), menuItemId: id, options: { create: g.options.map(optionData) } } });
        }
      }
    }
  });

  const data = await prisma.menuItem.findUnique({ where: { id }, include: itemInclude });
  await audit(req, 'UPDATE', 'MenuItem', id, { name: data.name, price: body.price, oldPrice: Number(existing.price) });
  res.json({ success: true, data });
};

export const setItemAvailability = async (req, res) => {
  const { id } = req.valid.params;
  const data = await prisma.menuItem.update({ where: { id }, data: { isAvailable: req.valid.body.isAvailable }, include: itemInclude });
  await audit(req, 'UPDATE_AVAILABILITY', 'MenuItem', id, req.valid.body);
  res.json({ success: true, data });
};

export const deleteItem = async (req, res) => {
  const { id } = req.valid.params;
  await prisma.menuItem.delete({ where: { id } });
  await audit(req, 'DELETE', 'MenuItem', id);
  res.json({ success: true, message: 'Menu item deleted' });
};
