import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FavouritesController } from './favourites.controller';
import { FavouritesService } from './favourites.service';
import { Favourite, FavouriteSchema } from './schemas/favourite.schema';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';
import { Itinerary, ItinerarySchema } from '../itineraries/schemas/itinerary.schema';
import { Post, PostSchema } from '../blog/schemas/post.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Favourite.name, schema: FavouriteSchema },
      // read-only: to check the saved item exists and to show its title
      { name: Flight.name, schema: FlightSchema },
      { name: Hotel.name, schema: HotelSchema },
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: Post.name, schema: PostSchema },
    ]),
  ],
  controllers: [FavouritesController],
  providers: [FavouritesService],
})
export class FavouritesModule {}
