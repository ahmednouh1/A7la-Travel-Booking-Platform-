import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true })
export class Country {
  @Prop({ required: true, unique: true, index: true }) id: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true, unique: true, uppercase: true, index: true }) code: string;
  @Prop() currency?: string;
}
export type CountryDocument = HydratedDocument<Country>;
export const CountrySchema = SchemaFactory.createForClass(Country);

@Schema({ timestamps: true })
export class City {
  @Prop({ required: true, unique: true, index: true }) id: string;
  @Prop({ required: true, index: true }) name: string;
  @Prop({ required: true, index: true }) countryId: string;
  @Prop() countryCode?: string;
}
export type CityDocument = HydratedDocument<City>;
export const CitySchema = SchemaFactory.createForClass(City);

@Schema({ timestamps: true })
export class Airport {
  @Prop({ required: true, unique: true, index: true }) id: string;
  @Prop({ required: true, unique: true, uppercase: true, index: true }) iataCode: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true, index: true }) cityId: string;
  @Prop({ required: true, index: true }) countryId: string;
  @Prop({ required: true }) timeZone: string;
  @Prop() latitude?: number;
  @Prop() longitude?: number;
}
export type AirportDocument = HydratedDocument<Airport>;
export const AirportSchema = SchemaFactory.createForClass(Airport);

@Schema({ timestamps: true })
export class Attraction {
  @Prop({ required: true, unique: true, index: true }) id: string;
  @Prop({ required: true, index: true }) name: string;
  @Prop({ required: true, index: true }) cityId: string;
  @Prop() countryId?: string;
  @Prop() description?: string;
  @Prop() latitude?: number;
  @Prop() longitude?: number;
}
export type AttractionDocument = HydratedDocument<Attraction>;
export const AttractionSchema = SchemaFactory.createForClass(Attraction);
