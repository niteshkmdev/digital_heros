import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '@/server/env';
import { authEmail, type AuthEmailKind } from './email-templates';

/**
 * Sends email over SMTP (D9). Locally that is Mailpit (http://localhost:8025);
 * in production any provider, by changing .env only.
 */
let transport: Transporter | undefined;

function getTransport() {
  if (transport) return transport;
  const e = env(['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD']);
  transport = nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    // 465 is TLS from the start; other ports upgrade with STARTTLS when the server offers it
    secure: e.SMTP_PORT === 465,
    // a slow or down mail server must not hold up a payment or an approval (D93)
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
    auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD ?? '' } : undefined,
  });
  return transport;
}

export type Mail = { to: string; subject: string; html: string; text: string };

export async function sendMail(mail: Mail) {
  const { EMAIL_FROM } = env(['EMAIL_FROM']);
  await getTransport().sendMail({ from: EMAIL_FROM, ...mail });
}

/** Verify, reset and invite emails, all built from the same template. */
export async function sendAuthEmail(kind: AuthEmailKind, to: { email: string; name: string }, url: string) {
  await sendMail({ to: to.email, ...authEmail(kind, to.name, url) });
}
