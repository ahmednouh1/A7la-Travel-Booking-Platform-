import { UserDocument } from './schemas/user.schema';

// Safe user data for API responses (never includes the password hash)
export function toPublicUser(user: UserDocument) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone ?? null,
    preferredCurrency: user.preferredCurrency ?? 'EGP',
    role: user.role,
    status: user.status,
    mustChangePassword: Boolean(user.mustChangePassword),
    emailVerified: user.emailVerified !== false, // ACC-02: older accounts count as verified
  };
}
