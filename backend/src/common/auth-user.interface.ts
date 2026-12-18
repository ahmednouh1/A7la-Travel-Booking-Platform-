import { Role } from './role.enum';

export interface AuthUser {
  userId: string;
  email: string;
  role: Role;
  providerId?: string;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
  sid?: string;
}
