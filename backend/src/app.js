import express from 'express';
import cors from 'cors';
import { ApiError } from './utils/ApiError.js';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import api from './routes/index.js';
import { webhook } from './controllers/payment.controller.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/error.js';
import { UPLOAD_DIR } from './services/upload.service.js';

export const createApp = () => {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: (origin, cb) => (!origin || env.corsOrigins.includes(origin) ? cb(null, true) : cb(ApiError.forbidden(`Origin ${origin} is not allowed. Add it to CORS_ORIGINS.`))),
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  }));
  if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // Razorpay webhook needs the raw body for signature verification – mount before express.json().
  app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhook);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', index: false }));
  app.use('/api', apiLimiter, api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
};
