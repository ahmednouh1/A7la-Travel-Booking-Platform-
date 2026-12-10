import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user.interface';
import { CreateDayDto, ReorderDaysDto, UpdateDayDto } from '../dto/itinerary.dto';
import { LIMITS } from '../itineraries.constants';
import { ItinerariesService } from './itineraries.service';

/**
 * Days (ITN-05, 07, 08). We only change the ORDER of the days array;
 * the schema hook then renumbers days and re-dates them automatically.
 */
@Injectable()
export class DaysService {
  constructor(private readonly itineraries: ItinerariesService) {}

  async add(id: string, dto: CreateDayDto, user: AuthUser) {
    const itinerary = await this.itineraries.findOwned(id, user);
    if (itinerary.days.length >= LIMITS.maxDays) {
      throw new BadRequestException(`An itinerary can have at most ${LIMITS.maxDays} days`);
    }
    const day = itinerary.days.create({ city: dto.city, notes: dto.notes });
    itinerary.days.splice(dto.position ?? itinerary.days.length, 0, day);
    return itinerary.save();
  }

  async update(id: string, dayId: string, dto: UpdateDayDto, user: AuthUser) {
    const itinerary = await this.itineraries.findOwned(id, user);
    const day = itinerary.days.id(dayId);
    if (!day) throw new NotFoundException('Day not found');
    day.set(dto);
    return itinerary.save();
  }

  async remove(id: string, dayId: string, user: AuthUser) {
    const itinerary = await this.itineraries.findOwned(id, user);
    if (!itinerary.days.id(dayId)) throw new NotFoundException('Day not found');
    itinerary.bookings?.forEach((booking) => {
      if (booking.dayId?.equals(dayId)) booking.dayId = undefined;
    });
    itinerary.days.pull({ _id: dayId });
    return itinerary.save();
  }

  async reorder(id: string, { dayIds }: ReorderDaysDto, user: AuthUser) {
    const itinerary = await this.itineraries.findOwned(id, user);
    const rank = new Map(dayIds.map((dayId, index) => [dayId, index]));
    const sameDays = dayIds.length === itinerary.days.length && itinerary.days.every((d) => rank.has(String(d._id)));
    if (!sameDays || rank.size !== dayIds.length) {
      throw new BadRequestException('dayIds must list every day of this itinerary exactly once');
    }
    itinerary.days.sort((a, b) => (rank.get(String(a._id)) ?? 0) - (rank.get(String(b._id)) ?? 0));
    return itinerary.save();
  }
}