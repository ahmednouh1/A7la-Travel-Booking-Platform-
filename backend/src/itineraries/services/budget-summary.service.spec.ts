import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { BudgetSummaryService } from './budget-summary.service';

const USER_ID = new Types.ObjectId().toString();
const ITINERARY_ID = new Types.ObjectId().toString();
const user = { userId: USER_ID, email: 'traveler@test.com', role: Role.USER };

describe('BudgetSummaryService transport totals', () => {
  it('includes transport costs in the grand total', async () => {
    const itineraryModel = {
      aggregate: jest.fn().mockResolvedValue([{
        _id: { dayId: new Types.ObjectId(), category: 'food', currency: 'EUR' },
        amount: 500,
      }]),
    };
    const transportModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([{ currency: 'EGP', amount: 1000 }]),
      }),
    };
    const itineraries = {
      findOwned: jest.fn().mockResolvedValue({
        days: [{ _id: new Types.ObjectId(), dayNumber: 1, date: new Date(), city: 'Cairo' }],
      }),
    };
    const fx = {
      getRates: jest.fn().mockResolvedValue({ USD: 1, EUR: 0.92, EGP: 49 }),
      convert: jest.fn((amount: number, from: string, to: string, rates: Record<string, number>) =>
        (amount / rates[from]) * rates[to]),
    };

    const service = new BudgetSummaryService(
      itineraryModel as any,
      transportModel as any,
      itineraries as any,
      fx as any,
    );

    const result = await service.summary(ITINERARY_ID, 'EUR', user);

    expect(transportModel.find).toHaveBeenCalled();
    expect(result.intercityTransport).toBeCloseTo(1000 / 49 * 0.92, 2);
    expect(result.grandTotal).toBeCloseTo(500 + 1000 / 49 * 0.92, 2);
  });
});
