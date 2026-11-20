import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';
import { Airline, AirlineSchema } from './schemas/airline.schema';
import { Flight, FlightSchema } from './schemas/flight.schema';
import { Airport, AirportSchema, City, CitySchema, Country, CountrySchema, Attraction, AttractionSchema } from './schemas/reference-data.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Airline.name, schema: AirlineSchema },
    { name: Flight.name, schema: FlightSchema },
    { name: Country.name, schema: CountrySchema },
    { name: City.name, schema: CitySchema },
    { name: Airport.name, schema: AirportSchema },
    { name: Attraction.name, schema: AttractionSchema },
  ])],
  controllers: [FlightsController],
  providers: [FlightsService],
  exports: [FlightsService, MongooseModule],
})
export class FlightsModule {}
