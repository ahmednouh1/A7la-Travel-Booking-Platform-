import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, isValidObjectId, Model, Types } from 'mongoose';
import { MailService } from '../mail/mail.service';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import {
  Notification,
  NotificationDocument,
} from './schemas/notification.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private notificationModel: Model<NotificationDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async create(userId: string, type: string, message: string) {
    const notification = await this.notificationModel.create({
      userId: new Types.ObjectId(userId),
      type,
      message,
    });
    void this.emailCopy(userId, type, message);
    return notification;
  }

  /**
   * Bonus (email notifications): the same message is also emailed, but only to an active
   * user whose email address is verified. A mail problem never affects the notification.
   */
  private async emailCopy(userId: string, type: string, message: string) {
    try {
      const users = this.connection.models['User'];
      if (!users) return;
      const user = await users
        .findById(userId)
        .select('email firstName status emailVerified')
        .lean<{ email: string; firstName: string; status: string; emailVerified?: boolean }>();
      if (!user || user.status !== 'ACTIVE' || user.emailVerified === false) return;

      const base = (this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
      this.mail.sendLater({
        to: user.email,
        subject: subjectFor(type),
        text: `Hi ${user.firstName},\n\n${message}`,
        action: { label: 'Open my notifications', url: `${base}/notifications` },
      });
    } catch {
      // the in-app notification is already saved; the email copy is optional
    }
  }

  async findMine(userId: string, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const filter = { userId: new Types.ObjectId(userId) };

    const [items, total, unreadCount] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.notificationModel.countDocuments(filter),
      this.notificationModel.countDocuments({ ...filter, isRead: false }),
    ]);

    return { items, total, unreadCount, page, limit };
  }

  async markRead(id: string, userId: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid notification id');
    }
    const notification = await this.notificationModel.findOneAndUpdate(
      { _id: id, userId: new Types.ObjectId(userId) },
      { isRead: true },
      { new: true },
    );
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    return notification;
  }
}
/** BOOKING_CONFIRMED -> "Booking confirmed" */
export function subjectFor(type: string) {
  const words = type.toLowerCase().replace(/_/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'New notification';
}
