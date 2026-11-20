import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../../common/auth-user.interface';
import { FxService } from './fx.service';
import { oid, round2, sumInto } from '../itineraries.helpers';
import { ItinerariesService } from './itineraries.service';
import { Itinerary } from '../schemas/itinerary.schema';
import { TransportCost } from '../schemas/transport-cost.schema';

type BudgetRow = { _id: { dayId: Types.ObjectId; category: string; currency: string }; amount: number };
type TransportRow = { _id: string; amount: number };

const rounded = (map: Map<string, number>) =>
  Object.fromEntries([...map].map(([key, value]) => [key, round2(value)]));

/** Budget totals in the user's chosen currency (ITN-14, ITN-18). */
@Injectable()
export class BudgetSummaryService {
  constructor(
    @InjectModel(Itinerary.name) private readonly model: Model<Itinerary>,
    @InjectModel(TransportCost.name) private readonly transports: Model<TransportCost>,
    private readonly itineraries: ItinerariesService,
    private readonly fx: FxService,
  ) {}

  async summary(id: string, currency: string | undefined, user: AuthUser) {
    const target = currency ?? 'USD';
    const itinerary = await this.itineraries.findOwned(id, user);

    // 1) MongoDB adds up the amounts per (day, category, currency)
    const rows = await this.model.aggregate<BudgetRow>([
      { $match: { _id: oid(id) } },
      { $unwind: '$days' },
      { $unwind: '$days.budgets' },
      { $group: {
          _id: { dayId: '$days._id', category: '$days.budgets.category', currency: '$days.budgets.currency' },
          amount: { $sum: '$days.budgets.amount' } } },
    ]);
    const transportCosts = await this.transports.find(
      { $or: [{ itineraryId: oid(id) }, { itineraryId: id }] },
      { currency: 1, amount: 1 },
    ).lean();
    const transportTotals = new Map<string, number>();
    for (const transport of transportCosts) {
      sumInto(transportTotals, transport.currency, transport.amount);
    }
    const transportRows: TransportRow[] = [...transportTotals].map(([_id, amount]) => ({ _id, amount }));

    // 2) Ask for exchange rates ONLY if some amount is in another currency
    const used = [...rows.map((r) => r._id.currency), ...transportRows.map((r) => r._id)];
    const rates = used.some((code) => code !== target) ? await this.fx.getRates() : {};
    const toTarget = (amount: number, from: string) =>
      from === target ? amount : this.fx.convert(amount, from, target, rates);

    // 3) Convert the few grouped rows and fold them into totals
    const byCategory = new Map<string, number>();
    const byDayId = new Map<string, number>();
    for (const { _id, amount } of rows) {
      const value = toTarget(amount, _id.currency);
      sumInto(byCategory, _id.category, value);
      sumInto(byDayId, String(_id.dayId), value);
    }
    const byCity = new Map<string, number>();
    const byDay = itinerary.days.map((day) => {
      const total = byDayId.get(String(day._id)) ?? 0;
      sumInto(byCity, day.city, total);
      return { dayId: day._id, dayNumber: day.dayNumber, date: day.date, city: day.city, total: round2(total) };
    });
    const intercityTransport = transportRows.reduce((sum, r) => sum + toTarget(r.amount, r._id), 0);
    const daysTotal = [...byDayId.values()].reduce((sum, v) => sum + v, 0);

    return {
      currency: target,
      byCategory: rounded(byCategory),
      byCity: rounded(byCity),
      byDay,
      intercityTransport: round2(intercityTransport),
      grandTotal: round2(daysTotal + intercityTransport),
    };
  }
}