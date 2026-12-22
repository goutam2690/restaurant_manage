import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { fromPaise, percentOf, toPaise } from '../utils/money.js';

const isLive = (d, now) => d.isActive && (!d.startsAt || d.startsAt <= now) && (!d.endsAt || d.endsAt >= now);

const discountPaise = (d, basePaise) => {
  const v = d.discountType === 'PERCENT' ? percentOf(basePaise, d.value) : toPaise(d.value);
  return Math.min(Math.max(v, 0), basePaise);
};

/**
 * Validates a coupon for the restaurant and returns it (or throws a 400 with a clear reason).
 */
export const findValidCoupon = async (restaurantId, code, amountPaise, db = prisma) => {
  const coupon = await db.coupon.findUnique({
    where: { restaurantId_code: { restaurantId, code: code.trim().toUpperCase() } },
  });
  const now = new Date();
  if (!coupon || !coupon.isActive) throw ApiError.badRequest('Invalid coupon code');
  if (coupon.validFrom && coupon.validFrom > now) throw ApiError.badRequest('This coupon is not active yet');
  if (coupon.validTo && coupon.validTo < now) throw ApiError.badRequest('This coupon has expired');
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) throw ApiError.badRequest('This coupon has reached its usage limit');
  if (amountPaise < toPaise(coupon.minOrderAmount)) {
    throw ApiError.badRequest(`Coupon requires a minimum order of ₹${Number(coupon.minOrderAmount)}`);
  }
  return coupon;
};

/**
 * Computes the authoritative price of a cart using database prices only.
 * Client-supplied prices are never read.
 *
 * @param {number} restaurantId
 * @param {{menuItemId:number, quantity:number, optionIds?:number[], addonIds?:number[], specialInstructions?:string}[]} items
 * @param {{couponCode?: string}} opts
 */
export const priceCart = async (restaurantId, items, { couponCode } = {}, db = prisma) => {
  if (!items?.length) throw ApiError.badRequest('Your cart is empty');

  const [settings, menuItems, discounts] = await Promise.all([
    db.restaurantSetting.findUnique({ where: { restaurantId } }),
    db.menuItem.findMany({
      where: { id: { in: [...new Set(items.map((i) => i.menuItemId))] }, restaurantId },
      include: {
        category: true,
        addons: true,
        customizationGroups: { include: { options: true } },
      },
    }),
    db.discount.findMany({ where: { restaurantId, isActive: true } }),
  ]);

  const now = new Date();
  const liveDiscounts = discounts.filter((d) => isLive(d, now));
  const byId = new Map(menuItems.map((m) => [m.id, m]));
  const qtyByItem = new Map();

  const lines = items.map((input) => {
    const item = byId.get(input.menuItemId);
    if (!item) throw ApiError.badRequest('One of the items in your cart is no longer on the menu');
    if (!item.isAvailable || !item.category.isActive) throw ApiError.badRequest(`${item.name} is currently unavailable`);

    const qty = input.quantity;
    qtyByItem.set(item.id, (qtyByItem.get(item.id) || 0) + qty);
    if (item.stockQuantity !== null && qtyByItem.get(item.id) > item.stockQuantity) {
      throw ApiError.badRequest(
        item.stockQuantity > 0 ? `Only ${item.stockQuantity} × ${item.name} left in stock` : `${item.name} is out of stock`,
      );
    }

    const optionIds = [...new Set(input.optionIds || [])];
    const addonIds = [...new Set(input.addonIds || [])];
    const selections = [];
    let extrasPaise = 0;

    // Customization groups: validate every option belongs to this item and group rules hold.
    const optionLookup = new Map();
    for (const g of item.customizationGroups) for (const o of g.options) optionLookup.set(o.id, { group: g, option: o });
    for (const id of optionIds) {
      if (!optionLookup.has(id)) throw ApiError.badRequest(`Invalid customization selected for ${item.name}`);
    }
    for (const g of item.customizationGroups) {
      const chosen = g.options.filter((o) => optionIds.includes(o.id));
      if (chosen.some((o) => !o.isAvailable)) throw ApiError.badRequest(`A selected option for ${item.name} is unavailable`);
      if (g.isRequired && chosen.length === 0) throw ApiError.badRequest(`Please choose ${g.name} for ${item.name}`);
      if (g.selectionType === 'SINGLE' && chosen.length > 1) throw ApiError.badRequest(`Choose only one ${g.name} for ${item.name}`);
      if (g.selectionType === 'MULTIPLE' && g.maxSelect && chosen.length > g.maxSelect) {
        throw ApiError.badRequest(`Choose at most ${g.maxSelect} ${g.name} for ${item.name}`);
      }
      for (const o of chosen) {
        extrasPaise += toPaise(o.priceDelta);
        selections.push({ type: 'OPTION', groupName: g.name, name: o.name, price: Number(o.priceDelta) });
      }
    }

    for (const id of addonIds) {
      const addon = item.addons.find((a) => a.id === id);
      if (!addon) throw ApiError.badRequest(`Invalid add-on selected for ${item.name}`);
      if (!addon.isAvailable) throw ApiError.badRequest(`${addon.name} is currently unavailable`);
      extrasPaise += toPaise(addon.price);
      selections.push({ type: 'ADDON', groupName: 'Add-ons', name: addon.name, price: Number(addon.price) });
    }

    const basePaise = toPaise(item.discountedPrice ?? item.price);
    const unitPaise = basePaise + extrasPaise;
    const linePaise = unitPaise * qty;

    // Best item/category-level automatic discount.
    const itemDiscounts = liveDiscounts.filter((d) => d.menuItemId === item.id || (d.categoryId && d.categoryId === item.categoryId));
    const lineDiscountPaise = itemDiscounts.reduce((best, d) => Math.max(best, discountPaise(d, linePaise)), 0);

    return {
      menuItemId: item.id,
      itemName: item.name,
      categoryName: item.category.name,
      imageUrl: item.imageUrl,
      isVeg: item.isVeg,
      prepTimeMinutes: item.prepTimeMinutes,
      quantity: qty,
      unitBasePrice: fromPaise(basePaise),
      unitPrice: fromPaise(unitPaise),
      lineTotal: fromPaise(linePaise),
      specialInstructions: input.specialInstructions?.trim() || null,
      selections,
      _linePaise: linePaise,
      _lineDiscountPaise: lineDiscountPaise,
    };
  });

  const subtotalPaise = lines.reduce((s, l) => s + l._linePaise, 0);
  const breakdown = [];
  let discount = lines.reduce((s, l) => s + l._lineDiscountPaise, 0);
  if (discount > 0) breakdown.push({ label: 'Item offers', amount: fromPaise(discount) });

  // Best order-level automatic discount.
  const orderLevel = liveDiscounts
    .filter((d) => !d.menuItemId && !d.categoryId && subtotalPaise >= toPaise(d.minOrderAmount))
    .map((d) => ({ d, amount: discountPaise(d, subtotalPaise - discount) }))
    .sort((a, b) => b.amount - a.amount)[0];
  if (orderLevel && orderLevel.amount > 0) {
    discount += orderLevel.amount;
    breakdown.push({ label: orderLevel.d.name, amount: fromPaise(orderLevel.amount) });
  }

  let coupon = null;
  if (couponCode) {
    coupon = await findValidCoupon(restaurantId, couponCode, subtotalPaise - discount, db);
    let c = discountPaise(coupon, subtotalPaise - discount);
    if (coupon.maxDiscount !== null) c = Math.min(c, toPaise(coupon.maxDiscount));
    discount += c;
    breakdown.push({ label: `Coupon ${coupon.code}`, amount: fromPaise(c) });
  }

  discount = Math.min(discount, subtotalPaise);
  const taxablePaise = subtotalPaise - discount;
  const gstPercent = Number(settings?.gstPercent ?? 0);
  const servicePercent = Number(settings?.serviceChargePercent ?? 0);
  const gstPaise = percentOf(taxablePaise, gstPercent);
  const servicePaise = percentOf(taxablePaise, servicePercent);
  const totalPaise = taxablePaise + gstPaise + servicePaise;

  return {
    lines: lines.map(({ _linePaise, _lineDiscountPaise, ...l }) => l),
    subtotal: fromPaise(subtotalPaise),
    discountAmount: fromPaise(discount),
    discountBreakdown: breakdown,
    coupon: coupon ? { id: coupon.id, code: coupon.code } : null,
    gstPercent,
    gstAmount: fromPaise(gstPaise),
    serviceChargePercent: servicePercent,
    serviceChargeAmount: fromPaise(servicePaise),
    totalAmount: fromPaise(totalPaise),
    totalPaise,
    estimatedPrepMinutes: Math.max(...lines.map((l) => l.prepTimeMinutes)) + (lines.length > 3 ? 5 : 0),
  };
};
