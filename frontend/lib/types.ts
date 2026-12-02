/** Safe user returned by GET/PATCH /users/me (backend toPublicUser). */
export type PublicUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  status: string;
};
