import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { LIMITS } from '../itineraries.constants';
import { DaysService } from './days.service';

const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'traveler@test.com', role: Role.USER };

describe('DaysService', () => {
  let itineraries: { findOwned: jest.Mock };
  let service: DaysService;

  beforeEach(() => {
    itineraries = { findOwned: jest.fn() };
    service = new DaysService(itineraries as any);
  });

  it('does not add beyond the maximum day limit', async () => {
    itineraries.findOwned.mockResolvedValue({ days: { length: LIMITS.maxDays } });

    await expect(service.add(ITINERARY_ID, { city: 'Luxor' }, user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a missing day', async () => {
    itineraries.findOwned.mockResolvedValue({
      days: { id: jest.fn().mockReturnValue(null) },
    });

    await expect(
      service.update(ITINERARY_ID, new Types.ObjectId().toString(), { city: 'Cairo' }, user),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('keeps attached bookings when their itinerary day is removed', async () => {
    const dayId = new Types.ObjectId();
    const booking = { dayId };
    const days = [{ _id: dayId }] as any;
    days.id = jest.fn().mockReturnValue(days[0]);
    days.pull = jest.fn();
    const save = jest.fn().mockResolvedValue({ removed: true });
    itineraries.findOwned.mockResolvedValue({ days, bookings: [booking], save });

    await expect(service.remove(ITINERARY_ID, dayId.toString(), user)).resolves.toEqual({ removed: true });

    expect(booking.dayId).toBeUndefined();
    expect(days.pull).toHaveBeenCalledWith({ _id: dayId.toString() });
    expect(save).toHaveBeenCalled();
  });

  it('requires reorder to list every day exactly once', async () => {
    const first = new Types.ObjectId();
    const second = new Types.ObjectId();
    itineraries.findOwned.mockResolvedValue({
      days: [{ _id: first }, { _id: second }],
    });

    await expect(
      service.reorder(ITINERARY_ID, { dayIds: [first.toString()] }, user),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sorts days into the requested order', async () => {
    const first = new Types.ObjectId();
    const second = new Types.ObjectId();
    const save = jest.fn().mockResolvedValue({ reordered: true });
    const itinerary = {
      days: [{ _id: first }, { _id: second }],
      save,
    };
    itinerary.days.sort = jest.fn(function (compare: (a: any, b: any) => number) {
      Array.prototype.sort.call(itinerary.days, compare);
      return itinerary.days;
    }) as any;
    itineraries.findOwned.mockResolvedValue(itinerary);

    await expect(
      service.reorder(ITINERARY_ID, { dayIds: [second.toString(), first.toString()] }, user),
    ).resolves.toEqual({ reordered: true });
    expect(save).toHaveBeenCalled();
  });
});
