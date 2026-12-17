import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { HotelsModule } from './hotels/hotels.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ReportsModule } from './reports/reports.module';
import { UploadsModule } from './uploads/uploads.module';
import { BlogModule } from './blog/blog.module';
import { FlightBookingsModule } from './flight-bookings/flight-bookings.module';
import { ItinerariesModule } from './itineraries/itineraries.module';
import { ReviewsModule } from './reviews/reviews.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PaymentsModule } from './payments/payments.module';
import { AdminModule } from './admin/admin.module';

import { FavouritesModule } from './favourites/favourites.module';
import { MailModule } from './mail/mail.module';
@Module({
  imports: [
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('MONGODB_URI'),
      }),
    }),
    MailModule, // bonus: email (ACC-02, ACC-07, notifications)
    AuditLogsModule,
    UsersModule,
    AuthModule,
    HotelsModule,
    ReportsModule,
    UploadsModule,
    BlogModule,
    FlightBookingsModule,
    ItinerariesModule,
    ReviewsModule,
    NotificationsModule,
    PaymentsModule,
    AdminModule,
    FavouritesModule, // bonus
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}