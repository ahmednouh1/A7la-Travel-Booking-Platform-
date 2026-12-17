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

/**
 * Bonus (ACC-02, ACC-07, email notifications): sends email through SMTP (Gmail app password).
 * Without SMTP settings nothing is sent and the email is written to the backend console,
 * so every flow still works in development. Sending never throws: a mail problem must not
 * break registration, payment or any other action.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASS');
    const port = Number(config.get<string>('SMTP_PORT') ?? 465);
    this.from =
      config.get<string>('MAIL_FROM') ||
      (user ? `A7la Travel <${user}>` : 'A7la Travel <no-reply@a7la.local>');
    this.transporter =
      host && user && pass
        ? nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            auth: { user, pass },
          })
        : null;
    if (!this.transporter) {
      this.logger.warn(
        'SMTP is not configured: emails are written to this console instead of being sent.',
      );
    }
  }

  get enabled() {
    return this.transporter !== null;
  }

  /** Returns true when the email was handed to the SMTP server. */
  async send(message: MailMessage): Promise<boolean> {
    const domain = message.to.split('@')[1] ?? '';
    if (!this.transporter || UNDELIVERABLE.test(domain)) {
      const why = this.transporter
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
      await this.transporter.sendMail({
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

  /** Fire and forget: for notifications, where the caller must not wait for SMTP. */
  sendLater(message: MailMessage) {
    void this.send(message);
  }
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
