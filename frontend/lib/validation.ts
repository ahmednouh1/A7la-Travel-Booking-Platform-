import { z } from 'zod';

// Same rules as the backend (backend/src/auth/auth.constants.ts). The backend still validates everything.
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password needs an uppercase letter, a lowercase letter and a number');

export const nameSchema = z.string().trim().min(1, 'Required').max(50, 'Maximum 50 characters');

export const emailSchema = z.string().trim().email('Enter a valid email');
