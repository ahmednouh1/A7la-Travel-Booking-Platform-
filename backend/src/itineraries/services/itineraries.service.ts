import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { AuthUser } from '../../common/auth-user.interface';
import type { PaginationQueryDto } from '../../common/pagination-query.dto';
import { CreateItineraryDto, SearchFlightsDto, UpdateItineraryDto } from '../dto/itinerary.dto';
import { LIST_FIELDS } from '../itineraries.constants';
import { ownedBy, paginate } from '../itineraries.helpers';
import { Itinerary } from '../schemas/itinerary.schema';
import { TransportCost } from '../schemas/transport-cost.schema';
import { FlightsService } from '../../flights/flights.service';
import { HotelsService } from '../../hotels/hotels.service';
import { SearchHotelsDto } from '../../hotels/dto/search-hotels.dto';

/** Create, list, read, update and delete MY itineraries (ITN-01, ITN-03, ITN-20). */
@Injectable()
export class ItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly model: Model<Itinerary>,
    @InjectModel(TransportCost.name) private readonly transports: Model<TransportCost>,
    private readonly flights: FlightsService,
    private readonly hotels: HotelsService,
  ) {}

  create(dto: CreateItineraryDto, user: AuthUser) {
    return this.model.create({ ...dto, owner: user.userId });
  }

  listMine(user: AuthUser, query: PaginationQueryDto) {
    return paginate(this.model, { owner: user.userId }, query, LIST_FIELDS);
  }

  /** Other services call these two instead of repeating the ownership check. */
  async findOwned(id: string, user: AuthUser) {
    const itinerary = await this.model.findOne(ownedBy(id, user));
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    return itinerary;
  }

  async assertOwned(id: string, user: AuthUser): Promise<void> {
    if (!(await this.model.exists(ownedBy(id, user)))) throw new NotFoundException('Itinerary not found');
  }

  async update(id: string, dto: UpdateItineraryDto, user: AuthUser) {
    const itinerary = await this.findOwned(id, user);
    return itinerary.set(dto).save(); // save() also re-derives the dates if startDate changed
  }

  async searchFlights(id: string, query: SearchFlightsDto, user: AuthUser) {
    await this.findOwned(id, user);
    return this.flights.search({ ...query });
  }

  async searchHotels(id: string, query: SearchHotelsDto, user: AuthUser) {
    await this.findOwned(id, user);
    return this.hotels.search(query);
  }

  async remove(id: string, user: AuthUser) {
    const deleted = await this.model.findOneAndDelete(ownedBy(id, user));
    if (!deleted) throw new NotFoundException('Itinerary not found');
    await this.transports.collection.deleteMany({
      itineraryId: { $in: [String(deleted._id), deleted._id] },
    });
    return { message: 'Itinerary deleted' };
  }
}