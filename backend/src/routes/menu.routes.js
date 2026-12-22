import { Router } from 'express';
import * as c from '../controllers/menu.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { availabilitySchema, categorySchema, idParam, menuItemSchema, reorderSchema } from '../validators/index.js';

export const menuRoutes = Router();
menuRoutes.get('/', c.getPublicMenu);
menuRoutes.get('/items', authenticate, c.listItems);
menuRoutes.get('/items/:id', authenticate, validate({ params: idParam }), c.getItem);
menuRoutes.post('/items', authenticate, authorize('ADMIN'), validate({ body: menuItemSchema }), c.createItem);
menuRoutes.put('/items/:id', authenticate, authorize('ADMIN'), validate({ params: idParam, body: menuItemSchema }), c.updateItem);
menuRoutes.patch('/items/:id/availability', authenticate, authorize('ADMIN', 'MANAGER'), validate({ params: idParam, body: availabilitySchema }), c.setItemAvailability);
menuRoutes.delete('/items/:id', authenticate, authorize('ADMIN'), validate({ params: idParam }), c.deleteItem);

export const categoryRoutes = Router();
categoryRoutes.use(authenticate);
categoryRoutes.get('/', c.listCategories);
categoryRoutes.post('/', authorize('ADMIN'), validate({ body: categorySchema }), c.createCategory);
categoryRoutes.put('/reorder', authorize('ADMIN'), validate({ body: reorderSchema }), c.reorderCategories);
categoryRoutes.put('/:id', authorize('ADMIN'), validate({ params: idParam, body: categorySchema.partial() }), c.updateCategory);
categoryRoutes.delete('/:id', authorize('ADMIN'), validate({ params: idParam }), c.deleteCategory);
