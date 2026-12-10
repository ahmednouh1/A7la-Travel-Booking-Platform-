import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Favourite, FavouriteDocument, FavouriteType } from './schemas/favourite.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { Post, PostStatus } from '../blog/schemas/post.schema';

/** What the "My favourites" page shows for one saved item. */
export type FavouriteSummary = {
  targetType: FavouriteType;
  targetId: string;
  savedAt: Date;
  title: string;
  subtitle: string;
  href: string;
  available: boolean; // false = cancelled flight, deactivated hotel, itinerary made private, hidden post...
};

@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name) private readonly favourites: Model<FavouriteDocument>,
    @InjectModel(Flight.name) private readonly flights: Model<FlightDocument>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
    @InjectModel(Post.name) private readonly posts: Model<Post>,
  ) {}

  // Save an item. Saving it twice is not an error: it just stays saved (idempotent).
  async add(userId: string, targetType: FavouriteType, targetId: string) {
    const summary = await this.describe(targetType, targetId, userId);
    if (!summary) throw new NotFoundException('Item not found');
    if (!summary.available) throw new BadRequestException('This item cannot be saved (it is cancelled, hidden or private)');
    await this.favourites.updateOne(
      { userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) },
      { $setOnInsert: { userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) } },
      { upsert: true },
    );
    return { favourited: true };
  }

  async remove(userId: string, targetType: FavouriteType, targetId: string) {
    this.assertType(targetType);
    if (!Types.ObjectId.isValid(targetId)) throw new BadRequestException('Invalid id');
    await this.favourites.deleteOne({ userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) });
    return { favourited: false };
  }

  async status(userId: string, targetType: FavouriteType, targetId: string) {
    this.assertType(targetType);
    if (!Types.ObjectId.isValid(targetId)) throw new BadRequestException('Invalid id');
    const found = await this.favourites.exists({ userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) });
    return { favourited: !!found };
  }

  async list(userId: string, type?: string) {
    if (type) this.assertType(type);
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
    if (type) filter.targetType = type;
    const saved = await this.favourites.find(filter).sort({ createdAt: -1 }).lean();
    const items = await Promise.all(
      saved.map(async (f) => {
        const summary = await this.describe(f.targetType, String(f.targetId), userId);
        return summary
          ? { ...summary, savedAt: (f as { createdAt?: Date }).createdAt ?? new Date() }
          : { targetType: f.targetType, targetId: String(f.targetId), savedAt: new Date(), title: 'Deleted item', subtitle: '', href: '', available: false };
      }),
    );
    return { total: items.length, items };
  }

  private assertType(type: string): asserts type is FavouriteType {
    if (!Object.values(FavouriteType).includes(type as FavouriteType)) throw new BadRequestException('Invalid favourite type');
  }

  /** Loads the saved item and turns it into a small summary. Returns null if it no longer exists. */
  private async describe(type: FavouriteType, id: string, userId: string): Promise<Omit<FavouriteSummary, 'savedAt'> | null> {
    this.assertType(type);
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid id');
    const base = { targetType: type, targetId: id };

    if (type === FavouriteType.FLIGHT) {
      const f = await this.flights.findById(id).lean();
      if (!f) return null;
      return {
        ...base,
        title: `${f.flightNumber}: ${f.departureAirportCode} → ${f.arrivalAirportCode}`,
        subtitle: new Date(f.departureAt).toISOString(),
        href: `/flights/${id}`,
        available: f.status !== 'CANCELLED',
      };
    }
    if (type === FavouriteType.HOTEL) {
      const h = await this.hotels.findById(id).lean<{ name: string; city: string; status?: string }>();
      if (!h) return null;
      return { ...base, title: h.name, subtitle: h.city, href: `/hotels/${id}`, available: h.status !== 'INACTIVE' };
    }
    if (type === FavouriteType.ITINERARY) {
      const it = await this.itineraries.findById(id).lean<{ title: string; country: string; isPublic: boolean; owner: Types.ObjectId }>();
      if (!it) return null;
      const mine = String(it.owner) === userId;
      return {
        ...base,
        title: it.title,
        subtitle: it.country,
        href: mine ? `/itineraries/${id}` : `/itineraries/public/${id}`,
        available: it.isPublic || mine,
      };
    }
    const p = await this.posts.findById(id).lean<{ title: string; status: PostStatus; isHidden?: boolean; tags?: string[] }>();
    if (!p) return null;
    return {
      ...base,
      title: p.title,
      subtitle: (p.tags ?? []).map((t) => `#${t}`).join(' '),
      href: `/blog/${id}`,
      available: p.status === PostStatus.PUBLISHED && !p.isHidden,
    };
  }
}
