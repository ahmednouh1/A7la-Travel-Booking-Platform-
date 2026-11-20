import 'reflect-metadata';
import mongoose from 'mongoose';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import 'dotenv/config';

type Row = Record<string, string>;
function parseCsv(text: string): Row[] {
  const records: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field.replace(/\r$/, '')); records.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, '')); records.push(row); }
  if (!records.length) return [];
  const headers = records.shift()!.map(h => h.trim().replace(/^\uFEFF/, '').toLowerCase().replace(/[\s_-]+/g, ''));
  return records.filter(r => r.some(v => v.trim())).map(values =>
    Object.fromEntries(headers.map((h, i) => [h, (values[i] ?? '').trim()])),
  );
}
function value(row: Row, ...keys: string[]): string {
  for (const key of keys) {
    const found = row[key.toLowerCase().replace(/[\s_-]+/g, '')];
    if (found !== undefined && found !== '') return found;
  }
  return '';
}
function required(row: Row, label: string, ...keys: string[]): string {
  const result = value(row, ...keys);
  if (!result) throw new Error(`Missing ${label} in CSV row: ${JSON.stringify(row)}`);
  return result;
}
async function load(file: string): Promise<Row[]> {
  return parseCsv(await readFile(join(process.env.REFERENCE_DATA_DIR ?? join(process.cwd(), 'reference-data'), file), 'utf8'));
}
async function upsert(collection: string, rows: Row[], mapper: (row: Row) => Record<string, unknown>, key: string) {
  const model = mongoose.connection.collection(collection);
  const operations = rows.map(row => {
    const doc = mapper(row);
    return { updateOne: { filter: { [key]: doc[key] }, update: { $set: doc }, upsert: true } };
  });
  if (operations.length) await model.bulkWrite(operations, { ordered: false });
  console.log(`${collection}: ${operations.length} records seeded`);
}
async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(process.env.MONGODB_URI);
  const [countries, cities, airports, attractions] = await Promise.all([
    load('Countries.csv'), load('Cities.csv'), load('Airports.csv'), load('Attractions.csv'),
  ]);
  await upsert('countries', countries, r => ({
    id: required(r, 'country id', 'id', 'countryid', 'country_id', 'code'),
    name: required(r, 'country name', 'name', 'country', 'countryname'),
    code: required(r, 'country code', 'code', 'iso2', 'iso2code', 'countrycode').toUpperCase(),
    ...(value(r, 'currency', 'currencycode') ? { currency: value(r, 'currency', 'currencycode').toUpperCase() } : {}),
  }), 'id');
  await upsert('cities', cities, r => ({
    id: required(r, 'city id', 'id', 'cityid', 'city_id'),
    name: required(r, 'city name', 'name', 'city', 'cityname'),
    countryId: required(r, 'country id', 'countryid', 'country_id',  'countrycode'),
    ...(value(r, 'countrycode', 'country_code') ? { countryCode: value(r, 'countrycode', 'country_code') } : {}),
  }), 'id');
  await upsert('airports', airports, r => ({
    id: required(r, 'airport id', 'id', 'airportid', 'airport_id', 'iatacode', 'iata'), // official CSV has no id column: use the IATA code
    iataCode: required(r, 'IATA code', 'iata', 'iata_code', 'iatacode', 'code').toUpperCase(),
    name: required(r, 'airport name', 'name', 'airport', 'airportname'),
    cityId: required(r, 'city id', 'cityid', 'city_id', 'city'),
    countryId: required(r, 'country id', 'countryid', 'country_id', 'countrycode'),
    timeZone: required(r, 'IANA time zone', 'timezone', 'time_zone', 'iana_timezone', 'iana_timezone_name'),
    ...(value(r, 'latitude', 'lat') ? { latitude: Number(value(r, 'latitude', 'lat')) } : {}),
    ...(value(r, 'longitude', 'lon', 'lng') ? { longitude: Number(value(r, 'longitude', 'lon', 'lng')) } : {}),
  }), 'id');
  await upsert('attractions', attractions, r => ({
    id: required(r, 'attraction id', 'id', 'attractionid', 'attraction_id'),
    name: required(r, 'attraction name', 'name', 'attraction', 'attractionname'),
    cityId: required(r, 'city id', 'cityid', 'city_id', 'city'),
    ...(value(r, 'countryid', 'country_id', 'country') ? { countryId: value(r, 'countryid', 'country_id', 'country') } : {}),
    ...(value(r, 'description') ? { description: value(r, 'description') } : {}),
    ...(value(r, 'latitude', 'lat') ? { latitude: Number(value(r, 'latitude', 'lat')) } : {}),
    ...(value(r, 'longitude', 'lon', 'lng') ? { longitude: Number(value(r, 'longitude', 'lon', 'lng')) } : {}),
  }), 'id');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
