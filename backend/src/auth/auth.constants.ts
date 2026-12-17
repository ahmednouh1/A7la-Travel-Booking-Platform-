export const AUTH_COOKIE = 'access_token';
export const SESSION_SECONDS = 60 * 60; // 1 hour (check ACC-04/05 in the Excel sheet)
export const INACTIVITY_MINUTES = 30; // ACC-06: no request for 30 minutes ends the session
export const MAX_FAILED_LOGINS = 5; // check ACC-05 in the Excel sheet
export const LOCK_MINUTES = 15; // check ACC-05 in the Excel sheet

// password rules (check ACC-01 in the Excel sheet)
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_REGEX = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;
export const PASSWORD_MESSAGE =
  'Password must contain an uppercase letter, a lowercase letter and a number';
