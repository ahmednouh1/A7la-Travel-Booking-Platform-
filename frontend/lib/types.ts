/** Safe user returned by GET/PATCH /users/me (backend toPublicUser). */
export type PublicUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  preferredCurrency: string;
  role: string;
  status: string;
  emailVerified?: boolean;
};
