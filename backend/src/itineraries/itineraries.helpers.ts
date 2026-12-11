import { NotFoundException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../common/auth-user.interface';
import type { PaginationQueryDto } from '../common/pagination-query.dto';

export const oid = (id: string) => new Types.ObjectId(id);

export const transportCostItineraryMatch = (id: string) => ({
  $or: [{ itineraryId: oid(id) }, { itineraryId: id }],
});

/** THE ownership rule. Every private query starts from this filter. */
export const ownedBy = (id: string, user: AuthUser) => ({ _id: id, owner: user.userId });

export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const round2 = (n: number) => Math.round(n * 100) / 100;

export function assertMatched(matchedCount: number, what: string): void {
  if (!matchedCount) throw new NotFoundException(`${what} not found`);
}

/** Adds `value` to a running total stored in a Map. */
export function sumInto(map: Map<string, number>, key: string, value: number): void {
  map.set(key, (map.get(key) ?? 0) + value);
}

/** One pagination routine for every list endpoint. Same response shape as the blog. */
export async function paginate<T>(
  model: Model<T>,
  filter: Record<string, unknown>,
  { page = 1, limit = 10, sort = '-updatedAt' }: PaginationQueryDto,
  projection?: string,
) {
  // `as never`: our own services build and validate these filters,
  // so we skip Mongoose's very strict filter typing in this one place.
  const [items, total] = await Promise.all([
    model.find(filter as never, projection).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    model.countDocuments(filter as never),
  ]);
  return { items, total, page, limit, pages: Math.ceil(total / limit) };
}
