import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));

/** Normalises a URL from env: strips quotes, whitespace and trailing slashes. */
const cleanUrl = (v) => (v || '').trim().replace(/^["']|["']$/g, '').trim().replace(/\/+$/, '');

const required = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'JWT_CUSTOMER_SECRET'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 5000),
  // Tolerate common dashboard typos: quotes, spaces, trailing slashes. The frontend URL is always allowed.
  corsOrigins: [...new Set([...(process.env.CORS_ORIGINS || 'http://localhost:3000').split(','), process.env.FRONTEND_URL || ''].map(cleanUrl).filter(Boolean))],
  frontendUrl: cleanUrl(process.env.FRONTEND_URL) || 'http://localhost:3000',
  apiPublicUrl: (process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, ''),
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    customerSecret: process.env.JWT_CUSTOMER_SECRET,
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
    refreshDays: Number(process.env.REFRESH_TOKEN_DAYS || 7),
  },
  cookieSecure: bool(process.env.COOKIE_SECURE, isProd),
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  // Mock payments are a development convenience and can never be enabled in production.
  paymentMockMode: !isProd && bool(process.env.PAYMENT_MOCK_MODE, false),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'dineflow',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'DineFlow <no-reply@dineflow.local>',
  },
};

env.razorpay.enabled = Boolean(env.razorpay.keyId && env.razorpay.keySecret);
env.cloudinary.enabled = Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);
