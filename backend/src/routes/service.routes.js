import { Router } from 'express';
import * as c from '../controllers/serviceRequest.controller.js';
import { authenticate, authenticateCustomer, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { customerActionLimiter } from '../middleware/rateLimit.js';
import { idParam, serviceRequestSchema, serviceStatusSchema } from '../validators/index.js';

const r = Router();
r.post('/', customerActionLimiter, authenticateCustomer(), validate({ body: serviceRequestSchema }), c.createRequest);
r.get('/my', authenticateCustomer({ requireActive: false }), c.myRequests);
r.get('/', authenticate, authorize('ADMIN', 'MANAGER'), c.listRequests);
r.put('/:id/status', authenticate, authorize('ADMIN', 'MANAGER'), validate({ params: idParam, body: serviceStatusSchema }), c.updateRequestStatus);
export default r;
