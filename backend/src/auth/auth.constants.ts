export const AUTH_COOKIE = 'access_token';
export const SESSION_SECONDS = 60 * 60; // 1 hour (check ACC-04/05 in the Excel sheet)
export const INACTIVITY_MINUTES = 30; // ACC-06: no request for 30 minutes ends the session
export const MAX_FAILED_LOGINS = 5; // check ACC-05 in the Excel sheet
export const LOCK_MINUTES = 15; // check ACC-05 in the Excel sheet

// password rules (check ACC-01 in the Excel sheet)
export const PASSWORD_MIN_LENGTH = 8;
// ACC-01: at least 8 characters with at least one letter and one digit
export const PASSWORD_REGEX = /(?=.*[A-Za-z])(?=.*\d)/;
export const PASSWORD_MESSAGE = 'Password must contain at least one letter and one number';

// ACC-09: currencies a traveler can prefer (the currencies of the official Countries dataset)
export const SUPPORTED_CURRENCIES = ['EGP', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'JPY'] as const;

// Bonus ACC-02 / ACC-07: one-time email links
export const VERIFY_EMAIL_HOURS = 24; // a verification link works for 24 hours
export const RESET_PASSWORD_MINUTES = 30; // a password reset link works for 30 minutes
export const EMAIL_RESEND_SECONDS = 60; // at most one email of each kind per minute per user
