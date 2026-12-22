import { Router } from 'express';
import * as c from '../controllers/table.controller.js';
import * as s from '../controllers/tableSession.controller.js';
import { authenticate, authenticateCustomer, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { customerActionLimiter } from '../middleware/rateLimit.js';
import { idParam, qrStatusSchema, tableSchema, tableSessionSchema, tableStatusSchema } from '../validators/index.js';

export const tableRoutes = Router();
tableRoutes.use(authenticate);
tableRoutes.get('/', authorize('ADMIN', 'MANAGER'), c.listTables);
tableRoutes.get('/qr/pdf', authorize('ADMIN', 'MANAGER'), c.allQrPdf);
tableRoutes.post('/', authorize('ADMIN'), validate({ body: tableSchema }), c.createTable);
tableRoutes.put('/:id', authorize('ADMIN'), validate({ params: idParam, body: tableSchema.partial() }), c.updateTable);
tableRoutes.delete('/:id', authorize('ADMIN'), validate({ params: idParam }), c.deleteTable);
tableRoutes.patch('/:id/status', authorize('ADMIN', 'MANAGER'), validate({ params: idParam, body: tableStatusSchema }), c.updateTableStatus);
tableRoutes.post('/:id/generate-qr', authorize('ADMIN'), validate({ params: idParam }), c.regenerateQr);
tableRoutes.patch('/:id/qr-status', authorize('ADMIN'), validate({ params: idParam, body: qrStatusSchema }), c.setQrStatus);
tableRoutes.get('/:id/qr', authorize('ADMIN', 'MANAGER'), validate({ params: idParam }), c.getQr);

export const tableSessionRoutes = Router();
tableSessionRoutes.post('/', customerActionLimiter, validate({ body: tableSessionSchema }), s.startSession);
tableSessionRoutes.get('/current', authenticateCustomer({ requireActive: false }), s.currentSession);
