import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transporter = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    })
  : null;

export const sendMail = async ({ to, subject, html, text }) => {
  if (!transporter) {
    console.log(`\n[mail] SMTP not configured – email to ${to}\nSubject: ${subject}\n${text || html}\n`);
    return { logged: true };
  }
  return transporter.sendMail({ from: env.smtp.from, to, subject, html, text });
};
