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
  let service: PublicItinerariesService;

  beforeEach(() => {
    model = { findOne: jest.fn(), create: jest.fn() };
    transports = { find: jest.fn(), insertMany: jest.fn() };
    service = new PublicItinerariesService(model as any, transports as any);
  });

  it('shows a public itinerary', async () => {
    model.findOne.mockReturnValue(leanQuery({ _id: ITINERARY_ID, isPublic: true }));

    await expect(service.getOne(ITINERARY_ID)).resolves.toEqual(
      expect.objectContaining({ isPublic: true }),
    );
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
    transports.find.mockReturnValue(leanQuery([]));

    const copy = await service.clone(ITINERARY_ID, user);

    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({
      owner: USER_ID,
      isPublic: false,
      clonedFrom: source._id,
      originalAuthor: source.owner,
    }));
    expect(copy).toEqual(expect.objectContaining({ isPublic: false }));
  });
});
