import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../../common/auth-user.interface';
import { DayItemKind } from '../itineraries.constants';
import { assertMatched, oid, ownedBy } from '../itineraries.helpers';
import { Itinerary } from '../schemas/itinerary.schema';

/**
 * Activities (ITN-10) and budget entries (ITN-14) use MongoDB PARTIAL updates:
 * $push adds one item, $set changes one field, $pull removes one item.
 * We never load or rewrite the whole itinerary for these.
 */
@Injectable()
export class DayItemsService {
  constructor(@InjectModel(Itinerary.name) private readonly model: Model<Itinerary>) {}

  async add(kind: DayItemKind, itineraryId: string, dayId: string, data: object, user: AuthUser) {
    const item = { _id: new Types.ObjectId(), ...data };
    const result = await this.model.updateOne(
      { ...ownedBy(itineraryId, user), 'days._id': dayId },
      { $push: { [`days.$.${kind}`]: item } },
    );
    assertMatched(result.matchedCount, 'Day');
    return item;
  }

  async update(kind: DayItemKind, id: string, changes: object, user: AuthUser) {
    const $set = Object.fromEntries(
      Object.entries(changes)
        .filter(([, value]) => value !== undefined)
        .map(([field, value]) => [`days.$[d].${kind}.$[i].${field}`, value]),
    );
    if (!Object.keys($set).length) throw new BadRequestException('Nothing to update');

    const result = await this.model.updateOne(this.where(kind, id, user), { $set }, {
      arrayFilters: [{ [`d.${kind}._id`]: oid(id) }, { 'i._id': oid(id) }],
    });
    assertMatched(result.matchedCount, 'Item');
    return this.find(kind, id, user);
  }

  async remove(kind: DayItemKind, id: string, user: AuthUser) {
    const result = await this.model.updateOne(
      this.where(kind, id, user),
      { $pull: { [`days.$[d].${kind}`]: { _id: oid(id) } } },
      { arrayFilters: [{ [`d.${kind}._id`]: oid(id) }] },
    );
    assertMatched(result.matchedCount, 'Item');
    return { message: 'Deleted' };
  }

  /** "an itinerary I own that contains this item" */
  private where(kind: DayItemKind, id: string, user: AuthUser) {
    return { owner: user.userId, [`days.${kind}._id`]: id };
  }

  private async find(kind: DayItemKind, id: string, user: AuthUser) {
    const itinerary = await this.model.findOne(this.where(kind, id, user), { days: 1 }).lean();
    const items = (itinerary?.days ?? []).flatMap((day) => day[kind] as { _id: Types.ObjectId }[]);
    return items.find((item) => item._id.equals(id));
  }
}