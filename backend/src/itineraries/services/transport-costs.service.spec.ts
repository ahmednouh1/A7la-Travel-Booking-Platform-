import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { TransportCostSchema } from '../schemas/transport-cost.schema';
import { TransportCostsService } from './transport-costs.service';

const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'traveler@test.com', role: Role.USER };

describe('TransportCostsService', () => {
  let model: { aggregate: jest.Mock };
  let itineraries: { assertOwned: jest.Mock };
  let service: TransportCostsService;

  beforeEach(() => {
    model = { aggregate: jest.fn() };
    itineraries = { assertOwned: jest.fn() };
    service = new TransportCostsService(model as any, itineraries as any);
  });

  it('stores itinerary references as ObjectIds', () => {
    expect(TransportCostSchema.path('itineraryId').instance).toBe('ObjectId');
  });

  it('lists costs only after confirming the itinerary belongs to the user', async () => {
    const costs = [{ fromCity: 'Cairo', toCity: 'Luxor' }];
    model.aggregate.mockResolvedValue(costs);

    await expect(service.list(ITINERARY_ID, user)).resolves.toEqual(costs);
    expect(itineraries.assertOwned).toHaveBeenCalledWith(ITINERARY_ID, user);
    const pipeline = model.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.$or[0].itineraryId.toString()).toBe(ITINERARY_ID);
    expect(pipeline[0].$match.$or[1].itineraryId).toBe(ITINERARY_ID);
    expect(pipeline[1]).toEqual({ $sort: { createdAt: 1 } });
  });
});
