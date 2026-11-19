import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../../common/auth-user.interface';
import { DayItemKind } from '../itineraries.constants';
import { assertMatched, oid, ownedBy } from '../itineraries.helpers';
import { MAX_IMAGES_PER_ITEM } from '../../uploads/upload.constants';
import { UploadService } from '../../uploads/upload.service';
import { Itinerary } from '../schemas/itinerary.schema';

/**
 * Activities (ITN-10) and budget entries (ITN-14) use MongoDB PARTIAL updates:
 * $push adds one item, $set changes one field, $pull removes one item.
 * We never load or rewrite the whole itinerary for these.
 */
@Injectable()
export class DayItemsService {
  constructor(
    @InjectModel(Itinerary.name) private readonly model: Model<Itinerary>,
    private readonly uploadService: UploadService,
  ) {}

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

  async addActivityImage(activityId: string, file: Express.Multer.File, user: AuthUser) {
    const activity = await this.findActivity(activityId, user);
    if (activity.images.length >= MAX_IMAGES_PER_ITEM) {
      throw new BadRequestException(`An activity can have at most ${MAX_IMAGES_PER_ITEM} images (GEN-08)`);
    }

    const { url } = await this.uploadService.save(file);
    const result = await this.model.updateOne(
      {
        owner: user.userId,
        'days.activities._id': oid(activityId),
        'days.activities.images.4': { $exists: false },
      },
      { $push: { 'days.$[d].activities.$[a].images': { url } } },
      {
        arrayFilters: [
          { 'd.activities._id': oid(activityId) },
          { 'a._id': oid(activityId) },
        ],
      },
    );

    if (result.modifiedCount === 0) {
      await this.uploadService.remove(url);
      throw new BadRequestException(`An activity can have at most ${MAX_IMAGES_PER_ITEM} images (GEN-08)`);
    }

    return this.findActivity(activityId, user);
  }

  async removeActivityImage(activityId: string, imageId: string, user: AuthUser) {
    const activity = await this.findActivity(activityId, user);
    const image = activity.images.find((item) => String(item._id) === imageId);
    if (!image) throw new NotFoundException('Image not found');

    const result = await this.model.updateOne(
      { owner: user.userId, 'days.activities._id': oid(activityId) },
      { $pull: { 'days.$[d].activities.$[a].images': { _id: oid(imageId) } } },
      {
        arrayFilters: [
          { 'd.activities._id': oid(activityId) },
          { 'a._id': oid(activityId) },
        ],
      },
    );

    if (result.modifiedCount === 0) throw new NotFoundException('Image not found');
    await this.uploadService.remove(image.url);
    return { message: 'Image deleted' };
  }

  private async findActivity(activityId: string, user: AuthUser) {
    const itinerary = await this.model.findOne(
      { owner: user.userId, 'days.activities._id': oid(activityId) },
      { days: 1 },
    ).lean();
    if (!itinerary) throw new NotFoundException('Activity not found');

    const activity = itinerary.days
      .flatMap((day) => day.activities)
      .find((item) => String(item._id) === activityId);
    if (!activity) throw new NotFoundException('Activity not found');
    return activity;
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