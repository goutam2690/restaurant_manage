import { Router } from 'express';
import * as c from '../controllers/restaurant.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { branchSchema, idParam, restaurantSchema, settingsSchema } from '../validators/index.js';

export const restaurantRoutes = Router();
restaurantRoutes.use(authenticate);
restaurantRoutes.get('/', c.listRestaurants);
restaurantRoutes.get('/:id', validate({ params: idParam }), c.getRestaurant);
restaurantRoutes.post('/', authorize('ADMIN'), validate({ body: restaurantSchema }), c.createRestaurant);
restaurantRoutes.put('/:id', authorize('ADMIN'), validate({ params: idParam, body: restaurantSchema.partial() }), c.updateRestaurant);
restaurantRoutes.put('/:id/settings', authorize('ADMIN'), validate({ params: idParam, body: settingsSchema }), c.updateSettings);

export const branchRoutes = Router();
branchRoutes.use(authenticate);
branchRoutes.get('/', c.listBranches);
branchRoutes.post('/', authorize('ADMIN'), validate({ body: branchSchema }), c.createBranch);
branchRoutes.put('/:id', authorize('ADMIN'), validate({ params: idParam, body: branchSchema.partial() }), c.updateBranch);
branchRoutes.delete('/:id', authorize('ADMIN'), validate({ params: idParam }), c.deleteBranch);
