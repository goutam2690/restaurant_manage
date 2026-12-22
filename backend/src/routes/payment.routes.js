import { Router } from 'express';
import * as c from '../controllers/payment.controller.js';
import { authenticate, authenticateCustomer, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { customerActionLimiter } from '../middleware/rateLimit.js';
import { createPaymentSchema, idParam, mockPaymentSchema, paymentFailureSchema, refundSchema, verifyPaymentSchema } from '../validators/index.js';

// Note: POST /api/payments/webhook is mounted in app.js with express.raw() before the JSON parser.
const r = Router();
r.get('/config', c.config);
r.post('/create-order', customerActionLimiter, authenticateCustomer(), validate({ body: createPaymentSchema }), c.createOrder);
r.post('/verify', authenticateCustomer({ requireActive: false }), validate({ body: verifyPaymentSchema }), c.verify);
r.post('/failure', authenticateCustomer({ requireActive: false }), validate({ body: paymentFailureSchema }), c.failure);
r.post('/mock/complete', authenticateCustomer(), validate({ body: mockPaymentSchema }), c.mockComplete);
r.get('/', authenticate, authorize('ADMIN'), c.listPayments);
r.get('/:id', authenticate, authorize('ADMIN', 'MANAGER'), validate({ params: idParam }), c.getPayment);
r.post('/:id/refund', authenticate, authorize('ADMIN'), validate({ params: idParam, body: refundSchema }), c.refund);
export default r;
