import { z } from 'zod';

const id = z.coerce.number().int().positive();
const money = z.coerce.number().min(0).max(1000000);
const optStr = (max = 255) => z.string().trim().max(max).optional().nullable().transform((v) => (v === '' ? null : v));
const optUrl = z.string().trim().max(1024).optional().nullable().transform((v) => (v === '' ? null : v));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24h) format');
const bool = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);
const password = z.string().min(8, 'Password must be at least 8 characters').max(100)
  .regex(/[A-Za-z]/, 'Password must contain a letter').regex(/\d/, 'Password must contain a number');

export const idParam = z.object({ id });

// ── Auth ──
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
  portal: z.enum(['admin', 'manager', 'kitchen']).optional(),
});
export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') });
export const resetSchema = z.object({ token: z.string().min(20), password });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });

// ── Restaurant / branch ──
export const restaurantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optStr(2000),
  logoUrl: optUrl,
  bannerUrl: optUrl,
  email: z.string().trim().email().optional().nullable().or(z.literal('').transform(() => null)),
  phone: optStr(30),
  address: optStr(500),
  isActive: bool.optional(),
});
export const settingsSchema = z.object({
  currency: z.string().trim().length(3).optional(),
  gstPercent: z.coerce.number().min(0).max(50).optional(),
  serviceChargePercent: z.coerce.number().min(0).max(30).optional(),
  dineInEnabled: bool.optional(),
  takeawayEnabled: bool.optional(),
  onlinePaymentEnabled: bool.optional(),
  cashPaymentEnabled: bool.optional(),
  allowManualTableSelect: bool.optional(),
  sessionDurationMinutes: z.coerce.number().int().min(30).max(1440).optional(),
  welcomeMessage: optStr(500),
  offerText: optStr(500),
});
export const branchSchema = z.object({
  restaurantId: id,
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().toUpperCase().min(2).max(20).regex(/^[A-Z0-9-]+$/, 'Code may contain letters, numbers and dashes'),
  address: optStr(500),
  city: optStr(100),
  phone: optStr(30),
  openingTime: time.optional(),
  closingTime: time.optional(),
  isActive: bool.optional(),
});

// ── Tables ──
export const tableSchema = z.object({
  branchId: id,
  tableNumber: z.string().trim().toUpperCase().min(1).max(20).regex(/^[A-Z0-9-]+$/, 'Use letters, numbers and dashes only'),
  label: optStr(60),
  capacity: z.coerce.number().int().min(1).max(50).default(4),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'NEEDS_CLEANING']).optional(),
  isActive: bool.optional(),
});
export const tableStatusSchema = z.object({ status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'NEEDS_CLEANING']) });
export const qrStatusSchema = z.object({ isActive: bool });
export const tableSessionSchema = z.object({ token: z.string().trim().min(10).max(96) });

// ── Menu ──
export const categorySchema = z.object({
  restaurantId: id,
  name: z.string().trim().min(2).max(80),
  description: optStr(500),
  imageUrl: optUrl,
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: bool.optional(),
});
export const reorderSchema = z.object({ items: z.array(z.object({ id, displayOrder: z.coerce.number().int().min(0) })).min(1) });

const optionSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(80),
  priceDelta: z.coerce.number().min(-100000).max(100000).default(0),
  isDefault: bool.optional(),
  isAvailable: bool.optional(),
});
const groupSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(80),
  selectionType: z.enum(['SINGLE', 'MULTIPLE']).default('SINGLE'),
  isRequired: bool.optional(),
  maxSelect: z.coerce.number().int().min(1).max(20).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  options: z.array(optionSchema).min(1, 'Each customization group needs at least one option'),
});
const addonSchema = z.object({ id: id.optional(), name: z.string().trim().min(1).max(80), price: money, isAvailable: bool.optional() });

export const menuItemSchema = z.object({
  restaurantId: id,
  categoryId: id,
  name: z.string().trim().min(2).max(120),
  imageUrl: optUrl,
  shortDescription: optStr(255),
  description: optStr(5000),
  price: money.refine((v) => v > 0, 'Price must be greater than 0'),
  discountedPrice: money.optional().nullable(),
  isVeg: bool.default(true),
  prepTimeMinutes: z.coerce.number().int().min(1).max(240).default(15),
  isBestseller: bool.optional(),
  isRecommended: bool.optional(),
  isAvailable: bool.optional(),
  stockQuantity: z.coerce.number().int().min(0).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  customizationGroups: z.array(groupSchema).optional(),
  addons: z.array(addonSchema).optional(),
}).refine((d) => d.discountedPrice === null || d.discountedPrice === undefined || d.discountedPrice < d.price, {
  message: 'Discounted price must be lower than the price', path: ['discountedPrice'],
});
export const availabilitySchema = z.object({ isAvailable: bool });

// ── Orders ──
const cartItem = z.object({
  menuItemId: id,
  quantity: z.coerce.number().int().min(1).max(50),
  optionIds: z.array(id).max(30).optional(),
  addonIds: z.array(id).max(30).optional(),
  specialInstructions: z.string().trim().max(300).optional().nullable(),
});
export const quoteSchema = z.object({
  items: z.array(cartItem).min(1, 'Your cart is empty').max(50),
  couponCode: z.string().trim().max(40).optional().nullable().transform((v) => v || undefined),
});
export const createOrderSchema = quoteSchema.extend({
  idempotencyKey: z.string().trim().min(10).max(100),
  paymentMethod: z.enum(['ONLINE', 'CASH']).default('ONLINE'),
  customerName: z.string().trim().max(80).optional().nullable(),
  customerPhone: z.string().trim().regex(/^[0-9+\-\s]{7,15}$/, 'Enter a valid phone number').optional().nullable().or(z.literal('').transform(() => null)),
  notes: z.string().trim().max(500).optional().nullable(),
});
export const orderStatusSchema = z.object({
  status: z.enum(['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED']),
  reason: z.string().trim().max(500).optional(),
});
export const cancelSchema = z.object({ reason: z.string().trim().min(3, 'Please give a reason').max(500) });
export const collectCashSchema = z.object({ amount: money });
export const orderListQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.string().optional(),
  paymentStatus: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED']).optional(),
  paymentMethod: z.enum(['ONLINE', 'CASH']).optional(),
  branchId: id.optional(),
  tableId: id.optional(),
  managerId: id.optional(),
  search: z.string().trim().max(60).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  includePending: bool.optional(),
});
export const kitchenTaskStatusSchema = z.object({ status: z.enum(['PREPARING', 'READY']) });

// ── Payments ──
export const createPaymentSchema = z.object({ orderId: z.string().trim().min(10).max(64) });
export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});
export const mockPaymentSchema = z.object({ orderId: z.string().min(10), outcome: z.enum(['success', 'failed']), method: z.string().max(20).optional() });
export const paymentFailureSchema = z.object({ orderId: z.string().min(10), reason: z.string().max(500).optional(), razorpay_payment_id: z.string().optional() });
export const refundSchema = z.object({ amount: z.coerce.number().positive().optional(), reason: z.string().trim().max(300).optional() });

// ── Service requests ──
export const serviceRequestSchema = z.object({
  type: z.enum(['CALL_WAITER', 'WATER', 'EXTRA_PLATES', 'CUTLERY', 'BILL', 'ASSISTANCE']),
  note: z.string().trim().max(300).optional().nullable(),
});
export const serviceStatusSchema = z.object({ status: z.enum(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED']) });

// ── Users ──
export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  phone: optStr(30),
  password,
  role: z.enum(['MANAGER', 'KITCHEN', 'ADMIN']).default('MANAGER'),
  branchId: id.optional().nullable(),
  isActive: bool.optional(),
});
export const updateUserSchema = createUserSchema.omit({ password: true }).partial();
export const userStatusSchema = z.object({ isActive: bool });
export const adminResetPasswordSchema = z.object({ password });

// ── Promotions ──
export const couponSchema = z.object({
  restaurantId: id,
  code: z.string().trim().toUpperCase().min(3).max(30).regex(/^[A-Z0-9_-]+$/, 'Letters, numbers, - and _ only'),
  description: optStr(255),
  discountType: z.enum(['PERCENT', 'FLAT']),
  value: z.coerce.number().positive(),
  minOrderAmount: money.default(0),
  maxDiscount: money.optional().nullable(),
  usageLimit: z.coerce.number().int().min(1).optional().nullable(),
  validFrom: z.coerce.date().optional().nullable(),
  validTo: z.coerce.date().optional().nullable(),
  isActive: bool.optional(),
}).refine((d) => d.discountType !== 'PERCENT' || d.value <= 100, { message: 'Percentage cannot exceed 100', path: ['value'] });
export const discountSchema = z.object({
  restaurantId: id,
  name: z.string().trim().min(2).max(80),
  discountType: z.enum(['PERCENT', 'FLAT']),
  value: z.coerce.number().positive(),
  categoryId: id.optional().nullable(),
  menuItemId: id.optional().nullable(),
  minOrderAmount: money.default(0),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
  isActive: bool.optional(),
}).refine((d) => d.discountType !== 'PERCENT' || d.value <= 100, { message: 'Percentage cannot exceed 100', path: ['value'] });

export const rangeQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  branchId: id.optional(),
  type: z.string().optional(),
  format: z.enum(['json', 'xlsx', 'pdf']).optional(),
});
