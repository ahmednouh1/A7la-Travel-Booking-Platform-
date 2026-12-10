import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Flight } from '../flights/schemas/flight.schema';
import {
  HotelBooking,
  HotelBookingStatus,
} from '../hotels/schemas/hotel-booking.schema';
import { Hotel, HotelStatus } from '../hotels/schemas/hotel.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminProviderListDto, AdminProviderStatusResponseDto, } from './dto/admin-provider-response.dto';

export const PROVIDER_TYPES = ['airline', 'hotel'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const NOTIFICATION_TYPE = 'PROVIDER_DEACTIVATED';

interface TransitionResult {
  name: string;
  previousStatus: boolean | HotelStatus;
  newStatus: boolean | HotelStatus;
}

@Injectable()
export class AdminProvidersService {
  private readonly logger = new Logger(AdminProvidersService.name);

  constructor(
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBooking>,
    private readonly flightBookings: FlightBookingsService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

    /** Lists every airline and hotel, including inactive ones, so they can be reactivated. */
  async list(): Promise<AdminProviderListDto> {
    const [airlines, hotels] = await Promise.all([
      this.airlineModel.find().select('name isActive').sort({ name: 1 }).lean().exec(),
      this.hotelModel.find().select('name status').sort({ name: 1 }).lean().exec(),
    ]);
    const items = [
      ...airlines.map((a) => ({
        providerType: 'airline' as const,
        id: String(a._id),
        name: a.name,
        isActive: Boolean(a.isActive),
      })),
      ...hotels.map((h) => ({
        providerType: 'hotel' as const,
        id: String(h._id),
        name: h.name,
        isActive: h.status === HotelStatus.ACTIVE,
      })),
    ];
    return { items, total: items.length };
  }

  deactivate(actorId: string, type: string, id: string) {
    return this.changeStatus(actorId, type, id, false);
  }

  reactivate(actorId: string, type: string, id: string) {
    return this.changeStatus(actorId, type, id, true);
  }

  private async changeStatus(
    actorId: string,
    rawType: string,
    rawId: string,
    activate: boolean,
  ): Promise<AdminProviderStatusResponseDto> {
    const type = this.parseType(rawType);
    const id = this.normalizeId(rawId);

    // 1. Atomic conditional update. Existing bookings are never touched.
    const result =
      type === 'airline'
        ? await this.transitionAirline(id, activate)
        : await this.transitionHotel(id, activate);

    // 2. Notify affected users on deactivation only.
    let sent = 0;
    let failed = 0;
    let recipientLookupFailed = false;

    if (!activate) {
      let userIds: string[] = [];
      try {
        userIds = await this.findRecipients(type, id);
      } catch (err) {
        // The deactivation is already committed; log and continue.
        recipientLookupFailed = true;
        this.logger.error(
          `Failed to look up affected users for ${type} ${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
      ({ sent, failed } = await this.notifyUsers(userIds, type, id, result.name));
    }

    // 3. Audit (best-effort inside AuditLogsService).
    const details: Record<string, unknown> = {
      providerType: type,
      previousStatus: result.previousStatus,
      newStatus: result.newStatus,
    };
    if (!activate) {
      details.notificationsSent = sent;
      details.notificationsFailed = failed;
      if (recipientLookupFailed) {
        details.recipientLookupFailed = true;
      }
    }
    await this.auditLogs.log(
      actorId,
      activate ? 'PROVIDER_REACTIVATED' : 'PROVIDER_DEACTIVATED',
      type === 'airline' ? 'Airline' : 'Hotel',
      id,
      details,
    );

    const label = type === 'airline' ? 'Airline' : 'Hotel';
    return {
      message: `${label} ${activate ? 'reactivated' : 'deactivated'}`,
      providerType: type,
      providerId: id,
      name: result.name,
      previousStatus: result.previousStatus,
      newStatus: result.newStatus,
      notificationsSent: sent,
      notificationsFailed: failed,
    };
  }

  // ---- transitions ----

  private async transitionAirline(id: string, activate: boolean): Promise<TransitionResult> {
    const oid = new Types.ObjectId(id);
    const updated = await this.airlineModel
      .findOneAndUpdate(
        { _id: oid, isActive: !activate },
        { $set: { isActive: activate } },
        { new: true },
      )
      .select('name')
      .lean()
      .exec();

    if (!updated) {
      if (!(await this.airlineModel.exists({ _id: oid }))) {
        throw new NotFoundException('Airline not found');
      }
      throw new ConflictException(
        activate ? 'Airline is already active' : 'Airline is already inactive',
      );
    }
    return { name: updated.name, previousStatus: !activate, newStatus: activate };
  }

  private async transitionHotel(id: string, activate: boolean): Promise<TransitionResult> {
    const oid = new Types.ObjectId(id);
    const from = activate ? HotelStatus.INACTIVE : HotelStatus.ACTIVE;
    const to = activate ? HotelStatus.ACTIVE : HotelStatus.INACTIVE;
    const updated = await this.hotelModel
      .findOneAndUpdate({ _id: oid, status: from }, { $set: { status: to } }, { new: true })
      .select('name')
      .lean()
      .exec();

    if (!updated) {
      if (!(await this.hotelModel.exists({ _id: oid }))) {
        throw new NotFoundException('Hotel not found');
      }
      throw new ConflictException(
        activate ? 'Hotel is already active' : 'Hotel is already inactive',
      );
    }
    return { name: updated.name, previousStatus: from, newStatus: to };
  }

  // ---- recipients and notifications ----

  private async findRecipients(type: ProviderType, id: string): Promise<string[]> {
    const now = new Date();
    const oid = new Types.ObjectId(id);

    if (type === 'airline') {
      const flights = await this.flightModel
        .find({
          airlineId: oid,
          departureAt: { $gt: now },
          status: { $ne: 'CANCELLED' },
        })
        .select('_id')
        .lean()
        .exec();
      const userIds = await this.flightBookings.findConfirmedUserIdsForFlights(
        flights.map((f) => f._id),
      );
      return [...new Set(userIds.map((u) => String(u)))];
    }

    const userIds = await this.hotelBookingModel
      .distinct('userId', {
        hotelId: oid,
        bookingStatus: HotelBookingStatus.CONFIRMED,
        checkIn: { $gt: now },
      })
      .exec();
    return [...new Set(userIds.map((u) => String(u)))];
  }

  private async notifyUsers(
    userIds: string[],
    type: ProviderType,
    providerId: string,
    name: string,
  ): Promise<{ sent: number; failed: number }> {
    if (userIds.length === 0) {
      return { sent: 0, failed: 0 };
    }
    const message =
      `The ${type} "${name}" has been deactivated. ` +
      'Your existing confirmed booking remains valid.';

    const results = await Promise.allSettled(
      userIds.map((userId) => this.notifications.create(userId, NOTIFICATION_TYPE, message)),
    );

    let sent = 0;
    let failed = 0;
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') {
        sent += 1;
      } else {
        failed += 1;
        this.logger.error(
          `Failed to notify user ${userIds[i]} about ${type} ${providerId} deactivation`,
          r.reason instanceof Error ? r.reason.stack : String(r.reason),
        );
      }
    });
    return { sent, failed };
  }

  // ---- validation ----

  private parseType(type: string): ProviderType {
    if (!(PROVIDER_TYPES as readonly string[]).includes(type)) {
      throw new BadRequestException(`Provider type must be one of: ${PROVIDER_TYPES.join(', ')}`);
    }
    return type as ProviderType;
  }

  private normalizeId(id: string): string {
    if (!OBJECT_ID_REGEX.test(id)) {
      throw new BadRequestException('Invalid provider id');
    }
    return id.toLowerCase();
  }
}