import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export type MailMessage = {
  to: string;
  subject: string;
  /** Plain text body. Each paragraph is separated by an empty line. */
  text: string;
  /** Optional button shown under the text (also added to the plain text). */
  action?: { label: string; url: string };
};

// Reserved domains (RFC 2606 / 6761): mail to them can never be delivered,
// e.g. the evaluation accounts (eval.*@a7la.test). We skip them instead of failing.
const UNDELIVERABLE = /\.(test|example|invalid|localhost)$/i;

// Brevo's web API: used when BREVO_API_KEY is set. It sends over HTTPS, so it also works on
// hosts that block SMTP ports (Railway's trial plan does).
const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

// Mail relay: when MAIL_RELAY_URL + MAIL_RELAY_SECRET are set, each email is POSTed over HTTPS to
// the website's private /internal/mail route, which sends it through Gmail SMTP from Vercel
// (Vercel can reach Gmail; Railway's trial plan cannot).
type Relay = { url: string; secret: string };

/**
 * Bonus (ACC-02, ACC-07, email notifications): sends email through Brevo's web API when
 * BREVO_API_KEY is set, otherwise through SMTP (Gmail app password).
 * Without either nothing is sent and the email is written to the backend console,
 * so every flow still works in development. Sending never throws: a mail problem must not
 * break registration, payment or any other action.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly brevoKey: string | null;
  private readonly relay: Relay | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASS');
    const port = Number(config.get<string>('SMTP_PORT') ?? 465);
    this.from =
      config.get<string>('MAIL_FROM') ||
      (user ? `A7la Travel <${user}>` : 'A7la Travel <no-reply@a7la.local>');
    const relayUrl = config.get<string>('MAIL_RELAY_URL')?.trim();
    const relaySecret = config.get<string>('MAIL_RELAY_SECRET')?.trim();
    this.relay =
      relayUrl && relaySecret ? { url: relayUrl, secret: relaySecret } : null;
    this.brevoKey = this.relay
      ? null
      : config.get<string>('BREVO_API_KEY')?.trim() || null;
    this.transporter =
      !this.relay && !this.brevoKey && host && user && pass
        ? nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            auth: { user, pass },
          })
        : null;
    if (this.relay) {
      this.logger.log(
        `Emails are sent through the mail relay (${this.relay.url}).`,
      );
    } else if (this.brevoKey) {
      this.logger.log('Emails are sent through the Brevo web API.');
    } else if (!this.transporter) {
      this.logger.warn(
        'SMTP is not configured: emails are written to this console instead of being sent.',
      );
    }
  }

  get enabled() {
    return (
      this.relay !== null || this.brevoKey !== null || this.transporter !== null
    );
  }

  /** Returns true when the email was handed to the SMTP server. */
  async send(message: MailMessage): Promise<boolean> {
    const domain = message.to.split('@')[1] ?? '';
    if (!this.enabled || UNDELIVERABLE.test(domain)) {
      const why = this.enabled
        ? `undeliverable domain @${domain}`
        : 'SMTP not configured';
      this.logger.log(
        `Email not sent (${why}) to ${message.to}: "${message.subject}"` +
          (message.action
            ? `\n  ${message.action.label}: ${message.action.url}`
            : ''),
      );
      return false;
    }
    try {
      if (this.relay) {
        await this.sendWithRelay(message, this.relay);
        return true;
      }
      if (this.brevoKey) {
        await this.sendWithBrevo(message, this.brevoKey);
        return true;
      }
      await this.transporter!.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: toText(message),
        html: toHtml(message),
      });
      return true;
    } catch (error) {
      this.logger.error(
        `Could not send "${message.subject}" to ${message.to}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  private async sendWithRelay(message: MailMessage, relay: Relay) {
    const response = await fetch(relay.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-mail-relay-secret': relay.secret,
      },
      body: JSON.stringify({
        to: message.to,
        subject: message.subject,
        text: toText(message),
        html: toHtml(message),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      const body = (await response.text()).slice(0, 200);
      throw new Error(`Mail relay answered ${response.status}: ${body}`);
    }
  }

  private async sendWithBrevo(message: MailMessage, apiKey: string) {
    const response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: parseAddress(this.from),
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: toText(message),
        htmlContent: toHtml(message),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const body = (await response.text()).slice(0, 200);
      throw new Error(`Brevo answered ${response.status}: ${body}`);
    }
  }

  /** Fire and forget: for notifications, where the caller must not wait for SMTP. */
  sendLater(message: MailMessage) {
    void this.send(message);
  }
}

/** "A7la Travel <me@gmail.com>" -> { name: 'A7la Travel', email: 'me@gmail.com' } */
export function parseAddress(value: string): { name?: string; email: string } {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(value);
  if (!match) return { email: value.trim() };
  return match[1]
    ? { name: match[1], email: match[2].trim() }
    : { email: match[2].trim() };
}

function toText({ text, action }: MailMessage) {
  return action
    ? `${text}\n\n${action.label}: ${action.url}\n\nA7la Travel`
    : `${text}\n\nA7la Travel`;
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
}

function toHtml({ subject, text, action }: MailMessage) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`,
    )
    .join('');
  const button = action
    ? `<p style="margin:22px 0"><a href="${escapeHtml(action.url)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(action.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;color:#6b7280">If the button does not work, copy this link into your browser:<br>${escapeHtml(action.url)}</p>`
    : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#111827;max-width:560px;margin:auto;padding:24px">
  <h2 style="margin:0 0 18px;color:#1e3a8a">${escapeHtml(subject)}</h2>${paragraphs}${button}
  <p style="margin:26px 0 0;font-size:12px;color:#9ca3af">A7la Travel</p></div>`;
}
