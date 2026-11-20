import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingAdapterService } from './booking-adapter.service';
import { BookingType } from './booking-type.enum';
import {
  PolicyAcceptance,
  PolicyAcceptanceDocument,
} from './schemas/policy-acceptance.schema';

@Injectable()
export class PoliciesService {
  constructor(
    @InjectModel(PolicyAcceptance.name)
    private acceptanceModel: Model<PolicyAcceptanceDocument>,
    private bookings: BookingAdapterService,
  ) {}

  async hasAccepted(
    type: BookingType,
    bookingId: string,
    userId: string,
  ): Promise<boolean> {
    const found = await this.acceptanceModel
      .exists({ bookingType: type, bookingId, userId })
      .exec();
    return found !== null;
  }

  async getPolicies(type: BookingType, bookingId: string, userId: string) {
    const policies = await this.bookings.getPolicies(type, bookingId, userId);
    const acceptance = await this.acceptanceModel
      .findOne({ bookingType: type, bookingId, userId })
      .exec();
    return {
      ...policies,
      accepted: acceptance !== null,
      acceptedAt: acceptance?.acceptedAt ?? null,
    };
  }

  async acceptPolicies(type: BookingType, bookingId: string, userId: string) {
    await this.bookings.getPolicies(type, bookingId, userId);
    const acceptance = await this.acceptanceModel
      .findOneAndUpdate(
        { bookingType: type, bookingId, userId },
        { $setOnInsert: { acceptedAt: new Date() } },
        { upsert: true, new: true },
      )
      .exec();
    return { accepted: true, acceptedAt: acceptance.acceptedAt };
  }
}