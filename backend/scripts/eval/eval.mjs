#!/usr/bin/env node
// SP1 Final Evaluation - seed / reset / pre-slot / Stripe payments
//
// Run from the backend folder (it reads backend/.env):
//   node scripts/eval/eval.mjs seed 2026-12-16      -> creates every Seed List row for evaluation date D
//   node scripts/eval/eval.mjs reset 2026-12-16     -> after the evaluation: removes what the TA changed/created and seeds again
//   node scripts/eval/eval.mjs preslot              -> right before the slot: U4 lock (15 min) + F5 hold (10 min)
//   node scripts/eval/eval.mjs pay                  -> only the Stripe step (if STRIPE_SECRET_KEY was added after seeding)
//   node scripts/eval/eval.mjs check                -> prints counts of the seeded records
//   node scripts/eval/eval.mjs idle <email>         -> S1: makes that user's open sessions 31 minutes idle (log in first)
//   node scripts/eval/eval.mjs kit 2026-12-16       -> NO database: copies seed images to backend/uploads + writes eval-kit/ (for teammates)
//
// Only records that belong to the evaluation seed are deleted (fixed ids, seed emails/users,
// and everything those users own). Other data in the database is not touched.
import 'dotenv/config';
import dns from 'node:dns';
if (process.env.EVAL_DNS === 'google') dns.setServers(['8.8.8.8', '1.1.1.1']); // only for networks that block Atlas lookups
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Stripe from 'stripe';
import { readFile, writeFile, mkdir, copyFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildData, parseD, oid, PASSWORD, U7_PASSWORD, LIVE, f7Info, imgName } from './eval-data.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const BACKEND = join(HERE, '..', '..');
const REPO = join(BACKEND, '..');
const KIT = join(REPO, 'eval-kit'); // accounts list + test files (do not commit)

const log = (...a) => console.log(...a);
const col = (name) => mongoose.connection.collection(name);

async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing in backend/.env');
  log('Connecting to the database...');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  log(`Connected to database "${mongoose.connection.name}"`);
}

// ---------------- reference data (official datasets, original ids) ----------------
function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const head = lines.shift().split(',').map((h) => h.trim());
  return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [head[i], v.trim()])));
}
async function seedReference() {
  const dir = join(BACKEND, 'reference-data');
  const read = async (f) => parseCsv(await readFile(join(dir, f), 'utf8'));
  const [countries, cities, airports, attractions] = await Promise.all(['Countries.csv', 'Cities.csv', 'Airports.csv', 'Attractions.csv'].map(read));
  const up = async (name, rows, map) => {
    const ops = rows.map(map).map((d) => ({ updateOne: { filter: { id: d.id }, update: { $set: d, $setOnInsert: { createdAt: new Date() } }, upsert: true } }));
    await col(name).bulkWrite(ops, { ordered: false });
    log(`  ${name}: ${ops.length}`);
  };
  log('Reference data (official datasets):');
  await up('countries', countries, (r) => ({ id: r.code, name: r.name, code: r.code.toUpperCase(), currency: r.currency, updatedAt: new Date() }));
  await up('cities', cities, (r) => ({ id: r.city_id, name: r.name, countryId: r.country_code, countryCode: r.country_code, updatedAt: new Date() }));
  await up('airports', airports, (r) => ({ id: r.iata_code, iataCode: r.iata_code.toUpperCase(), name: r.name, cityId: r.city_id, countryId: r.country_code, timeZone: r.time_zone, updatedAt: new Date() }));
  await up('attractions', attractions, (r) => ({ id: r.attraction_id, name: r.name, cityId: r.city_id, updatedAt: new Date() }));
  for (const code of ['CAI', 'LXR']) {
    if (!(await col('airports').findOne({ iataCode: code }))) throw new Error(`Airport ${code} is missing from reference-data/Airports.csv`);
  }
}

// ---------------- cleanup of everything that belongs to the seed ----------------
async function cleanup(data) {
  const ids = (arr) => arr.map((d) => d._id);
  const seedUsers = ids(data.users);
  const emails = [...data.users.map((u) => u.email), LIVE.newModeratorEmail, LIVE.liveRegistrationEmail];
  const liveUsers = await col('users').find({ email: { $in: emails } }, { projection: { _id: 1 } }).toArray();
  const userIds = [...seedUsers, ...liveUsers.map((u) => u._id)];
  const userIdsAny = [...userIds, ...userIds.map(String)]; // some collections store user ids as text

  const airlineDocs = await col('airlines').find({ $or: [{ _id: { $in: ids(data.airlines) } }, { code: { $in: [...data.airlines.map((a) => a.code), LIVE.newAirline.code] } }, { name: LIVE.newAirline.name }] }, { projection: { _id: 1, name: 1 } }).toArray();
  const airlineIds = airlineDocs.map((a) => a._id);
  const flightDocs = await col('flights').find({ $or: [{ _id: { $in: ids(data.flights) } }, { airlineId: { $in: airlineIds } }] }, { projection: { _id: 1 } }).toArray();
  const flightIds = flightDocs.map((f) => f._id);
  const hotelDocs = await col('hotels').find({ $or: [{ _id: { $in: ids(data.hotels) } }, { name: LIVE.newHotel.name }] }, { projection: { _id: 1 } }).toArray();
  const hotelIds = hotelDocs.map((h) => h._id);
  const roomDocs = await col('rooms').find({ $or: [{ _id: { $in: ids(data.rooms) } }, { hotelId: { $in: hotelIds } }] }, { projection: { _id: 1 } }).toArray();
  const roomIds = roomDocs.map((r) => r._id);
  const itinDocs = await col('itineraries').find({ $or: [{ _id: { $in: ids(data.itineraries) } }, { owner: { $in: userIdsAny } }] }, { projection: { _id: 1 } }).toArray();
  const itinIds = itinDocs.map((i) => i._id);
  const postDocs = await col('posts').find({ $or: [{ _id: { $in: ids(data.posts) } }, { authorId: { $in: userIds } }] }, { projection: { _id: 1 } }).toArray();
  const postIds = postDocs.map((p) => p._id);
  const commentDocs = await col('comments').find({ $or: [{ postId: { $in: postIds } }, { authorId: { $in: userIds } }] }, { projection: { _id: 1 } }).toArray();
  const reviewDocs = await col('reviews').find({ $or: [{ hotelId: { $in: hotelIds } }, { userId: { $in: userIds } }] }, { projection: { _id: 1 } }).toArray();
  const targetIds = [...postIds, ...commentDocs.map((c) => c._id), ...reviewDocs.map((r) => r._id), ...itinIds];

  const del = async (name, filter) => {
    const r = await col(name).deleteMany(filter);
    if (r.deletedCount) log(`  ${name}: removed ${r.deletedCount}`);
  };
  log('Removing old evaluation records (only seed-owned data):');
  await del('reports', { $or: [{ _id: { $in: ids(data.reports) } }, { reporterId: { $in: userIds } }, { targetId: { $in: targetIds } }] });
  await del('likes', { $or: [{ postId: { $in: postIds } }, { userId: { $in: userIds } }] });
  await del('comments', { _id: { $in: commentDocs.map((c) => c._id) } });
  await del('posts', { _id: { $in: postIds } });
  await del('reviews', { _id: { $in: reviewDocs.map((r) => r._id) } });
  await del('transportcosts', { itineraryId: { $in: itinIds } });
  await del('itineraries', { _id: { $in: itinIds } });
  await del('favourites', { userId: { $in: userIds } });
  await del('notifications', { userId: { $in: userIds } });
  await del('auditlogs', { $or: [{ _id: { $in: ids(data.auditLogs) } }, { actorId: { $in: userIds } }, { targetId: { $in: [...userIds, ...airlineIds, ...hotelIds].map(String) } }] });
  await del('policyacceptances', { userId: { $in: userIdsAny } });
  await del('refunds', { userId: { $in: userIds } });
  await del('payments', { userId: { $in: userIds } });
  await del('flightbookings', { $or: [{ _id: { $in: ids(data.flightBookings) } }, { _id: oid('HOLD-F5') }, { flightId: { $in: flightIds } }, { userId: { $in: userIds } }] });
  await del('hotelbookings', { $or: [{ _id: { $in: ids(data.hotelBookings) } }, { hotelId: { $in: hotelIds } }, { userId: { $in: userIdsAny } }] });
  await del('roomnights', { roomId: { $in: roomIds } });
  await del('rooms', { _id: { $in: roomIds } });
  await del('hotelpolicies', { hotelId: { $in: hotelIds } });
  await del('hotels', { _id: { $in: hotelIds } });
  await del('flights', { _id: { $in: flightIds } });
  await del('airlines', { _id: { $in: airlineIds } });
  await del('users', { _id: { $in: userIds } });
}

async function insertAll(data) {
  log('Inserting evaluation records:');
  const put = async (name, docs) => {
    if (!docs.length) return;
    await col(name).insertMany(docs, { ordered: true });
    log(`  ${name}: ${docs.length}`);
  };
  await put('users', data.users);
  await put('airlines', data.airlines);
  await put('flights', data.flights);
  await put('flightbookings', data.flightBookings);
  await put('hotels', data.hotels);
  await put('hotelpolicies', data.hotelPolicies);
  await put('rooms', data.rooms);
  await put('roomnights', data.roomNights);
  await put('hotelbookings', data.hotelBookings);
  await put('reviews', data.reviews);
  await put('itineraries', data.itineraries);
  await put('transportcosts', data.transportCosts);
  await put('posts', data.posts);
  await put('comments', data.comments);
  await put('likes', data.likes);
  await put('reports', data.reports);
  await put('auditlogs', data.auditLogs);
  await put('notifications', data.notifications);
  const { base, ...rest } = data.exchangeRate;
  await col('exchangerates').updateOne({ base }, { $set: { ...rest, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  log('  exchangerates: USD base cached for today (FX1)');
}

// ---------------- images used by the seed (hotel photos, logos, post/activity images) ----------------
async function copyImages() {
  const src = join(HERE, 'images');
  const dest = join(BACKEND, 'uploads');
  await mkdir(dest, { recursive: true });
  const codes = [['AL1-logo', 'png'], ['AL2-logo', 'png'], ['AL4-logo', 'png'],
    ...['H1', 'H2', 'H4'].flatMap((h) => [1, 2, 3].map((i) => [`${h}-${i}`, 'jpg'])),
    ...[1, 2, 3, 4, 5].map((i) => [`I2-A${i}`, 'jpg']), ['P1-1', 'jpg'], ['P2-1', 'jpg'], ['P2-2', 'jpg'], ['P4-1', 'jpg']];
  for (const [code, ext] of codes) {
    const name = imgName(code, ext);
    await copyFile(join(src, `${code}.${ext}`), join(dest, name));
  }
  log(`Images: ${codes.length} copied to backend/uploads`);
}

// ---------------- Stripe: real test payments for every Confirmed booking ----------------
async function pay() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    log('\n!! STRIPE_SECRET_KEY is empty in backend/.env -> Stripe step SKIPPED.');
    log('   Confirmed bookings exist but have no payment yet. Add the sk_test_ key, then run:');
    log('   node scripts/eval/eval.mjs pay');
    return false;
  }
  if (!key.startsWith('sk_test_')) throw new Error('STRIPE_SECRET_KEY must be a TEST key (sk_test_...)');
  const stripe = new Stripe(key);
  const now = new Date();
  log('\nStripe test payments (EGP, card 4242 / pm_card_visa):');

  const fbs = await col('flightbookings').find({ _id: { $in: ['FB1', 'FB2', 'FB3', 'FB4', 'FB5', 'FB6', 'FB7'].map(oid) } }).toArray();
  const hbs = await col('hotelbookings').find({ userId: { $exists: true }, _id: { $in: ['HB1', 'HB2', 'HB3', 'HB4', 'HB5', 'HB6', ...Array.from({ length: 11 }, (_, i) => `RVB${i + 1}`)].map(oid) } }).toArray();
  const items = [
    ...fbs.map((b) => ({ type: 'flight', b, code: b.bookingReference.replace('EVL-', ''), amount: b.agreedPrice, status: b.status })),
    ...hbs.map((b) => ({ type: 'hotel', b, code: ['HB1', 'HB2', 'HB3', 'HB4', 'HB5', 'HB6', ...Array.from({ length: 11 }, (_, i) => `RVB${i + 1}`)].find((c) => oid(c).equals(b._id)), amount: b.totalPrice, status: b.bookingStatus })),
  ];

  for (const it of items) {
    const already = await col('payments').findOne({ bookingId: it.b._id, status: { $in: ['SUCCEEDED', 'CANCELLED'] } });
    if (already) { log(`  ${it.code}: already paid (${already.stripePaymentIntentId})`); continue; }
    const userOid = new mongoose.Types.ObjectId(String(it.b.userId));
    const metadata = { bookingType: it.type, bookingId: it.b._id.toString(), userId: it.b.userId.toString(), seed: 'a7la-eval', seedCode: it.code };

    if (it.status === 'EXPIRED') {
      // FB7 / HB3: hold expired -> PaymentIntent created and then cancelled
      const pi = await stripe.paymentIntents.create({ amount: Math.round(it.amount * 100), currency: 'egp', automatic_payment_methods: { enabled: true, allow_redirects: 'never' }, metadata, description: `A7la eval ${it.code} (expired hold)` });
      await stripe.paymentIntents.cancel(pi.id);
      await col('payments').insertOne({ userId: userOid, bookingType: it.type, bookingId: it.b._id, stripePaymentIntentId: pi.id, amount: it.amount, currency: 'EGP', status: 'CANCELLED', createdAt: now, updatedAt: now });
      log(`  ${it.code}: PaymentIntent ${pi.id} cancelled (expired hold)`);
      continue;
    }

    const pi = await stripe.paymentIntents.create({
      amount: Math.round(it.amount * 100), currency: 'egp', payment_method: 'pm_card_visa', automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
      confirm: true, metadata, description: `A7la eval ${it.code}`,
    });
    if (pi.status !== 'succeeded') throw new Error(`${it.code}: PaymentIntent ${pi.id} is ${pi.status}`);
    const payment = { _id: oid(`PAY-${it.code}`), userId: userOid, bookingType: it.type, bookingId: it.b._id, stripePaymentIntentId: pi.id, amount: it.amount, currency: 'EGP', status: 'SUCCEEDED', createdAt: now, updatedAt: now };
    await col('payments').insertOne(payment);
    await col('policyacceptances').updateOne({ bookingType: it.type, bookingId: String(it.b._id), userId: String(it.b.userId) }, { $setOnInsert: { acceptedAt: now } }, { upsert: true });
    if (it.type === 'hotel') await col('hotelbookings').updateOne({ _id: it.b._id }, { $set: { paymentId: payment._id } });

    if (it.status === 'CANCELLED') {
      // FB2 / HB6: cancelled history with a full refund visible in the Stripe dashboard
      const refundAmount = it.type === 'flight' ? it.b.refundAmount || it.amount : it.amount;
      const rf = await stripe.refunds.create({ payment_intent: pi.id, amount: Math.round(refundAmount * 100), metadata });
      await col('refunds').insertOne({ userId: userOid, paymentId: payment._id, bookingType: it.type, bookingId: it.b._id, stripeRefundId: rf.id, amount: refundAmount, currency: 'EGP', status: rf.status === 'succeeded' ? 'REFUNDED' : 'PENDING', createdAt: now, updatedAt: now });
      log(`  ${it.code}: paid ${it.amount} EGP (${pi.id}) and refunded ${refundAmount} EGP (${rf.id})`);
    } else {
      log(`  ${it.code}: paid ${it.amount} EGP (${pi.id})`);
    }
  }
  return true;
}

// ---------------- pre-slot: things that expire ----------------
async function preslot() {
  const now = Date.now();
  log('Pre-slot data (run 1-5 minutes before the slot):');
  // U4: locked for 15 minutes after 5 failed logins
  const lockedUntil = new Date(now + 15 * 60_000);
  const r = await col('users').updateOne({ _id: oid('U4') }, { $set: { failedLoginAttempts: 5, lockedUntil } });
  if (!r.matchedCount) throw new Error('U4 not found - run seed first');
  log(`  U4 locked until ${lockedUntil.toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' })} (Cairo time)`);

  // HOLD-F5: a Pending Payment hold on F5 that expires in 10 minutes
  const old = await col('flightbookings').findOne({ _id: oid('HOLD-F5') });
  if (old && ['HELD', 'PENDING_PAYMENT'].includes(old.status)) {
    await col('flights').updateOne({ _id: oid('F5'), 'cabins.cabinId': 'F5-ECO' }, { $inc: { 'cabins.$.availableSeats': 1 } });
  }
  await col('flightbookings').deleteOne({ _id: oid('HOLD-F5') });
  const u1 = await col('users').findOne({ _id: oid('U1') });
  const dec = await col('flights').updateOne({ _id: oid('F5'), cabins: { $elemMatch: { cabinId: 'F5-ECO', availableSeats: { $gte: 1 } } } }, { $inc: { 'cabins.$.availableSeats': -1 } });
  if (!dec.modifiedCount) throw new Error('F5 has no free Economy seat for the hold');
  const holdExpiresAt = new Date(now + 10 * 60_000);
  await col('flightbookings').insertOne({
    _id: oid('HOLD-F5'), userId: oid('U1'), flightId: oid('F5'), cabinId: 'F5-ECO', cabin: 'ECONOMY',
    passengers: [{ firstName: u1.firstName, lastName: u1.lastName, passengerType: 'ADULT', dateOfBirth: new Date('1998-05-14T00:00:00Z'), passportNumber: 'A5948201', baggage: { checkedBags: 1, cabinBags: 1, extraBaggageKg: 0 } }],
    passengerCount: 1, unitPrice: 1000, agreedPrice: 1000, bookingReference: `EVL-HOLD-F5-${String(now).slice(-5)}`,
    status: 'PENDING_PAYMENT', holdExpiresAt, refundAmount: 0, createdAt: new Date(now), updatedAt: new Date(now),
  });
  log(`  HOLD-F5 (U1 on F5, Pending Payment) expires at ${holdExpiresAt.toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' })}`);
  log('  S1 (30-minute inactive session): log in as the S1 user in the browser, then run: node scripts/eval/eval.mjs idle <email>');
}

// ---------------- S1: inactive session (needs the ACC-06 sessions from PR #92) ----------------
async function idle(email) {
  const user = await col('users').findOne({ email: email.toLowerCase() });
  if (!user) throw new Error(`No user ${email}`);
  const r = await col('sessions').updateMany({ userId: user._id, revokedAt: null }, { $set: { lastSeenAt: new Date(Date.now() - 31 * 60_000) } });
  log(r.modifiedCount
    ? `${email}: ${r.modifiedCount} open session(s) are now 31 minutes idle. The next click in the browser shows "session expired".`
    : `${email}: no open session. Log in as this user in the browser first, then run this again.`);
}

// ---------------- accounts list for the evaluator ----------------
async function writeKit(D) {
  await mkdir(KIT, { recursive: true });
  const data = buildData(D, '', '');
  const row = (code, u, note) => `| ${code} | ${u.role} | ${u.email} | ${code === 'U7' ? U7_PASSWORD : PASSWORD} | ${note} |`;
  const notes = {
    A1: 'Seeded admin', U1: 'Main traveler (owns I1-I5, P1, P2, FB1, FB2, FB6, HB1, HB2, HB6)', U2: 'Second traveler (P3, I3c, I7, FB3, FB5, FB7, HB4, HB5)',
    U3: 'Suspended', U4: 'Locked (run preslot before the slot)', U5: 'Disposable (P15, I6, comment on P2, review in RV1)', U6: 'For suspension (FB4 + published post)',
    U7: 'For admin password reset', M1: 'Airline mod -> Nile Wings (AL1)', M2: 'Airline mod -> Pharaoh Air (AL2)', M3: 'Hotel mod -> Nile View Hotel (H1)',
    M4: 'Hotel mod -> Garden City Inn (H2)', M5: 'Airline mod -> Sahara Link (AL4)',
  };
  const codes = Object.keys(notes);
  const f7 = f7Info(D);
  const md = `# A7la Travel - Evaluation accounts (D = ${D.toISOString().slice(0, 10)})

All seeded accounts use the password **${PASSWORD}** except U7 (**${U7_PASSWORD}**).

| Seed ID | Role | Email | Password | Used for |
|---|---|---|---|---|
${codes.map((c) => row(c, data.users.find((u) => u._id.equals(oid(c))), notes[c])).join('\n')}
${[1, 2, 3, 4, 5].map((i) => row(`X${i}`, data.users.find((u) => u._id.equals(oid(`X${i}`))), 'Extra traveler (reviews / Luxor posts)')).join('\n')}

## Prepared for live steps (NOT seeded)
- NEW-MOD: email \`${LIVE.newModeratorEmail}\`, temporary password \`${LIVE.newModeratorTempPassword}\`
- ACC-S01 live registration: email \`${LIVE.liveRegistrationEmail}\`, password \`${LIVE.liveRegistrationPassword}\`
- AL3 (airline created live): name "${LIVE.newAirline.name}", code ${LIVE.newAirline.code}, logo \`${LIVE.newAirline.logo}\`
- H3 (hotel created live): name "${LIVE.newHotel.name}", city ${LIVE.newHotel.city}, address "${LIVE.newHotel.address}", photo \`${LIVE.newHotel.photo}\`

## Data to tell the TA
- F7 (time zones): ${f7.route}. Departs ${f7.departureLocal} = ${f7.departureUTC} UTC; arrives ${f7.arrivalLocal} = ${f7.arrivalUTC} UTC.
- EMPTY search: LHR -> HND on D+5 (${new Date(D.getTime() + 5 * 86400000).toISOString().slice(0, 10)}) has no flights.
- Luxor itinerary search (ITN-S02): F10 DXB -> CAI on D+5, F11 CAI -> DXB on D+8 (Pharaoh Air).
- Airlines: Nile Wings (E1), Pharaoh Air (E2), Sahara Link (E4). Hotels: Nile View Hotel (Cairo), Garden City Inn (Cairo), Luxor Palace (Luxor).
- Test card for live payments: 4242 4242 4242 4242, any future date, any CVC. Declined card: 4000 0000 0000 0002.
`;
  await writeFile(join(KIT, 'ACCOUNTS.md'), md);
  // test files for upload scenarios
  const files = join(KIT, 'test-files');
  await mkdir(files, { recursive: true });
  for (const f of ['valid.jpg', 'valid.png', 'doc.pdf', 'big.jpg', 'airline-logo.png', 'img1.jpg', 'img2.jpg', 'img3.jpg', 'img4.jpg', 'img5.jpg', 'img6.jpg']) {
    try { await access(join(files, f)); } catch { await copyFile(join(HERE, 'test-files', f), join(files, f)); }
  }
  log(`Accounts list + test files written to eval-kit/ (do not commit this folder)`);
}

async function check() {
  // Every seeded record should exist: prints MISSING for anything that was deleted or changed
  const D0 = parseD('2026-12-16');
  const data = buildData(D0, '', '');
  const groups = [['users', data.users], ['airlines', data.airlines], ['flights', data.flights], ['flightbookings', data.flightBookings],
    ['hotels', data.hotels], ['rooms', data.rooms], ['hotelbookings', data.hotelBookings], ['reviews', data.reviews],
    ['itineraries', data.itineraries], ['posts', data.posts], ['comments', data.comments], ['reports', data.reports], ['notifications', data.notifications]];
  let missing = 0;
  for (const [name, docs] of groups) {
    const found = await col(name).find({ _id: { $in: docs.map((d) => d._id) } }, { projection: { _id: 1 } }).toArray();
    const have = new Set(found.map((f) => String(f._id)));
    const lost = docs.filter((d) => !have.has(String(d._id)));
    missing += lost.length;
    log(`  ${name}: ${found.length}/${docs.length}${lost.length ? '  MISSING: ' + lost.map((d) => d.email || d.bookingReference || d.title || d.name || d.flightNumber || d.roomNumber || String(d._id)).slice(0, 8).join(', ') : ''}`);
  }
  // Same lookups the app does (text user id): if these are 0, the traveler sees empty lists
  for (const u of ['U1', 'U2']) {
    const id = String(oid(u));
    const [it, hb] = await Promise.all([col('itineraries').countDocuments({ owner: id }), col('hotelbookings').countDocuments({ userId: id })]);
    const wantIt = data.itineraries.filter((d) => d.owner === id).length;
    const wantHb = data.hotelBookings.filter((d) => d.userId === id).length;
    if (it < wantIt || hb < wantHb) missing += 1;
    log(`  ${u} as the app sees it: itineraries ${it}/${wantIt}, hotel bookings ${hb}/${wantHb}${it < wantIt || hb < wantHb ? '  <- NOT VISIBLE in the app' : ''}`);
  }
  const status = await col('users').find({ _id: { $in: ['U3', 'U4'].map(oid) } }, { projection: { email: 1, status: 1, lockedUntil: 1 } }).toArray();
  for (const u of status) log(`  ${u.email}: ${u.status}${u.lockedUntil ? ' locked until ' + u.lockedUntil.toISOString() : ''}`);
  const paid = await col('payments').countDocuments({ userId: { $in: data.users.map((u) => u._id) }, status: 'SUCCEEDED' });
  log(`  Stripe payments (SUCCEEDED): ${paid}`);
  log(missing ? `\n${missing} seeded records are missing -> run: node scripts/eval/eval.mjs seed <evaluation date, e.g. 2026-12-19>` : '\nAll seeded records are present.');
}

// ---------------- main ----------------
async function main() {
  const [cmd, dateArg] = process.argv.slice(2);
  if (!['seed', 'reset', 'preslot', 'pay', 'check', 'kit', 'idle'].includes(cmd)) {
    log('Usage: node scripts/eval/eval.mjs <seed|reset|preslot|pay|check|kit|idle> [YYYY-MM-DD | email]');
    process.exitCode = 1;
    return;
  }
  const D = ['seed', 'reset', 'kit'].includes(cmd) ? parseD(dateArg) : null;
  if (cmd === 'idle' && !dateArg) throw new Error('Give the email: node scripts/eval/eval.mjs idle eval.u2.second@a7la.test');
  if (cmd === 'kit') {
    await copyImages();
    await writeKit(D);
    log('Done: images + eval-kit ready on this laptop. The data is already in the shared database.');
    return;
  }
  await connect();
  if (cmd === 'seed' || cmd === 'reset') {
    log(`${cmd === 'reset' ? 'RESET' : 'SEED'} for evaluation date D = ${dateArg}\n`);
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    const u7Hash = await bcrypt.hash(U7_PASSWORD, 10);
    const data = buildData(D, passwordHash, u7Hash);
    await seedReference();
    await cleanup(data);
    await insertAll(data);
    await copyImages();
    await writeKit(D);
    await pay();
    log('\nDone. Right before the slot run: node scripts/eval/eval.mjs preslot');
  } else if (cmd === 'preslot') {
    await preslot();
  } else if (cmd === 'idle') {
    await idle(dateArg);
  } else if (cmd === 'pay') {
    await pay();
  } else {
    await check();
  }
}

main()
  .catch((e) => { console.error('\nFAILED:', e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
