import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BudgetSummaryService } from './services/budget-summary.service';
import { DayItemsService } from './services/day-items.service';
import { DaysController } from './days.controller';
import { DaysService } from './services/days.service';
import { FxService } from './services/fx.service';
import { ItinerariesController, PublicItinerariesController } from './itineraries.controller';
import { ItinerariesService } from './services/itineraries.service';
import { ActivitiesController, BudgetsController, TransportCostsController } from './items.controller';
import { PublicItinerariesService } from './services/public-itineraries.service';
import { ExchangeRate, ExchangeRateSchema } from './schemas/exchange-rate.schema';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { TransportCost, TransportCostSchema } from './schemas/transport-cost.schema';
import { TransportCostsService } from './services/transport-costs.service';
import { ItineraryBonusesService } from './services/itinerary-bonuses.service';
import { FlightsModule } from '../flights/flights.module';
import { FlightBookingsModule } from '../flight-bookings/flight-bookings.module';
import { UploadsModule } from '../uploads/uploads.module';
import { HotelsModule } from '../hotels/hotels.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    FlightsModule,
    FlightBookingsModule,
    HotelsModule,
    UsersModule,
    UploadsModule,
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: TransportCost.name, schema: TransportCostSchema },
      { name: ExchangeRate.name, schema: ExchangeRateSchema },
    ]),
  ],
  controllers: [
    PublicItinerariesController, // first, see the controller comment
    ItinerariesController, DaysController,
    ActivitiesController, BudgetsController, TransportCostsController,
  ],
  providers: [
    ItinerariesService, DaysService, DayItemsService, TransportCostsService,
    BudgetSummaryService, PublicItinerariesService, FxService, ItineraryBonusesService,
  ],
  exports: [ItinerariesService],
})
export class ItinerariesModule {}