import { z } from 'zod';

// Same rules as the backend (backend/src/auth/auth.constants.ts). The backend still validates everything.
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/(?=.*[A-Za-z])(?=.*\d)/, 'Password needs at least one letter and one number');

// ACC-09 (same list as backend SUPPORTED_CURRENCIES)
export const CURRENCIES = ['EGP', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'JPY'] as const;
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^$|^\+?[0-9][0-9 -]{6,18}[0-9]$/, 'Enter a valid phone number');

export const nameSchema = z.string().trim().min(1, 'Required').max(50, 'Maximum 50 characters');

export const emailSchema = z.string().trim().email('Enter a valid email');
