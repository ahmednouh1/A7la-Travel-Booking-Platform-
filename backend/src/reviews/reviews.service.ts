import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Review, ReviewDocument } from './schemas/review.schema';
import {
  HotelBooking,
  HotelBookingDocument,
  HotelBookingStatus,
} from '../hotels/schemas/hotel-booking.schema';
import { Hotel, HotelDocument } from '../hotels/schemas/hotel.schema';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import type { AuthUser } from '../common/auth-user.interface';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private reviewModel: Model<ReviewDocument>,
    @InjectModel(HotelBooking.name) private bookingModel: Model<HotelBookingDocument>,
    @InjectModel(Hotel.name) private hotelModel: Model<HotelDocument>,
    private notifications: NotificationsService,
  ) {}

  // HTL-23: only the booking owner, only after a completed (confirmed + checked-out) stay, once per booking
  async create(bookingId: string, user: AuthUser, dto: CreateReviewDto) {
    const booking = await this.bookingModel.findById(bookingId);
    if (!booking) throw new NotFoundException('Booking not found');

    if (booking.userId.toString() !== user.userId) {
      throw new ForbiddenException('You can only review your own bookings');
    }
    if (booking.bookingStatus !== HotelBookingStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed bookings can be reviewed');
    }
    if (new Date(booking.checkOut).getTime() > Date.now()) {
      throw new BadRequestException('You can review the hotel only after your stay is completed');
    }

    try {
      return await this.reviewModel.create({
        userId: new Types.ObjectId(user.userId),
        hotelId: booking.hotelId,
        bookingId: booking._id,
        rating: dto.rating,
        comment: dto.comment ?? '',
      });
    } catch (err: any) {
      if (err?.code === 11000) {
        throw new ConflictException('You have already reviewed this booking');
      }
      throw err;
    }
  }

  // HTL-23: the author can edit their review
  async update(reviewId: string, user: AuthUser, dto: UpdateReviewDto) {
    const review = await this.findOwned(reviewId, user, false);
    if (dto.rating !== undefined) review.rating = dto.rating;
    if (dto.comment !== undefined) review.comment = dto.comment;
    return review.save();
  }

  // HTL-23: the author (or an admin) can delete a review
  async remove(reviewId: string, user: AuthUser) {
    const review = await this.findOwned(reviewId, user, true);
    await review.deleteOne();
    return { message: 'Review deleted' };
  }

  // HTL-26 (optional): the moderator of the reviewed hotel writes (or edits) one public reply
  async reply(reviewId: string, user: AuthUser, dto: ReplyReviewDto) {
    const review = await this.findForHotelModerator(reviewId, user);
    const isNew = !review.reply;
    review.reply = { text: dto.text, moderatorId: new Types.ObjectId(user.userId), repliedAt: new Date() };
    await review.save();
    if (isNew) {
      const hotel = await this.hotelModel.findById(review.hotelId).select('name').lean();
      await this.notifications
        .create(review.userId.toString(), 'REVIEW_REPLY', `${hotel?.name ?? 'The hotel'} replied to your review.`)
        .catch(() => undefined); // a failed notification must not undo the reply
    }
    return review;
  }

  // HTL-26 (optional): the hotel moderator (or an admin) removes the reply
  async removeReply(reviewId: string, user: AuthUser) {
    const review =
      user.role === Role.ADMIN ? await this.reviewModel.findById(reviewId) : await this.findForHotelModerator(reviewId, user);
    if (!review) throw new NotFoundException('Review not found');
    if (!review.reply) throw new NotFoundException('This review has no reply');
    review.reply = null;
    await review.save();
    return { message: 'Reply deleted' };
  }

  // HTL-24: public list of a hotel's reviews with average rating
  async listForHotel(hotelId: string, query: PaginationQueryDto) {
    const hotelExists = await this.hotelModel.exists({ _id: hotelId });
    if (!hotelExists) throw new NotFoundException('Hotel not found');

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    // hotelId may be stored as an ObjectId or as a string, so match both forms
    const filter = { hotelId: { $in: [new Types.ObjectId(hotelId), hotelId] as any[] }, hidden: false };
    const sort: Record<string, 1 | -1> =
      query.sort === 'rating' ? { rating: -1, createdAt: -1 }
      : query.sort === 'oldest' ? { createdAt: 1 }
      : { createdAt: -1 };

    const [items, total, stats] = await Promise.all([
      this.reviewModel
        .find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'firstName lastName status')
        .lean()
        .then((rows) => rows.map(hideDeactivatedAuthor)),
      this.reviewModel.countDocuments(filter),
      this.reviewModel.aggregate<{ avg: number }>([
        { $match: filter },
        { $group: { _id: null, avg: { $avg: '$rating' } } },
      ]),
    ]);

    return {
      items,
      total,
      page,
      limit,
      averageRating: stats[0] ? Math.round(stats[0].avg * 10) / 10 : null,
    };
  }

  private async findForHotelModerator(reviewId: string, user: AuthUser) {
    const review = await this.reviewModel.findById(reviewId);
    if (!review) throw new NotFoundException('Review not found');
    if (user.role !== Role.HOTEL_MOD || !user.providerId || review.hotelId.toString() !== String(user.providerId)) {
      throw new ForbiddenException('Only the moderator of this hotel can reply to its reviews');
    }
    if (review.hidden) throw new BadRequestException('This review is hidden by moderation');
    return review;
  }

  private async findOwned(reviewId: string, user: AuthUser, allowAdmin: boolean) {
    const review = await this.reviewModel.findById(reviewId);
    if (!review) throw new NotFoundException('Review not found');
    const isAuthor = review.userId.toString() === user.userId;
    if (!isAuthor && !(allowAdmin && user.role === Role.ADMIN)) {
      throw new ForbiddenException('You can only change your own reviews');
    }
    return review;
  }
}

/** ACC-12: reviews by a deactivated account stay, but the author is shown as "Deleted user". */
function hideDeactivatedAuthor<T extends { userId?: unknown }>(review: T): T {
  const author = review.userId as { _id?: unknown; status?: string } | null;
  if (author && typeof author === 'object' && author.status === 'DEACTIVATED') {
    return { ...review, userId: { _id: author._id, firstName: 'Deleted', lastName: 'user' } };
  }
  if (author && typeof author === 'object') {
    const { status: _status, ...rest } = author;
    return { ...review, userId: rest };
  }
  return review;
}
