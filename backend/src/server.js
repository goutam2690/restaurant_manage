import http from 'node:http';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';
import { initSocket } from './sockets/index.js';
import { expireAbandonedOrders } from './services/order.service.js';

const app = createApp();
const server = http.createServer(app);
initSocket(server);

const start = async () => {
  await prisma.$connect();
  server.listen(env.port, () => {
    console.log(`DineFlow API listening on http://localhost:${env.port}`);
    console.log(`  Razorpay: ${env.razorpay.enabled ? 'enabled' : env.paymentMockMode ? 'not configured (MOCK payments enabled for development)' : 'not configured'}`);
    console.log(`  CORS:     ${env.corsOrigins.join(", ")}`);
    console.log(`  Images:   ${env.cloudinary.enabled ? 'Cloudinary' : 'local ./uploads'}`);
  });

  // Housekeeping: cancel abandoned online checkouts and expire old table sessions.
  setInterval(async () => {
    try {
      await expireAbandonedOrders(30);
      await prisma.tableSession.updateMany({ where: { status: 'ACTIVE', expiresAt: { lt: new Date() } }, data: { status: 'EXPIRED' } });
    } catch (err) {
      console.error('[housekeeping]', err.message);
    }
  }, 5 * 60 * 1000).unref();
};

const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down…`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
