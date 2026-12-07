import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import type { AuthUser } from '../../common/auth-user.interface';
import { AttachBookingDto } from '../dto/itinerary.dto';
import { Itinerary } from '../schemas/itinerary.schema';
import { ItinerariesService } from './itineraries.service';

@Injectable()
export class ItineraryBonusesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly model: Model<Itinerary>,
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
        userId: user.userId,
        bookingStatus: 'CONFIRMED',
      }).lean();
      if (!booking) throw new NotFoundException('Confirmed hotel booking not found');
    } else if (dto.bookingType === 'flight') {
      const FlightBooking = this.connection.models.FlightBooking;
      if (!FlightBooking) throw new BadRequestException('Flight booking module is not available');

      const booking = await FlightBooking.findOne({
        _id: dto.bookingId,
        userId: user.userId,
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

      doc.end();
    });
  }
}
