import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Like JwtAuthGuard, but guests are allowed: no/invalid cookie -> user = null instead of 401.
// Used where guests and logged-in users get different results (e.g. drafts visible to their author).
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(_err: unknown, user: TUser | false): TUser {
    return (user || null) as TUser;
  }
}