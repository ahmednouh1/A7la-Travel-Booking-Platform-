import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { AuthUser } from '../../common/auth-user.interface';
import { User, UserStatus } from '../../users/schemas/user.schema';
import { SearchPublicDto } from '../dto/itinerary.dto';
import { LIST_FIELDS, WITHOUT_CHILD_IDS } from '../itineraries.constants';
import { escapeRegExp, paginate, transportCostItineraryMatch } from '../itineraries.helpers';
import { Itinerary } from '../schemas/itinerary.schema';
import { TransportCost } from '../schemas/transport-cost.schema';

const contains = (text: string) => new RegExp(escapeRegExp(text), 'i');

/** What other people can see (ITN-20, ITN-21): search, view, clone. */
@Injectable()
export class PublicItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly model: Model<Itinerary>,
    @InjectModel(TransportCost.name) private readonly transports: Model<TransportCost>,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  /** ACC-12: public itineraries of deactivated accounts are hidden (owner ids are stored as text or ObjectId). */
  private async hiddenOwners() {
    const ids = await this.users.find({ status: UserStatus.DEACTIVATED }).distinct('_id');
    return [...ids, ...ids.map(String)];
  }

  async search(query: SearchPublicDto) {
    const conditions: object[] = [{ isPublic: true }, { owner: { $nin: await this.hiddenOwners() } }];
    if (query.country) conditions.push({ country: contains(query.country) });
    if (query.city) conditions.push({ 'days.city': contains(query.city) });
    if (query.q) {
      const rx = contains(query.q);
      conditions.push({ $or: [{ title: rx }, { country: rx }, { 'days.city': rx }] });
    }
    return paginate(this.model, { $and: conditions }, query, LIST_FIELDS);
  }

  async getOne(id: string) {
    const itinerary = await this.model.findOne({ _id: id, isPublic: true, owner: { $nin: await this.hiddenOwners() } }).lean();
    if (!itinerary) throw new NotFoundException('Public itinerary not found');

    const authorId = itinerary.originalAuthor ?? itinerary.owner;
    const [author, transportCosts] = await Promise.all([
      this.users.findById(authorId, 'firstName lastName status').lean(),
      this.transports.aggregate<TransportCost>([
        { $match: transportCostItineraryMatch(String(itinerary._id)) },
        { $sort: { createdAt: 1 } },
      ]),
    ]);

    return {
      ...itinerary,
      attribution: {
        authorName: !author ? null : author.status === UserStatus.DEACTIVATED ? 'Deleted user' : `${author.firstName} ${author.lastName}`.trim(),
        isClone: Boolean(itinerary.clonedFrom),
      },
      transportCosts,
    };
  }

  /** An independent PRIVATE copy that remembers where it came from. */
  async clone(id: string, user: AuthUser) {
    const source = await this.model
      .findOne({ _id: id, $or: [{ isPublic: true }, { owner: user.userId }] }, WITHOUT_CHILD_IDS)
      .lean();
    if (!source) throw new NotFoundException('Itinerary not found');

    const copy = await this.model.create({
      owner: user.userId,
      title: source.title,
      country: source.country,
      startDate: source.startDate,
      days: source.days, // nested ids were left out, so MongoDB creates fresh ones
      isPublic: false,
      clonedFrom: source._id,
      originalAuthor: source.originalAuthor ?? source.owner, // survives clones of clones
    });

    const costs = await this.transports.aggregate<TransportCost>([
      { $match: transportCostItineraryMatch(String(source._id)) },
      { $project: { _id: 0, itineraryId: 0, createdAt: 0, updatedAt: 0, __v: 0 } },
    ]);
    if (costs.length) {
      await this.transports.insertMany(costs.map((cost) => ({ ...cost, itineraryId: copy._id })));
    }
    return copy;
  }
}