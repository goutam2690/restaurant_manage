import { Router } from 'express';
import * as u from '../controllers/user.controller.js';
import * as p from '../controllers/promotion.controller.js';
import * as m from '../controllers/misc.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { imageUpload } from '../middleware/upload.js';
import {
  adminResetPasswordSchema, couponSchema, createUserSchema, discountSchema, idParam, rangeQuery, updateUserSchema, userStatusSchema,
} from '../validators/index.js';

export const userRoutes = Router();
userRoutes.use(authenticate, authorize('ADMIN'));
userRoutes.get('/', u.listUsers);
userRoutes.post('/', validate({ body: createUserSchema }), u.createUser);
userRoutes.put('/:id', validate({ params: idParam, body: updateUserSchema }), u.updateUser);
userRoutes.patch('/:id/status', validate({ params: idParam, body: userStatusSchema }), u.setUserStatus);
userRoutes.post('/:id/reset-password', validate({ params: idParam, body: adminResetPasswordSchema }), u.adminResetPassword);
userRoutes.get('/:id/activity', validate({ params: idParam }), u.userActivity);

const promo = (ctrl, schema) => {
  const r = Router();
  r.use(authenticate, authorize('ADMIN'));
  r.get('/', ctrl.list);
  r.post('/', validate({ body: schema }), ctrl.create);
  r.put('/:id', validate({ params: idParam, body: schema }), ctrl.update);
  r.delete('/:id', validate({ params: idParam }), ctrl.remove);
  return r;
};
export const couponRoutes = promo(p.coupons, couponSchema);
export const discountRoutes = promo(p.discounts, discountSchema);

export const adminRoutes = Router();
adminRoutes.use(authenticate, authorize('ADMIN'));
adminRoutes.get('/dashboard', validate({ query: rangeQuery }), m.getAdminDashboard);
adminRoutes.get('/reports', validate({ query: rangeQuery }), m.getReport);
adminRoutes.get('/audit-logs', m.listAuditLogs);

export const managerRoutes = Router();
managerRoutes.use(authenticate, authorize('ADMIN', 'MANAGER'));
managerRoutes.get('/dashboard', m.getManagerDashboard);

export const notificationRoutes = Router();
notificationRoutes.use(authenticate, authorize('ADMIN', 'MANAGER'));
notificationRoutes.get('/', m.listNotifications);
notificationRoutes.post('/read', m.markNotificationsRead);

export const uploadRoutes = Router();
uploadRoutes.post('/image', authenticate, authorize('ADMIN'), imageUpload.single('image'), m.uploadImage);
