import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel('User') private users: Model<any>,
    @InjectModel('FlightBooking') private flightBookings: Model<any>,
    @InjectModel('HotelBooking') private hotelBookings: Model<any>,
    @InjectModel('Payment') private payments: Model<any>,
  ) {}

  async getAnalytics(days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const day = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };

    const [bookingsPerDay, revenuePerDay, usersByRole, hotelDest, flightDest] =
      await Promise.all([
        // bookings per day = flight + hotel bookings combined
        this.flightBookings.aggregate([
          { $match: { createdAt: { $gte: since } } },
          { $project: { createdAt: 1 } },
          {
            $unionWith: {
              coll: this.hotelBookings.collection.name,
              pipeline: [
                { $match: { createdAt: { $gte: since } } },
                { $project: { createdAt: 1 } },
              ],
            },
          },
          { $group: { _id: day, count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ]),

        // revenue per day from successful payments
        this.payments.aggregate([
          { $match: { createdAt: { $gte: since }, status: 'SUCCESS' } }, // ADJUST status value
          { $group: { _id: day, revenue: { $sum: '$amount' } } },        // ADJUST amount field
          { $sort: { _id: 1 } },
        ]),

        this.users.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),

        // top hotel cities
        this.hotelBookings.aggregate([
          { $lookup: { from: 'hotels', localField: 'hotelId', foreignField: '_id', as: 'h' } }, // ADJUST
          { $unwind: '$h' },
          { $group: { _id: '$h.city', count: { $sum: 1 } } },
        ]),

        // top flight destination cities
        this.flightBookings.aggregate([
          { $lookup: { from: 'flights', localField: 'flightId', foreignField: '_id', as: 'f' } }, // ADJUST
          { $unwind: '$f' },
          { $lookup: { from: 'airports', localField: 'f.arrivalAirportId', foreignField: '_id', as: 'a' } }, // ADJUST
          { $unwind: '$a' },
          { $group: { _id: '$a.city', count: { $sum: 1 } } },
        ]),
      ]);

    // merge hotel + flight destinations, take top 5
    const merged = new Map<string, number>();
    [...hotelDest, ...flightDest].forEach((d) =>
      merged.set(d._id, (merged.get(d._id) ?? 0) + d.count),
    );
    const topDestinations = [...merged.entries()]
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      days,
      bookingsPerDay: bookingsPerDay.map((d) => ({ date: d._id, count: d.count })),
      revenuePerDay: revenuePerDay.map((d) => ({ date: d._id, revenue: d.revenue })),
      usersByRole: usersByRole.map((d) => ({ role: d._id, count: d.count })),
      topDestinations,
    };
  }
}