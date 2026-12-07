import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { TransportCostsService } from './transport-costs.service';

const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'traveler@test.com', role: Role.USER };

describe('TransportCostsService', () => {
  let model: { find: jest.Mock };
  let itineraries: { assertOwned: jest.Mock };
  let service: TransportCostsService;

  beforeEach(() => {
    model = { find: jest.fn() };
    itineraries = { assertOwned: jest.fn() };
    service = new TransportCostsService(model as any, itineraries as any);
  });

  it('lists costs only after confirming the itinerary belongs to the user', async () => {
    const costs = [{ fromCity: 'Cairo', toCity: 'Luxor' }];
    const lean = jest.fn().mockResolvedValue(costs);
    const sort = jest.fn().mockReturnValue({ lean });
    model.find.mockReturnValue({ sort });

    await expect(service.list(ITINERARY_ID, user)).resolves.toEqual(costs);
    expect(itineraries.assertOwned).toHaveBeenCalledWith(ITINERARY_ID, user);
    expect(model.find).toHaveBeenCalledWith({ itineraryId: ITINERARY_ID });
    expect(sort).toHaveBeenCalledWith({ createdAt: 1 });
    expect(lean).toHaveBeenCalled();
  });
});
