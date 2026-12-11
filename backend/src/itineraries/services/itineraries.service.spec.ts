import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { ItinerariesService } from './itineraries.service';

const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'ahmed@test.com', role: Role.USER };

describe('ItinerariesService', () => {
  let model: Record<string, jest.Mock>;
  let transports: { collection: { deleteMany: jest.Mock } };
  let flights: Record<string, jest.Mock>;
  let hotels: Record<string, jest.Mock>;
  let service: ItinerariesService;

  beforeEach(() => {
    model = {
      create: jest.fn(),
      find: jest.fn(),
      countDocuments: jest.fn(),
      findOne: jest.fn(),
      exists: jest.fn(),
      findOneAndDelete: jest.fn(),
    };
    transports = { collection: { deleteMany: jest.fn() } };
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

  it('includes the public status in itinerary list results', async () => {
    const items = [{ _id: ITINERARY_ID, isPublic: true }];
    const lean = jest.fn().mockResolvedValue(items);
    const limit = jest.fn().mockReturnValue({ lean });
    const skip = jest.fn().mockReturnValue({ limit });
    const sort = jest.fn().mockReturnValue({ skip });
    model.find.mockReturnValue({ sort });
    model.countDocuments.mockResolvedValue(1);

    await expect(service.listMine(user, {} as any)).resolves.toEqual(
      expect.objectContaining({ items }),
    );
    expect(model.find).toHaveBeenCalledWith(
      { owner: USER_ID },
      expect.stringContaining('isPublic'),
    );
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
    const itineraryId = new Types.ObjectId(ITINERARY_ID);
    model.findOneAndDelete.mockResolvedValue({ _id: itineraryId });
    transports.collection.deleteMany.mockResolvedValue({ deletedCount: 2 });

    await expect(service.remove(ITINERARY_ID, user)).resolves.toEqual({ message: 'Itinerary deleted' });
    expect(transports.collection.deleteMany).toHaveBeenCalledWith({
      itineraryId: { $in: [ITINERARY_ID, itineraryId] },
    });
  });
});
