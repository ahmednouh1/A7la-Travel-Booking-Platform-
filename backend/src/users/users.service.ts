import { ConflictException, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { User, UserDocument, UserStatus } from './schemas/user.schema';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  findById(id: string) {
    return this.userModel.findById(id);
  }

  findByIdWithPassword(id: string) {
    return this.userModel.findById(id).select('+passwordHash');
  }

  findByEmailWithPassword(email: string) {
    return this.userModel.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  }

  findByEmail(email: string) {
    return this.userModel.findOne({ email: email.toLowerCase() });
  }

  /** ACC-02: the user a verification link belongs to (the token hash is unique per user). */
  findByEmailVerifyTokenHash(tokenHash: string) {
    return this.userModel.findOne({ emailVerifyTokenHash: tokenHash }).select('+emailVerifyTokenHash');
  }

  /** ACC-07: the user a password reset link belongs to. */
  findByPasswordResetTokenHash(tokenHash: string) {
    return this.userModel
      .findOne({ passwordResetTokenHash: tokenHash })
      .select('+passwordHash +passwordResetTokenHash +passwordResetExpires');
  }

  existsByEmail(email: string) {
    return this.userModel.exists({ email: email.toLowerCase() });
  }

  create(data: Partial<User>) {
    return this.userModel.create(data);
  }

  updateProfile(id: string, data: UpdateProfileDto) {
    const update = { ...data, ...(data.phone === '' ? { phone: null } : {}) }; // '' clears the phone
    return this.userModel.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
  }

  /**
   * ACC-12: a traveler cannot deactivate while they still have an upcoming CONFIRMED
   * flight (not departed yet) or hotel stay (not checked out yet). They must cancel first.
   * Read straight from the collections so this module does not depend on flights/hotels.
   */
  async countUpcomingBookings(id: string): Promise<{ flights: number; hotels: number }> {
    const now = new Date();
    const userIds: unknown[] = Types.ObjectId.isValid(id) ? [new Types.ObjectId(id), id] : [id]; // ids are stored in both forms
    const flightIds = await this.connection
      .collection('flightbookings')
      .distinct('flightId', { userId: { $in: userIds }, status: 'CONFIRMED' });
    const flightIdsAny = flightIds.flatMap((f) => (Types.ObjectId.isValid(String(f)) ? [new Types.ObjectId(String(f)), String(f)] : [f]));
    const [flights, hotels] = await Promise.all([
      flightIds.length
        ? this.connection.collection('flights').countDocuments({ _id: { $in: flightIdsAny as never[] }, departureAt: { $gt: now } })
        : 0,
      this.connection
        .collection('hotelbookings')
        .countDocuments({ userId: { $in: userIds }, bookingStatus: 'CONFIRMED', checkOut: { $gt: now } }),
    ]);
    return { flights, hotels };
  }

  async deactivate(id: string) {
    const { flights, hotels } = await this.countUpcomingBookings(id);
    if (flights || hotels) {
      const parts = [flights && `${flights} upcoming flight booking${flights > 1 ? 's' : ''}`, hotels && `${hotels} upcoming hotel booking${hotels > 1 ? 's' : ''}`].filter(Boolean);
      throw new ConflictException(
        `You cannot deactivate your account while you have ${parts.join(' and ')}. Cancel them first, then try again.`,
      );
    }
    return this.userModel.findByIdAndUpdate(
      id,
      { $set: { status: UserStatus.DEACTIVATED } },
      { new: true },
    );
  }
}
