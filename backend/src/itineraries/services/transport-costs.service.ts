import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { AuthUser } from '../../common/auth-user.interface';
import { CreateTransportCostDto, UpdateTransportCostDto } from '../dto/items.dto';
import { transportCostItineraryMatch } from '../itineraries.helpers';
import { ItinerariesService } from './itineraries.service';
import { TransportCost } from '../schemas/transport-cost.schema';

/** Intercity transport costs (ITN-16). Ownership is checked through the parent itinerary. */
@Injectable()
export class TransportCostsService {
  constructor(
    @InjectModel(TransportCost.name) private readonly model: Model<TransportCost>,
    private readonly itineraries: ItinerariesService,
  ) {}

  /** All transport costs of one of MY itineraries (ITN-16). */
  async list(itineraryId: string, user: AuthUser) {
    await this.itineraries.assertOwned(itineraryId, user);
    return this.model.aggregate<TransportCost>([
      { $match: transportCostItineraryMatch(itineraryId) },
      { $sort: { createdAt: 1 } },
    ]);
  }

  async add(itineraryId: string, dto: CreateTransportCostDto, user: AuthUser) {
    await this.itineraries.assertOwned(itineraryId, user);
    return this.model.create({ ...dto, itineraryId });
  }

  async update(id: string, dto: UpdateTransportCostDto, user: AuthUser) {
    const cost = await this.findOwned(id, user);
    return cost.set(dto).save();
  }

  async remove(id: string, user: AuthUser) {
    const cost = await this.findOwned(id, user);
    await cost.deleteOne();
    return { message: 'Transport cost deleted' };
  }

  private async findOwned(id: string, user: AuthUser) {
    const cost = await this.model.findById(id);
    if (!cost) throw new NotFoundException('Transport cost not found');
    await this.itineraries.assertOwned(String(cost.itineraryId), user);
    return cost;
  }
}