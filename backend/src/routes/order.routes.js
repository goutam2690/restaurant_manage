import { Router } from 'express';
import * as c from '../controllers/order.controller.js';
import * as k from '../controllers/kitchen.controller.js';
import { authenticate, authenticateAny, authenticateCustomer, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { customerActionLimiter } from '../middleware/rateLimit.js';
import {
  cancelSchema, collectCashSchema, createOrderSchema, idParam, kitchenTaskStatusSchema, orderListQuery, orderStatusSchema, quoteSchema,
} from '../validators/index.js';

export const orderRoutes = Router();
// Customer
orderRoutes.post('/quote', authenticateCustomer(), validate({ body: quoteSchema }), c.quote);
orderRoutes.post('/', customerActionLimiter, authenticateCustomer(), validate({ body: createOrderSchema }), c.placeOrder);
orderRoutes.get('/my', authenticateCustomer({ requireActive: false }), c.myOrders);
// Staff
orderRoutes.get('/', authenticate, authorize('ADMIN', 'MANAGER'), validate({ query: orderListQuery }), c.listOrders);
orderRoutes.get('/table/:tableId', authenticate, authorize('ADMIN', 'MANAGER'), c.tableOrders);
orderRoutes.put('/:id/status', authenticate, authorize('ADMIN', 'MANAGER'), validate({ params: idParam, body: orderStatusSchema }), c.updateStatus);
orderRoutes.post('/:id/cancel', authenticate, authorize('ADMIN', 'MANAGER'), validate({ params: idParam, body: cancelSchema }), c.cancelOrder);
orderRoutes.post('/:id/collect-cash', authenticate, authorize('ADMIN', 'MANAGER'), validate({ params: idParam, body: collectCashSchema }), c.collectCashPayment);
// Either (customers only see their own session's orders)
orderRoutes.get('/:id/invoice', authenticateAny, c.getInvoice);
orderRoutes.get('/:id', authenticateAny, c.getOrder);

export const kitchenRoutes = Router();
kitchenRoutes.use(authenticate, authorize('ADMIN', 'MANAGER', 'KITCHEN'));
kitchenRoutes.get('/tasks', k.kitchenBoard);
kitchenRoutes.put('/tasks/:id/status', validate({ params: idParam, body: kitchenTaskStatusSchema }), k.updateTask);
