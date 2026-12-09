import nodemailer from 'nodemailer';
import env from '../config/env.js';
import { AppError } from './appError.js';

let transporter = null;

const getTransporter = () => {
  const { host, port, user, pass } = env.smtp;

  if (!host || !user || !pass) {
    throw new AppError('Email service is not configured', 500);
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465, // 465 -> implicit TLS, 587 -> STARTTLS
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }

  return transporter;
};

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

/**
 * Sends the new temporary password to the user.
 * Throws AppError(502) if the email could not be delivered to the SMTP server
 * or if the recipient address was rejected.
 */
export const sendPasswordRecoveryEmail = async ({ to, firstName, newPassword }) => {
  const mailTransporter = getTransporter();
  const safeName = escapeHtml(firstName);
  const safePassword = escapeHtml(newPassword);

  try {
    const info = await mailTransporter.sendMail({
      from: env.smtp.from,
      to,
      subject: 'Paint Store - Recuperación de contraseña',
      text:
        `Hola ${firstName},\n\n` +
        `Hemos generado una nueva contraseña para tu cuenta:\n\n` +
        `${newPassword}\n\n` +
        `Úsala para iniciar sesión. Si no solicitaste este cambio, contacta con el administrador.\n\n` +
        `Paint Store`,
      html:
        `<div style="font-family: Arial, sans-serif; max-width: 480px;">` +
        `<h2>Recuperación de contraseña</h2>` +
        `<p>Hola ${safeName},</p>` +
        `<p>Hemos generado una nueva contraseña para tu cuenta:</p>` +
        `<p style="font-size: 18px; font-weight: bold; letter-spacing: 1px; ` +
        `background: #f3f4f6; padding: 12px; border-radius: 6px;">${safePassword}</p>` +
        `<p>Úsala para iniciar sesión. Si no solicitaste este cambio, contacta con el administrador.</p>` +
        `<p>— Paint Store</p></div>`,
    });

    const accepted = Array.isArray(info.accepted) ? info.accepted : [];
    if (accepted.length === 0) {
      throw new Error('Recipient was rejected by the mail server');
    }

    return info;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('[Mailer] Failed to send recovery email:', error.message);
    throw new AppError('The recovery email could not be delivered. Your password was not changed', 502);
  }
};
