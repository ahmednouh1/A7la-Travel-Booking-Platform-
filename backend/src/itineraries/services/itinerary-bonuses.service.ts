import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import type { AuthUser } from '../../common/auth-user.interface';
import { AttachBookingDto } from '../dto/itinerary.dto';
import { transportCostItineraryMatch } from '../itineraries.helpers';
import { Itinerary } from '../schemas/itinerary.schema';
import { TransportCost } from '../schemas/transport-cost.schema';
import { ItinerariesService } from './itineraries.service';
import { sameId } from '../../payments/same-id';

@Injectable()
export class ItineraryBonusesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly model: Model<Itinerary>,
    @InjectModel(TransportCost.name) private readonly transports: Model<TransportCost>,
    @InjectConnection() private readonly connection: Connection,
    private readonly itineraries: ItinerariesService,
  ) {}

  async attachBooking(id: string, dto: AttachBookingDto, user: AuthUser) {
    const itinerary = await this.itineraries.findOwned(id, user);
    const dayExists = itinerary.days.some((day) => String(day._id) === dto.dayId);
    if (!dayExists) throw new NotFoundException('Itinerary day not found');

    if (dto.bookingType === 'hotel') {
      const HotelBooking = this.connection.models.HotelBooking;
      if (!HotelBooking) throw new BadRequestException('Hotel booking module is not available');

      const booking = await HotelBooking.findOne({
        _id: dto.bookingId,
        userId: sameId(user.userId), // saved as text or ObjectId (Mongoose 9 Mixed), match both
        bookingStatus: 'CONFIRMED',
      }).lean();
      if (!booking) throw new NotFoundException('Confirmed hotel booking not found');
    } else if (dto.bookingType === 'flight') {
      const FlightBooking = this.connection.models.FlightBooking;
      if (!FlightBooking) throw new BadRequestException('Flight booking module is not available');

      const booking = await FlightBooking.findOne({
        _id: dto.bookingId,
        userId: sameId(user.userId), // flight bookings save it as an ObjectId
        status: 'CONFIRMED',
      }).lean();
      if (!booking) throw new NotFoundException('Confirmed flight booking not found');
    }

    const bookingId = new Types.ObjectId(dto.bookingId);
    const alreadyAttached = itinerary.bookings?.some(
      (booking) => booking.bookingType === dto.bookingType && booking.bookingId.equals(bookingId),
    );
    if (alreadyAttached) throw new BadRequestException('Booking is already attached to this itinerary');

    itinerary.bookings ??= [];
    itinerary.bookings.push({ bookingType: dto.bookingType, bookingId, dayId: new Types.ObjectId(dto.dayId) });
    await itinerary.save();
    return itinerary.bookings;
  }

  async createPdf(id: string, user: AuthUser): Promise<Buffer> {
    const itinerary = await this.itineraries.findOwned(id, user);
    const transportCosts = await this.transports.aggregate<TransportCost>([
      { $match: transportCostItineraryMatch(String(itinerary._id)) },
      { $sort: { createdAt: 1 } },
    ]);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).text(itinerary.title, { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Country: ${itinerary.country}`);
      doc.text(`Start date: ${itinerary.startDate.toISOString().slice(0, 10)}`);

      for (const day of itinerary.days) {
        doc.moveDown();
        doc.fontSize(14).text(`Day ${day.dayNumber}: ${day.city}`);
        doc.fontSize(10).text(day.date.toISOString().slice(0, 10));
        if (day.notes) doc.text(`Notes: ${day.notes}`);

        for (const activity of day.activities) {
          doc.text(`- ${activity.title}${activity.location ? ` (${activity.location})` : ''}`);
        }

        for (const budget of day.budgets) {
          doc.text(`- ${budget.category}: ${budget.amount} ${budget.currency}${budget.description ? ` - ${budget.description}` : ''}`);
        }
      }

      if (transportCosts.length > 0) {
        doc.moveDown();
        doc.fontSize(14).text('Intercity transport costs');
        doc.fontSize(10);
        for (const cost of transportCosts) {
          doc.text(`${cost.fromCity} to ${cost.toCity} (${cost.mode}): ${cost.amount} ${cost.currency}${cost.notes ? ` - ${cost.notes}` : ''}`);
        }
      }

      if (itinerary.bookings?.length) {
        doc.moveDown();
        doc.fontSize(14).text('Attached bookings');
        doc.fontSize(10);
        for (const booking of itinerary.bookings) {
          const day = itinerary.days.find((item) => String(item._id) === String(booking.dayId));
          const dayLabel = day ? ` · Day ${day.dayNumber}: ${day.city}` : '';
          doc.text(`${booking.bookingType} booking ${booking.bookingId}${dayLabel}`);
        }
      }

      doc.end();
    });
  }
}
