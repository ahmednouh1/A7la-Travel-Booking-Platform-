import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotels/schemas/hotel-booking.schema';

export interface AdminAnalyticsDto {
  days: number;
  bookingsPerDay: { date: string; count: number }[];
  revenuePerDay: { date: string; revenue: number }[];
  usersByRole: { role: string; count: number }[];
  topDestinations: { city: string; count: number }[];
}

interface CountRow {
  _id: string | null;
  count: number;
}

@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,

    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,


    @InjectConnection() private readonly connection: Connection,
  ) {}

  async getAnalytics(days = 30): Promise<AdminAnalyticsDto> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const day = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };

    const usersCol = this.connection.collection('users'); // ADJUST
    const paymentsCol = this.connection.collection('payments'); // ADJUST

    const [bookingsPerDay, revenuePerDay, usersByRole, hotelDest, flightDest] =
      await Promise.all([
        // Bookings per day: flight + hotel combined
        this.flightBookingModel
          .aggregate<CountRow>([
            { $match: { createdAt: { $gte: since } } },
            { $project: { createdAt: 1 } },
            {
              $unionWith: {
                coll: this.hotelBookingModel.collection.name,
                pipeline: [
                  { $match: { createdAt: { $gte: since } } },
                  { $project: { createdAt: 1 } },
                ],
              },
            },
            { $group: { _id: day, count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
          ])
          .exec(),

        // Revenue per day from successful payments
        paymentsCol
          .aggregate<{ _id: string; revenue: number }>([
            {
                $match: {
                    createdAt: { $gte: since },
                    status: 'SUCCEEDED',
                    },
                },
                { $group: { _id: day, revenue: { $sum: '$amount' } } },
            { $sort: { _id: 1 } },
          ])
          .toArray(),

        // Users by role
        usersCol
          .aggregate<CountRow>([
            { $group: { _id: '$role', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
          ])
          .toArray(),

        // Hotel destinations
        this.hotelBookingModel
          .aggregate<CountRow>([
            {
              $lookup: {
                from: 'hotels',
                localField: 'hotelId', // ADJUST
                foreignField: '_id',
                as: 'h',
              },
            },
            { $unwind: '$h' },
            { $group: { _id: '$h.city', count: { $sum: 1 } } }, // ADJUST city field
          ])
          .exec(),

        // Flight destinations
        this.flightBookingModel
        .aggregate<CountRow>([
            {
            $lookup: {
                from: 'flights',
                localField: 'flightId', // ADJUST: check the FlightBooking schema
                foreignField: '_id',
                as: 'f',
            },
            },
            { $unwind: '$f' },
            {
            $lookup: {
                from: 'airports',
                localField: 'f.arrivalAirportCode',
                foreignField: 'code', // ADJUST: field name in the Airport schema
                as: 'a',
            },
            },
            { $unwind: { path: '$a', preserveNullAndEmptyArrays: true } },
            {
            $group: {
                // use the airport city if found, otherwise fall back to the code (e.g. "CAI")
                _id: { $ifNull: ['$a.city', '$f.arrivalAirportCode'] },
                count: { $sum: 1 },
            },
            },
        ])
        .exec(),
      ]);

    const merged = new Map<string, number>();
    [...hotelDest, ...flightDest].forEach((d) => {
      if (!d._id) return;
      merged.set(d._id, (merged.get(d._id) ?? 0) + d.count);
    });

    const topDestinations = [...merged.entries()]
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      days,
      bookingsPerDay: bookingsPerDay.map((d) => ({
        date: String(d._id),
        count: d.count,
      })),
      revenuePerDay: revenuePerDay.map((d) => ({
        date: d._id,
        revenue: d.revenue,
      })),
      usersByRole: usersByRole.map((d) => ({
        role: String(d._id),
        count: d.count,
      })),
      topDestinations,
    };
  }
}