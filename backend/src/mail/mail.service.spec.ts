import { ConfigService } from '@nestjs/config';
import { MailService, parseAddress } from './mail.service';

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const message = {
  to: 'traveler@gmail.com',
  subject: 'Verify your email address',
  text: 'Hello',
  action: {
    label: 'Verify my email',
    url: 'https://example.org/verify?token=abc',
  },
};

describe('MailService', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('parses "Name <email>" senders', () => {
    expect(parseAddress('A7la Travel <me@gmail.com>')).toEqual({
      name: 'A7la Travel',
      email: 'me@gmail.com',
    });
    expect(parseAddress('"A7la Travel" <me@gmail.com>')).toEqual({
      name: 'A7la Travel',
      email: 'me@gmail.com',
    });
    expect(parseAddress('me@gmail.com')).toEqual({ email: 'me@gmail.com' });
  });

  it('sends through the Brevo web API when BREVO_API_KEY is set', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, text: async () => '' });
    global.fetch = fetchMock as unknown as typeof fetch;
    const mail = new MailService(
      config({
        BREVO_API_KEY: 'key-123',
        MAIL_FROM: 'A7la Travel <me@gmail.com>',
      }),
    );

    expect(mail.enabled).toBe(true);
    await expect(mail.send(message)).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('key-123');
    const body = JSON.parse(init.body);
    expect(body.sender).toEqual({ name: 'A7la Travel', email: 'me@gmail.com' });
    expect(body.to).toEqual([{ email: 'traveler@gmail.com' }]);
    expect(body.subject).toBe('Verify your email address');
    expect(body.htmlContent).toContain('https://example.org/verify?token=abc');
  });

  it('returns false (never throws) when Brevo refuses the email', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'unauthorized',
    }) as unknown as typeof fetch;
    const mail = new MailService(
      config({ BREVO_API_KEY: 'bad', MAIL_FROM: 'me@gmail.com' }),
    );
    await expect(mail.send(message)).resolves.toBe(false);
  });

  it('still skips the undeliverable evaluation addresses', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    const mail = new MailService(
      config({ BREVO_API_KEY: 'key-123', MAIL_FROM: 'me@gmail.com' }),
    );
    await expect(
      mail.send({ ...message, to: 'eval.u1.main@a7la.test' }),
    ).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends through the mail relay when MAIL_RELAY_URL and MAIL_RELAY_SECRET are set', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, text: async () => '' });
    global.fetch = fetchMock as unknown as typeof fetch;
    const mail = new MailService(
      config({
        MAIL_RELAY_URL: 'https://site.example/internal/mail',
        MAIL_RELAY_SECRET: 's3cret',
        BREVO_API_KEY: 'ignored',
      }),
    );

    expect(mail.enabled).toBe(true);
    await expect(mail.send(message)).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://site.example/internal/mail');
    expect(init.headers['x-mail-relay-secret']).toBe('s3cret');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      to: 'traveler@gmail.com',
      subject: 'Verify your email address',
    });
    expect(body.html).toContain('https://example.org/verify?token=abc');
  });

  it('returns false (never throws) when the relay fails', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({
        ok: false,
        status: 502,
        text: async () => 'SMTP error',
      }) as unknown as typeof fetch;
    const mail = new MailService(
      config({
        MAIL_RELAY_URL: 'https://site.example/internal/mail',
        MAIL_RELAY_SECRET: 's3cret',
      }),
    );
    await expect(mail.send(message)).resolves.toBe(false);
  });

  it('is disabled with no Brevo key and no SMTP settings', async () => {
    const mail = new MailService(config({}));
    expect(mail.enabled).toBe(false);
    await expect(mail.send(message)).resolves.toBe(false);
  });
});
