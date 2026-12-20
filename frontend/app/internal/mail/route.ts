import { timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

/**
 * Private mail relay for the deployed backend.
 *
 * Some backend hosts block outgoing SMTP (Railway's trial plan does), but Vercel functions can
 * reach Gmail. So the backend POSTs each email here over HTTPS and this route sends it with the
 * same Gmail SMTP settings the backend uses locally. Only callers that know MAIL_RELAY_SECRET are
 * accepted, and the sender is always MAIL_FROM, so it cannot be used to send as anyone else.
 * Without MAIL_RELAY_SECRET (e.g. on a laptop) the route is switched off.
 */

const MAX = { to: 254, subject: 300, text: 20_000, html: 60_000 };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function secretMatches(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function field(
  body: Record<string, unknown>,
  name: keyof typeof MAX,
  required = true,
): string | null {
  const value = body[name];
  if (value === undefined && !required) return "";
  return typeof value === "string" && value.length <= MAX[name] ? value : null;
}

export async function POST(request: Request) {
  const secret = process.env.MAIL_RELAY_SECRET;
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  if (!secret || !SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return Response.json({ message: "Not found" }, { status: 404 });
  }
  if (!secretMatches(request.headers.get("x-mail-relay-secret"), secret)) {
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ message: "Invalid JSON" }, { status: 400 });
  }
  const to = field(body, "to");
  const subject = field(body, "subject");
  const text = field(body, "text");
  const html = field(body, "html", false);
  if (!to || !EMAIL.test(to) || !subject || text === null || html === null) {
    return Response.json({ message: "Invalid email" }, { status: 400 });
  }

  const port = Number(process.env.SMTP_PORT ?? 465);
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  try {
    await transporter.sendMail({
      from: MAIL_FROM || `A7la Travel <${SMTP_USER}>`,
      to,
      subject,
      text,
      html: html || undefined,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { message: `SMTP error: ${(error as Error).message}` },
      { status: 502 },
    );
  }
}
