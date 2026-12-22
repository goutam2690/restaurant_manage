import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { randomToken, sha256 } from '../utils/tokens.js';
import { REFRESH_COOKIE, issueRefreshToken, refreshCookieOptions, signAccessToken } from '../services/token.service.js';
import { sendMail } from '../services/mail.service.js';
import { audit } from '../services/audit.service.js';

const PORTAL_ROLES = { admin: ['ADMIN'], manager: ['MANAGER', 'ADMIN'], kitchen: ['KITCHEN', 'MANAGER', 'ADMIN'] };

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role.name,
  branchId: u.branchId,
  branch: u.branch ? { id: u.branch.id, name: u.branch.name, restaurantId: u.branch.restaurantId } : null,
  lastLoginAt: u.lastLoginAt,
});

const userInclude = { role: true, branch: { select: { id: true, name: true, restaurantId: true } } };

const sendSession = async (req, res, user, family) => {
  const { raw, expiresAt } = await issueRefreshToken(user.id, { family, req });
  res.cookie(REFRESH_COOKIE, raw, refreshCookieOptions(expiresAt));
  return res.json({ success: true, data: { accessToken: signAccessToken(user), user: publicUser(user) } });
};

export const login = async (req, res) => {
  const { email, password, portal } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { email }, include: userInclude });
  // Same message for unknown email and bad password to avoid account enumeration.
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    await audit(req, 'LOGIN_FAILED', 'User', user?.id, { email });
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) throw ApiError.forbidden('Your account has been deactivated. Contact the administrator.');
  if (portal && !PORTAL_ROLES[portal].includes(user.role.name)) {
    throw ApiError.forbidden(`This account cannot sign in to the ${portal} portal`);
  }
  if (user.role.name !== 'ADMIN' && !user.branchId) throw ApiError.forbidden('Your account is not assigned to a branch yet');

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  req.user = { id: user.id };
  await audit(req, 'LOGIN', 'User', user.id);
  return sendSession(req, res, user);
};

export const refresh = async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (!raw) throw ApiError.unauthorized('No session');
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } });
  if (!stored) throw ApiError.unauthorized('Invalid session');

  if (stored.revokedAt) {
    // Reuse of a rotated token: revoke the whole family (possible theft).
    await prisma.refreshToken.updateMany({ where: { family: stored.family, revokedAt: null }, data: { revokedAt: new Date() } });
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
    throw ApiError.unauthorized('Session expired, please sign in again');
  }
  if (stored.expiresAt < new Date()) throw ApiError.unauthorized('Session expired, please sign in again');

  const user = await prisma.user.findUnique({ where: { id: stored.userId }, include: userInclude });
  if (!user || !user.isActive) throw ApiError.unauthorized('Account is inactive');

  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
  return sendSession(req, res, user, stored.family);
};

export const logout = async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (raw) await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(raw), revokedAt: null }, data: { revokedAt: new Date() } });
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  res.json({ success: true, message: 'Signed out' });
};

export const me = async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: userInclude });
  res.json({ success: true, data: publicUser(user) });
};

export const forgotPassword = async (req, res) => {
  const { email } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && user.isActive) {
    const token = randomToken(32);
    await prisma.user.update({
      where: { id: user.id },
      data: { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) },
    });
    const link = `${env.frontendUrl}/reset-password?token=${token}`;
    await sendMail({
      to: user.email,
      subject: 'Reset your DineFlow password',
      text: `Hi ${user.name},\n\nReset your password using this link (valid for 30 minutes):\n${link}\n\nIf you did not request this, ignore this email.`,
      html: `<p>Hi ${user.name},</p><p>Reset your password using the link below (valid for 30 minutes):</p><p><a href="${link}">${link}</a></p><p>If you did not request this, ignore this email.</p>`,
    });
    await audit({ ...req, user: { id: user.id } }, 'PASSWORD_RESET_REQUESTED', 'User', user.id);
  }
  res.json({ success: true, message: 'If an account exists for this email, a reset link has been sent.' });
};

export const resetPassword = async (req, res) => {
  const { token, password } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { resetTokenHash: sha256(token) } });
  if (!user || !user.resetTokenExpires || user.resetTokenExpires < new Date()) {
    throw ApiError.badRequest('This reset link is invalid or has expired');
  }
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(password, 12), resetTokenHash: null, resetTokenExpires: null },
    }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await audit({ ...req, user: { id: user.id } }, 'PASSWORD_RESET', 'User', user.id);
  res.json({ success: true, message: 'Password updated. You can now sign in.' });
};

export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw ApiError.badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } });
  await audit(req, 'PASSWORD_CHANGED', 'User', user.id);
  res.json({ success: true, message: 'Password changed' });
};
