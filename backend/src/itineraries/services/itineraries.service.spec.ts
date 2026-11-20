import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { ItinerariesService } from './itineraries.service';

const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'ahmed@test.com', role: Role.USER };

describe('ItinerariesService', () => {
  let model: Record<string, jest.Mock>;
  let transports: Record<string, jest.Mock>;
  let flights: Record<string, jest.Mock>;
  let hotels: Record<string, jest.Mock>;
  let service: ItinerariesService;

  beforeEach(() => {
    model = {
      create: jest.fn(),
      findOne: jest.fn(),
      exists: jest.fn(),
      findOneAndDelete: jest.fn(),
    };
    transports = { deleteMany: jest.fn() };
    flights = { search: jest.fn() };
    hotels = { search: jest.fn() };
    service = new ItinerariesService(model as any, transports as any, flights as any, hotels as any);
  });

  it('creates an itinerary owned by the authenticated user', async () => {
    const dto = { title: 'Luxor', country: 'Egypt', startDate: '2026-12-20' };
    model.create.mockResolvedValue({ _id: ITINERARY_ID, ...dto, owner: USER_ID });

    await expect(service.create(dto as any, user)).resolves.toEqual(
      expect.objectContaining({ owner: USER_ID }),
    );
    expect(model.create).toHaveBeenCalledWith({ ...dto, owner: USER_ID });
  });

  it('returns an owned itinerary', async () => {
    model.findOne.mockResolvedValue({ _id: ITINERARY_ID, owner: USER_ID });

    await expect(service.findOwned(ITINERARY_ID, user)).resolves.toEqual(
      expect.objectContaining({ _id: ITINERARY_ID }),
    );
    expect(model.findOne).toHaveBeenCalledWith({ _id: ITINERARY_ID, owner: USER_ID });
  });

  it('rejects another user itinerary', async () => {
    model.findOne.mockResolvedValue(null);

    await expect(service.findOwned(ITINERARY_ID, user)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('searches hotels only for an owned itinerary', async () => {
    model.findOne.mockResolvedValue({ _id: ITINERARY_ID, owner: USER_ID });
    hotels.search.mockResolvedValue({ items: [] });
    const query = {
      destination: 'Cairo',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
      guests: 2,
    };

    await expect(service.searchHotels(ITINERARY_ID, query as any, user)).resolves.toEqual({ items: [] });
    expect(hotels.search).toHaveBeenCalledWith(query);
  });

  it('deletes the itinerary and its transport costs', async () => {
    model.findOneAndDelete.mockResolvedValue({ _id: ITINERARY_ID });
    transports.deleteMany.mockResolvedValue({ deletedCount: 2 });

    await expect(service.remove(ITINERARY_ID, user)).resolves.toEqual({ message: 'Itinerary deleted' });
    expect(transports.deleteMany).toHaveBeenCalledWith({ itineraryId: ITINERARY_ID });
  });
});
