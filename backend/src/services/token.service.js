import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { randomToken, sha256 } from '../utils/tokens.js';

export const REFRESH_COOKIE = 'df_refresh';

export const signAccessToken = (user) =>
  jwt.sign({ sub: String(user.id), role: user.role?.name || user.role, type: 'staff' }, env.jwt.accessSecret, { expiresIn: env.jwt.accessExpires });

export const signCustomerToken = (session, expiresAt) =>
  jwt.sign({ sid: session.publicId, tid: session.tableId, type: 'customer' }, env.jwt.customerSecret, {
    expiresIn: Math.max(60, Math.floor((expiresAt.getTime() - Date.now()) / 1000) + 2 * 3600),
  });

export const issueRefreshToken = async (userId, { family, req } = {}) => {
  const raw = randomToken(48);
  const expiresAt = new Date(Date.now() + env.jwt.refreshDays * 86400000);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(raw),
      family: family || randomToken(12),
      expiresAt,
      userAgent: req?.headers['user-agent']?.slice(0, 500),
      ip: req?.ip,
    },
  });
  return { raw, expiresAt };
};

export const refreshCookieOptions = (expires) => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.cookieSecure ? 'none' : 'lax',
  path: '/api/auth',
  ...(expires ? { expires } : {}),
});
