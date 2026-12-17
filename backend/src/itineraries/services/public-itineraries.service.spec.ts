import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { PublicItinerariesService } from './public-itineraries.service';

const OWNER_ID = new Types.ObjectId().toString();
const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'traveler@test.com', role: Role.USER };

function leanQuery(result: unknown) {
  return {
    lean: jest.fn().mockResolvedValue(result),
  };
}

describe('PublicItinerariesService', () => {
  let model: Record<string, jest.Mock>;
  let transports: Record<string, jest.Mock>;
  let users: Record<string, jest.Mock>;
  let service: PublicItinerariesService;

  beforeEach(() => {
    model = { findOne: jest.fn(), create: jest.fn() };
    transports = { aggregate: jest.fn().mockResolvedValue([]), insertMany: jest.fn() };
    users = {
      findById: jest.fn().mockReturnValue(leanQuery({ firstName: 'Ahmed', lastName: 'Hany' })),
      find: jest.fn().mockReturnValue({ distinct: jest.fn().mockResolvedValue([]) }),
    };
    service = new PublicItinerariesService(model as any, transports as any, users as any);
  });

  it('returns transport costs and author attribution for a public itinerary', async () => {
    const owner = new Types.ObjectId(OWNER_ID);
    const itineraryObjectId = new Types.ObjectId(ITINERARY_ID);
    const costs = [{ fromCity: 'Cairo', toCity: 'Luxor', amount: 100, currency: 'EGP' }];
    model.findOne.mockReturnValue(leanQuery({
      _id: itineraryObjectId,
      isPublic: true,
      owner,
      originalAuthor: null,
      clonedFrom: null,
    }));
    users.findById.mockReturnValue(leanQuery({ firstName: 'Ahmed', lastName: 'Hany' }));
    transports.aggregate.mockResolvedValue(costs);

    await expect(service.getOne(ITINERARY_ID)).resolves.toEqual(expect.objectContaining({
      isPublic: true,
      attribution: { authorName: 'Ahmed Hany', isClone: false },
      transportCosts: costs,
    }));
    expect(users.findById).toHaveBeenCalledWith(owner, 'firstName lastName status');
    const pipeline = transports.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.$or[0].itineraryId.toString()).toBe(ITINERARY_ID);
    expect(pipeline[0].$match.$or[1].itineraryId).toBe(ITINERARY_ID);
    expect(pipeline[1]).toEqual({ $sort: { createdAt: 1 } });
  });

  it('attributes a public clone to its original author', async () => {
    const originalAuthor = new Types.ObjectId(OWNER_ID);
    model.findOne.mockReturnValue(leanQuery({
      _id: ITINERARY_ID,
      isPublic: true,
      owner: new Types.ObjectId(USER_ID),
      originalAuthor,
      clonedFrom: new Types.ObjectId(),
    }));
    users.findById.mockReturnValue(leanQuery({ firstName: 'Original', lastName: 'Author' }));

    await expect(service.getOne(ITINERARY_ID)).resolves.toEqual(expect.objectContaining({
      attribution: { authorName: 'Original Author', isClone: true },
    }));
    expect(users.findById).toHaveBeenCalledWith(originalAuthor, 'firstName lastName status');
  });

  it('rejects a missing or private public lookup', async () => {
    model.findOne.mockReturnValue(leanQuery(null));

    await expect(service.getOne(ITINERARY_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('clones public content into a private copy with attribution', async () => {
    const source = {
      _id: new Types.ObjectId(ITINERARY_ID),
      owner: new Types.ObjectId(OWNER_ID),
      title: 'Egypt trip',
      country: 'Egypt',
      startDate: new Date('2026-12-20'),
      days: [{ city: 'Cairo' }],
    };
    model.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(source) });
    model.create.mockResolvedValue({ _id: new Types.ObjectId(), isPublic: false });
    const cost = { fromCity: 'Cairo', toCity: 'Luxor', amount: 100, currency: 'EGP' };
    transports.aggregate.mockResolvedValue([cost]);

    const copy = await service.clone(ITINERARY_ID, user);

    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({
      owner: USER_ID,
      isPublic: false,
      clonedFrom: source._id,
      originalAuthor: source.owner,
    }));
    const pipeline = transports.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.$or[0].itineraryId.toString()).toBe(String(source._id));
    expect(pipeline[0].$match.$or[1].itineraryId).toBe(String(source._id));
    expect(pipeline[1]).toEqual({ $project: { _id: 0, itineraryId: 0, createdAt: 0, updatedAt: 0, __v: 0 } });
    expect(transports.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ ...cost, itineraryId: copy._id }),
    ]);
    expect(copy).toEqual(expect.objectContaining({ isPublic: false }));
  });

  it('hides public itineraries of deactivated accounts from search and detail (ACC-12)', async () => {
    const gone = new Types.ObjectId();
    users.find.mockReturnValue({ distinct: jest.fn().mockResolvedValue([gone]) });
    model.find = jest.fn().mockReturnValue({ sort: () => ({ skip: () => ({ limit: () => ({ lean: jest.fn().mockResolvedValue([]) }) }) }) });
    model.countDocuments = jest.fn().mockResolvedValue(0);
    await service.search({} as any);
    const filter = model.find.mock.calls[0][0];
    expect(filter.$and).toContainEqual({ owner: { $nin: [gone, String(gone)] } });

    model.findOne.mockReturnValue(leanQuery(null));
    await expect(service.getOne(ITINERARY_ID)).rejects.toThrow(NotFoundException);
    expect(model.findOne.mock.calls[0][0].owner).toEqual({ $nin: [gone, String(gone)] });
  });

  it('shows "Deleted user" when the original author of a clone is deactivated (ACC-12)', async () => {
    model.findOne.mockReturnValue(leanQuery({ _id: ITINERARY_ID, isPublic: true, owner: USER_ID, originalAuthor: OWNER_ID, clonedFrom: ITINERARY_ID }));
    users.findById.mockReturnValue(leanQuery({ firstName: 'Ahmed', lastName: 'Hany', status: 'DEACTIVATED' }));
    const result = await service.getOne(ITINERARY_ID);
    expect(result.attribution).toEqual({ authorName: 'Deleted user', isClone: true });
  });
});
