import { Router } from 'express';
import * as c from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { changePasswordSchema, forgotSchema, loginSchema, resetSchema } from '../validators/index.js';

const r = Router();
r.post('/login', authLimiter, validate({ body: loginSchema }), c.login);
r.post('/refresh', c.refresh);
r.post('/logout', c.logout);
r.post('/forgot-password', authLimiter, validate({ body: forgotSchema }), c.forgotPassword);
r.post('/reset-password', authLimiter, validate({ body: resetSchema }), c.resetPassword);
r.get('/me', authenticate, c.me);
r.post('/change-password', authenticate, validate({ body: changePasswordSchema }), c.changePassword);
export default r;
