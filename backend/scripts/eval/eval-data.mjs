// Builds every record of the SP1 Final Evaluation Seed List for an evaluation date D.
// Pure data: no database calls here. Every id is fixed (derived from the Seed ID),
// so seeding twice or resetting always gives the same records.
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Types;

/** Fixed ObjectId for a seed code, e.g. oid('U1') is always the same id. */
export const oid = (code) =>
  new ObjectId(createHash('md5').update(`a7la-eval:${code}`).digest('hex').slice(0, 24));

/** Fixed UUID file name for an image, e.g. img('H1-1') -> 'xxxxxxxx-....jpg' */
export const imgName = (code, ext = 'jpg') => {
  const h = createHash('md5').update(`a7la-eval-img:${code}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}.${ext}`;
};
export const imgUrl = (code, ext = 'jpg') => `/api/uploads/${imgName(code, ext)}`;

export const PASSWORD = 'A7la@Eval2026'; // same for every seeded account (8+ chars, upper, lower, number)
export const U7_PASSWORD = 'Reset@Me2026'; // ADM-S02: the admin resets this one live
export const LIVE = {
  newModeratorEmail: 'eval.newmod@a7la.test',
  newModeratorTempPassword: 'TempMod2026',
  liveRegistrationEmail: 'eval.newuser@a7la.test',
  liveRegistrationPassword: 'NewUser2026',
  newAirline: { name: 'Cleopatra Airways', code: 'E3', logo: 'eval-test-files/airline-logo.png' },
  newHotel: { name: 'Pyramids Gate Hotel', city: 'Cairo', address: '12 Al Haram St, Giza', photo: 'eval-test-files/valid.jpg' },
};

// ---------------- dates ----------------
/** 'YYYY-MM-DD' -> Date at 00:00 UTC */
export function parseD(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? '')) {
    throw new Error('Give the evaluation date as YYYY-MM-DD, e.g. node scripts/eval/eval.mjs seed 2026-12-16');
  }
  return new Date(`${text}T00:00:00.000Z`);
}
const DAY = 86_400_000;
/** UTC midnight of D+n (hotel nights / check-in / check-out dates) */
const day = (D, n) => new Date(D.getTime() + n * DAY);
/** A local wall-clock time on D+n at an airport, as a UTC Date. Egypt is UTC+2 in December. */
const OFFSETS = { 'Africa/Cairo': 2, 'Asia/Dubai': 4, 'Europe/London': 0, 'America/New_York': -5, 'Europe/Paris': 1, 'Asia/Tokyo': 9, 'Asia/Riyadh': 3, 'Europe/Berlin': 1 };
const TZ = { CAI: 'Africa/Cairo', LXR: 'Africa/Cairo', DXB: 'Asia/Dubai', LHR: 'Europe/London', JFK: 'America/New_York', CDG: 'Europe/Paris', HND: 'Asia/Tokyo', RUH: 'Asia/Riyadh', FRA: 'Europe/Berlin' };
const local = (D, n, hhmm, airport) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day(D, n).getTime() + (h * 60 + m - OFFSETS[TZ[airport]] * 60) * 60_000);
};

// ---------------- builder ----------------
export function buildData(D, passwordHash, u7Hash) {
  const now = new Date();
  const ago = (minutes) => new Date(now.getTime() - minutes * 60_000);

  // ---------- accounts ----------
  const user = (code, email, firstName, lastName, extra = {}) => ({
    _id: oid(code), email, passwordHash, firstName, lastName, role: 'USER', status: 'ACTIVE',
    failedLoginAttempts: 0, lockedUntil: null, assignedProviderId: null,
    preferredCurrency: 'EGP', createdAt: ago(60 * 24 * 90), updatedAt: ago(60), ...extra,
  });
  const users = [
    user('A1', 'eval.admin@a7la.test', 'Amira', 'Admin', { role: 'ADMIN' }),
    user('U1', 'eval.u1.main@a7la.test', 'Omar', 'Hassan'),
    user('U2', 'eval.u2.second@a7la.test', 'Mariam', 'Adel'),
    user('U3', 'eval.u3.suspended@a7la.test', 'Karim', 'Suspended', { status: 'SUSPENDED' }),
    user('U4', 'eval.u4.locked@a7la.test', 'Laila', 'Locked'), // lock is applied by the pre-slot step
    user('U5', 'eval.u5.disposable@a7la.test', 'Youssef', 'Disposable'),
    user('U6', 'eval.u6.suspend@a7la.test', 'Nour', 'ToSuspend'),
    user('U7', 'eval.u7.reset@a7la.test', 'Hana', 'Reset', { passwordHash: u7Hash }),
    user('M1', 'eval.m1.airline@a7la.test', 'Tarek', 'AirlineMod', { role: 'AIRLINE_MOD', assignedProviderId: oid('AL1') }),
    user('M2', 'eval.m2.airline@a7la.test', 'Salma', 'AirlineMod', { role: 'AIRLINE_MOD', assignedProviderId: oid('AL2') }),
    user('M3', 'eval.m3.hotel@a7la.test', 'Ahmed', 'HotelMod', { role: 'HOTEL_MOD', assignedProviderId: oid('H1') }),
    user('M4', 'eval.m4.hotel@a7la.test', 'Dina', 'HotelMod', { role: 'HOTEL_MOD', assignedProviderId: oid('H2') }),
    user('M5', 'eval.m5.airline@a7la.test', 'Fady', 'AirlineMod', { role: 'AIRLINE_MOD', assignedProviderId: oid('AL4') }),
    // extra travelers: 11 reviews and 11 Luxor posts must come from different users
    ...[1, 2, 3, 4, 5].map((i) => user(`X${i}`, `eval.reviewer${i}@a7la.test`, ['Rana', 'Hossam', 'Mona', 'Sherif', 'Yara'][i - 1], 'Traveler')),
  ];
  for (const u of users) if (u.role !== 'USER') delete u.preferredCurrency;

  // ---------- airlines ----------
  const tiers = [
    { daysBefore: 7, refundPercent: 100 },
    { daysBefore: 3, refundPercent: 50 },
    { daysBefore: 1, refundPercent: 20 },
  ];
  const airline = (code, name, iata, extra = {}) => ({
    _id: oid(code), name, code: iata, country: 'EG', description: `${name} (evaluation seed ${code})`,
    logoUrl: imgUrl(`${code}-logo`, 'png'),
    baggagePolicy: { freeCheckedBags: 1, checkedBaggageKg: 23, cabinBaggageKg: 7, extraBaggagePrice: 200, maxExtraBagsPerPassenger: 2 },
    // the app reads refundable/deadlineHours/fee; "tiers" holds the official rule (7d 100%, 3d 50%, 1d 20%)
    cancellationPolicy: { refundable: true, deadlineHours: 72, fee: 500, tiers },
    isActive: true, createdAt: ago(60 * 24 * 60), updatedAt: ago(60), ...extra,
  });
  const airlines = [
    airline('AL1', 'Nile Wings', 'E1'),
    airline('AL2', 'Pharaoh Air', 'E2'),
    airline('AL4', 'Sahara Link', 'E4'),
  ];

  // ---------- flights ----------
  const cabins = (code, econTotal, econFree, busTotal = 12, busFree = 12) => [
    { _id: oid(`${code}-ECO`), cabinId: `${code}-ECO`, cabin: 'ECONOMY', price: 1000, totalSeats: econTotal, availableSeats: econFree },
    { _id: oid(`${code}-BUS`), cabinId: `${code}-BUS`, cabin: 'BUSINESS', price: 2000, totalSeats: busTotal, availableSeats: busFree },
  ];
  const flight = (code, al, num, from, to, depDay, depTime, arrDay, arrTime, cab, extra = {}) => ({
    _id: oid(code), airlineId: oid(al), flightNumber: num, departureAirportCode: from, arrivalAirportCode: to,
    departureAt: local(D, depDay, depTime, from), arrivalAt: local(D, arrDay, arrTime, to),
    cabins: cab, status: 'SCHEDULED', aircraft: 'Airbus A320', createdAt: ago(60 * 24 * 30), updatedAt: ago(60), ...extra,
  });
  const flights = [
    flight('F1', 'AL1', 'E1101', 'CAI', 'LXR', 5, '09:00', 5, '10:05', cabins('F1', 60, 60)),
    flight('F2', 'AL1', 'E1102', 'LXR', 'CAI', 9, '18:00', 9, '19:05', cabins('F2', 60, 60)),
    flight('F3', 'AL1', 'E1201', 'CAI', 'DXB', 6, '13:00', 6, '17:30', cabins('F3', 30, 1)), // exactly 1 Economy seat
    flight('F4', 'AL1', 'E1301', 'CAI', 'DXB', 5, '10:00', 5, '14:30', cabins('F4', 60, 58)), // FB1 + FB3
    flight('F5', 'AL1', 'E1401', 'CAI', 'RUH', 10, '08:00', 10, '10:30', cabins('F5', 60, 59)), // FB5 (hold added pre-slot)
    flight('F6', 'AL1', 'E1501', 'CAI', 'LHR', -3, '07:00', -3, '11:15', cabins('F6', 60, 59), { departed: true }), // in the past
    flight('F7', 'AL1', 'E1601', 'CAI', 'JFK', 12, '10:00', 12, '15:30', cabins('F7', 60, 60)), // Cairo UTC+2 -> New York UTC-5
    flight('F8', 'AL2', 'E2101', 'CAI', 'CDG', 7, '11:00', 7, '15:10', cabins('F8', 60, 60)),
    flight('F9', 'AL4', 'E4101', 'CAI', 'FRA', 8, '06:00', 8, '10:20', cabins('F9', 60, 59)), // FB4
    flight('F10', 'AL2', 'E2201', 'DXB', 'CAI', 5, '08:00', 5, '10:30', cabins('F10', 60, 60)),
    flight('F11', 'AL2', 'E2202', 'CAI', 'DXB', 8, '16:00', 8, '20:30', cabins('F11', 60, 60)),
  ];

  // ---------- flight bookings ----------
  const fId = (code) => flights.find((f) => f._id.equals(oid(code)));
  const passenger = (u) => ({
    firstName: u.firstName, lastName: u.lastName, passengerType: 'ADULT',
    dateOfBirth: new Date('1998-05-14T00:00:00Z'), passportNumber: `A${u.lastName.length}${u.firstName.length}482${u._id.toString().slice(-3).toUpperCase()}`,
    baggage: { checkedBags: 1, cabinBags: 1, extraBaggageKg: 0 },
  });
  const uId = (code) => users.find((u) => u._id.equals(oid(code)));
  const fb = (code, uc, fc, status, extra = {}) => ({
    _id: oid(code), userId: oid(uc), flightId: oid(fc), cabinId: `${fc}-ECO`, cabin: 'ECONOMY',
    passengers: [passenger(uId(uc))], passengerCount: 1, unitPrice: 1000, agreedPrice: 1000,
    bookingReference: `EVL-${code}`, status, refundAmount: 0, createdAt: ago(60 * 24 * 7), updatedAt: ago(60 * 24 * 7),
    ...(status === 'CONFIRMED' ? { confirmedAt: ago(60 * 24 * 7) } : {}), ...extra,
  });
  const flightBookings = [
    fb('FB1', 'U1', 'F4', 'CONFIRMED'),
    fb('FB2', 'U1', 'F1', 'CANCELLED', { cancelledAt: ago(60 * 24 * 5), refundAmount: 1000,
      cancellationPolicySnapshot: { ...airlines[0].cancellationPolicy, evaluatedAt: ago(60 * 24 * 5), eligibleForRefund: true } }),
    fb('FB3', 'U2', 'F4', 'CONFIRMED'),
    fb('FB4', 'U6', 'F9', 'CONFIRMED'),
    fb('FB5', 'U2', 'F5', 'CONFIRMED'),
    fb('FB6', 'U1', 'F6', 'CONFIRMED', { createdAt: ago(60 * 24 * 20), confirmedAt: ago(60 * 24 * 20) }), // flight departed -> Past
    fb('FB7', 'U2', 'F3', 'EXPIRED', { holdExpiresAt: ago(50), createdAt: ago(60), updatedAt: ago(50) }), // seat released
  ];
  void fId;

  // ---------- hotels ----------
  const hotel = (code, name, city, cityId, mod, extra = {}) => ({
    _id: oid(code), name, description: `${name} - evaluation seed hotel ${code}.`, city, cityId,
    address: extra.address ?? `${code} Corniche St, ${city}`, amenities: ['wifi', 'pool', 'breakfast', 'gym', 'parking'],
    ownerId: oid('A1'), status: 'ACTIVE', starRating: 4,
    images: [1, 2, 3].map((i) => ({ url: imgUrl(`${code}-${i}`) })), moderatorId: mod ? oid(mod) : undefined,
    createdAt: ago(60 * 24 * 60), updatedAt: ago(60), ...extra,
  });
  const hotels = [
    hotel('H1', 'Nile View Hotel', 'Cairo', 'cairo', 'M3', { starRating: 5 }),
    hotel('H2', 'Garden City Inn', 'Cairo', 'cairo', 'M4', { starRating: 3 }),
    hotel('H4', 'Luxor Palace', 'Luxor', 'luxor', null, { starRating: 4 }),
  ];
  for (const h of hotels) if (!h.moderatorId) delete h.moderatorId;
  const hotelPolicies = hotels.map((h) => ({
    _id: oid(`${h._id}-policy`), hotelId: h._id, checkInTime: '14:00', checkOutTime: '12:00',
    cancellationPolicy: '7+ days before check-in: 100% refund. 3-6 days: 50%. 1-2 days: 20%. Less than 1 day: no refund.',
    refundPolicy: 'Refunds go back to the original card through Stripe.',
    cancellationTiers: tiers, houseRules: ['No smoking', 'No parties'], createdAt: ago(60 * 24 * 60), updatedAt: ago(60),
  }));

  const room = (code, hc, number, price, extra = {}) => ({
    _id: oid(code), hotelId: oid(hc), roomNumber: number, roomType: price >= 1500 ? 'Deluxe Double' : 'Standard Double',
    capacity: 2, pricePerNight: price, amenities: ['wifi', 'tv', 'air conditioning'], status: 'ACTIVE',
    createdAt: ago(60 * 24 * 60), updatedAt: ago(60), ...extra,
  });
  const rooms = [
    room('R1', 'H1', '101', 1000), room('R2', 'H1', '102', 1500), room('R3', 'H1', '103', 1200),
    room('R4', 'H1', '104', 1100), room('R5', 'H1', '105', 1000), room('R6', 'H1', '106', 2000),
    room('R7', 'H1', '107', 2000), room('R8', 'H1', '108', 900),
    room('H2-R1', 'H2', '201', 800), room('H2-R2', 'H2', '202', 800),
    room('H4-R1', 'H4', '301', 1100), room('H4-R2', 'H4', '302', 1300),
  ];

  // ---------- hotel bookings ----------
  // NOTE: hotelbookings.userId, itineraries.owner/originalAuthor are saved as TEXT ids by the app
  // (the schemas use `Types.ObjectId`, which Mongoose 9 treats as Mixed). The seed must match, or the
  // traveler's 'My bookings' / 'My itineraries' lists come back empty.
  const priceOf = (rc) => rooms.find((r) => r._id.equals(oid(rc))).pricePerNight;
  const roomNo = (rc) => rooms.find((r) => r._id.equals(oid(rc))).roomNumber;
  const hb = (code, uc, rc, from, to, status, extra = {}) => {
    const nights = to - from;
    const p = priceOf(rc);
    return {
      _id: oid(code), userId: String(oid(uc)), hotelId: rooms.find((r) => r._id.equals(oid(rc))).hotelId,
      rooms: [{ roomId: oid(rc), roomNumber: roomNo(rc), nightlyPrices: Array(nights).fill(p), totalPrice: p * nights }],
      checkIn: day(D, from), checkOut: day(D, to), guests: 2, totalPrice: p * nights,
      bookingStatus: status, paymentStatus: status === 'CONFIRMED' ? 'PAID' : 'PENDING',
      createdAt: ago(60 * 24 * 10), updatedAt: ago(60 * 24 * 10), ...extra,
    };
  };
  const reviewers = [
    // [user, room, check-in day, rating, text] - completed stays on H1, all before D
    ['U2', 'R2', -80, 5, 'Amazing Nile view from the room, very friendly staff.'],
    ['U3', 'R3', -75, 4, 'Clean rooms and a great breakfast.'],
    ['U4', 'R8', -70, 4, 'Good value for money, close to downtown.'],
    ['U5', 'R1', -65, 3, 'Nice hotel but the wifi was slow.'],
    ['U6', 'R2', -60, 5, 'Best stay we had in Cairo.'],
    ['U7', 'R3', -55, 4, 'Comfortable beds and quiet at night.'],
    ['X1', 'R8', -50, 2, 'Room was smaller than the photos.'],
    ['X2', 'R1', -45, 5, 'Perfect location and excellent service.'],
    ['X3', 'R2', -40, 4, 'Lovely pool area.'],
    ['X4', 'R3', -35, 3, 'Average experience, check-in took long.'],
    ['X5', 'R4', -30, 5, 'Would definitely come back!'],
  ];
  const hotelBookings = [
    hb('HB1', 'U1', 'R7', -5, -3, 'CONFIRMED', { createdAt: ago(60 * 24 * 20) }), // completed, no review yet
    hb('HB2', 'U1', 'R1', 20, 22, 'CONFIRMED'),
    hb('HB3', 'U2', 'R2', 12, 13, 'EXPIRED', { paymentStatus: 'FAILED', holdExpiresAt: ago(50), createdAt: ago(60), updatedAt: ago(50) }),
    hb('HB4', 'U2', 'R8', 5, 6, 'CONFIRMED'),
    hb('HB5', 'U2', 'R4', 6, 7, 'CONFIRMED'),
    hb('HB6', 'U1', 'R3', 15, 16, 'CANCELLED', { paymentStatus: 'REFUNDED', cancelledAt: ago(60 * 24 * 4), cancellationReason: 'Change of plans' }),
    ...reviewers.map(([uc, rc, from], i) => hb(`RVB${i + 1}`, uc, rc, from, from + 2, 'CONFIRMED', { createdAt: day(D, from - 10) })),
  ];
  const reviews = reviewers.map(([uc, , from, rating, comment], i) => ({
    _id: oid(`RV${i + 1}`), userId: oid(uc), hotelId: oid('H1'), bookingId: oid(`RVB${i + 1}`),
    rating, comment, hidden: false, createdAt: day(D, from + 3), updatedAt: day(D, from + 3),
  }));

  // ---------- room nights ----------
  const nightsByRoom = new Map(); // roomCode -> Map(dayOffset -> status)
  const setRange = (rc, from, to, status) => {
    if (!nightsByRoom.has(rc)) nightsByRoom.set(rc, new Map());
    for (let n = from; n < to; n++) nightsByRoom.get(rc).set(n, status);
  };
  for (const rc of ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8']) setRange(rc, 1, 31, 'AVAILABLE'); // D+1 .. D+30
  setRange('R5', 5, 9, 'BLOCKED'); // D+5..D+8 blocked
  for (const rc of ['H2-R1', 'H2-R2']) setRange(rc, 5, 8, 'AVAILABLE'); // check-in D+5, check-out D+8
  for (const rc of ['H4-R1', 'H4-R2']) setRange(rc, 7, 9, 'AVAILABLE'); // check-in D+7, check-out D+9
  setRange('R1', 20, 22, 'BOOKED'); // HB2
  setRange('R8', 5, 6, 'BOOKED'); // HB4
  setRange('R4', 6, 7, 'BOOKED'); // HB5
  const roomNights = [];
  for (const [rc, m] of nightsByRoom) {
    for (const [n, status] of m) {
      roomNights.push({ _id: oid(`${rc}-N${n}`), roomId: oid(rc), date: day(D, n), status, pricePerNight: priceOf(rc), createdAt: ago(60 * 24), updatedAt: ago(60) });
    }
  }

  // ---------- itineraries ----------
  const act = (code, title, location, withImage = false) => ({
    _id: oid(code), title, description: `${title} (seed)`, location, startTime: '10:00', endTime: '13:00',
    images: withImage ? [{ _id: oid(`${code}-img`), url: imgUrl(code) }] : [],
  });
  const bud = (code, category, amount, currency = 'EGP', description) => ({ _id: oid(code), category, amount, currency, description });
  const mkDays = (code, start, cities, fill) => cities.map((city, i) => ({
    _id: oid(`${code}-D${i + 1}`), dayNumber: i + 1, date: day(start, i), city, notes: '', activities: [], budgets: [], ...(fill ? fill(i) : {}),
  }));
  const itin = (code, owner, title, startN, isPublic, days, extra = {}) => ({
    _id: oid(code), owner: String(oid(owner)), title, country: 'Egypt', startDate: day(D, startN), isPublic, days,
    clonedFrom: null, originalAuthor: null, bookings: [], createdAt: ago(60 * 24 * 14), updatedAt: ago(60 * 24), __v: 0, ...extra,
  });
  const i1Acts = ['Egyptian Museum visit', 'Khan el-Khalili walk', 'Karnak Temple', 'Valley of the Kings'];
  const itineraries = [
    itin('I1', 'U1', 'Cairo and Luxor in 4 days', 5, false, mkDays('I1', day(D, 5), ['Cairo', 'Cairo', 'Luxor', 'Luxor'], (i) => ({
      cityId: ['cairo', 'cairo', 'luxor', 'luxor'][i], notes: `Day ${i + 1} notes: start early, bring water.`,
      activities: [act(`I1-A${i + 1}`, i1Acts[i], ['Cairo', 'Cairo', 'Luxor', 'Luxor'][i])],
    }))),
    itin('I2', 'U1', 'Nile Cruise Adventure', 10, true, mkDays('I2', day(D, 10), ['Cairo', 'Luxor', 'Luxor', 'Luxor', 'Cairo'], (i) => ({
      notes: 'Enjoy the Nile!', activities: [act(`I2-A${i + 1}`, ['Pyramids of Giza', 'Felucca ride on the Nile', 'Luxor Temple at night', 'Hot air balloon', 'Coptic Cairo'][i], i % 4 === 0 ? 'Cairo' : 'Luxor', true)],
      budgets: [bud(`I2-B${i + 1}F`, 'food', 400), bud(`I2-B${i + 1}A`, 'accommodation', 1500), bud(`I2-B${i + 1}T`, 'local_transport', 200)],
    }))),
    itin('I3', 'U1', '60 days across Egypt', 30, true, mkDays('I3', day(D, 30), Array.from({ length: 60 }, (_, i) => (i < 30 ? 'Cairo' : 'Luxor')), (i) => ({
      activities: [act(`I3-A${i + 1}`, `Day ${i + 1} exploring`, i < 30 ? 'Cairo' : 'Luxor')],
    }))),
    itin('I4', 'U1', 'Budget trip', 15, false, mkDays('I4', day(D, 15), ['Cairo', 'Luxor'], (i) => (i === 0 ? {
      activities: [act('I4-A1', 'Sound and Light show', 'Cairo')],
      budgets: [bud('I4-BF', 'food', 500), bud('I4-BA', 'accommodation', 2000), bud('I4-BT', 'local_transport', 300), bud('I4-BX', 'activities', 700, 'EGP', 'Sound and Light show ticket')],
    } : {}))),
    itin('I5', 'U1', 'Mixed currency trip', 18, false, mkDays('I5', day(D, 18), ['Cairo'], () => ({
      activities: [act('I5-A1', 'Private guided tour', 'Cairo')],
      budgets: [bud('I5-BF', 'food', 1000, 'EGP'), bud('I5-BX', 'activities', 50, 'USD', 'Private guided tour')],
    }))),
    itin('I6', 'U5', 'Weekend in Cairo', 20, true, mkDays('I6', day(D, 20), ['Cairo', 'Cairo'], (i) => ({ activities: [act(`I6-A${i + 1}`, 'City walk', 'Cairo')] }))),
    itin('I7', 'U2', 'Luxor highlights', 22, true, mkDays('I7', day(D, 22), ['Luxor', 'Luxor', 'Luxor'], (i) => ({ activities: [act(`I7-A${i + 1}`, 'Temple visit', 'Luxor')] }))),
  ];
  // I3c: U2's clone of I3 (same 60 days, new ids, private, linked to the original)
  itineraries.push(itin('I3c', 'U2', '60 days across Egypt (copy)', 30, false,
    mkDays('I3c', day(D, 30), Array.from({ length: 60 }, (_, i) => (i < 30 ? 'Cairo' : 'Luxor')), (i) => ({
      activities: [act(`I3c-A${i + 1}`, `Day ${i + 1} exploring`, i < 30 ? 'Cairo' : 'Luxor')],
    })),
    { clonedFrom: oid('I3'), originalAuthor: String(oid('U1')), createdAt: ago(60 * 24 * 3) }));
  const transportCosts = [
    { _id: oid('TC-I2-1'), itineraryId: oid('I2'), fromCity: 'Cairo', toCity: 'Luxor', mode: 'train', amount: 900, currency: 'EGP', notes: 'Sleeper train' },
    { _id: oid('TC-I2-2'), itineraryId: oid('I2'), fromCity: 'Luxor', toCity: 'Cairo', mode: 'flight', amount: 2500, currency: 'EGP' },
    { _id: oid('TC-I4-1'), itineraryId: oid('I4'), fromCity: 'Cairo', toCity: 'Luxor', mode: 'bus', amount: 1000, currency: 'EGP', notes: 'Intercity bus' },
  ].map((t) => ({ ...t, createdAt: ago(60 * 24 * 7), updatedAt: ago(60 * 24 * 7) }));

  // ---------- blog ----------
  const post = (code, author, title, body, tags, status, images, publishedDaysAgo, extra = {}) => ({
    _id: oid(code), authorId: oid(author), title, body, tags, images: images.map((c) => ({ _id: oid(`${code}-${c}`), url: imgUrl(c) })),
    status, publishedAt: status === 'PUBLISHED' ? ago(60 * 24 * publishedDaysAgo) : null,
    likesCount: 0, commentsCount: 0, score: 0, isHidden: false,
    createdAt: ago(60 * 24 * (publishedDaysAgo + 1)), updatedAt: ago(60 * 24 * publishedDaysAgo), ...extra,
  });
  const posts = [
    post('P1', 'U1', 'My draft: street food in Cairo', 'Koshary, falafel and more. Still writing this one...', ['food', 'cairo'], 'DRAFT', ['P1-1'], 0),
    post('P2', 'U1', 'Sailing the Nile', 'Three unforgettable days on a felucca between Aswan and Luxor.', ['egypt', 'nile'], 'PUBLISHED', ['P2-1', 'P2-2'], 6),
    post('P3', 'U2', 'Alexandria by the sea', 'A relaxing weekend by the Mediterranean.', ['egypt', 'alexandria'], 'PUBLISHED', [], 9),
    post('P15', 'U5', 'Cairo on a budget', 'How to see Cairo without spending much.', ['cairo', 'budget'], 'PUBLISHED', [], 12),
  ];
  // P4..P14: 11 Luxor posts by 11 different users with distinct scores; P13 and P14 tie on score
  const luxorAuthors = ['U2', 'U3', 'U4', 'U6', 'U7', 'X1', 'X2', 'X3', 'X4', 'X5', 'U5'];
  const luxorScores = [10, 9, 8, 7, 6, 5, 4, 3, 1, 2, 2]; // P4..P14
  const luxorTitles = ['Luxor temples guide', 'Valley of the Kings tips', 'Luxor by hot air balloon', 'Karnak at sunrise', 'Luxor food spots',
    'A family trip to Luxor', 'Luxor on a budget', 'Luxor night markets', 'Cycling around Luxor', 'Luxor west bank in one day', 'Luxor photography spots'];
  luxorAuthors.forEach((a, i) => {
    posts.push(post(`P${i + 4}`, a, luxorTitles[i], `Everything you need to know: ${luxorTitles[i]}. Luxor is the world's greatest open-air museum.`,
      ['luxor', 'egypt'], 'PUBLISHED', i === 0 ? ['P4-1'] : [], 30 - i));
  });
  // P13 and P14: same score, different dates
  posts.find((p) => p._id.equals(oid('P13'))).publishedAt = ago(60 * 24 * 4);
  posts.find((p) => p._id.equals(oid('P14'))).publishedAt = ago(60 * 24 * 2);

  const comments = [];
  const likes = [];
  const comment = (code, postCode, author, body, minutesAgo) =>
    comments.push({ _id: oid(code), postId: oid(postCode), authorId: oid(author), body, isHidden: false, createdAt: ago(minutesAgo), updatedAt: ago(minutesAgo) });
  const like = (postCode, u, minutesAgo = 600) =>
    likes.push({ _id: oid(`L-${postCode}-${u}`), postId: oid(postCode), userId: oid(u), createdAt: ago(minutesAgo) });

  comment('C1', 'P2', 'U2', 'Beautiful photos, adding this to my list!', 60 * 24 * 3);
  like('P2', 'U2'); // L1
  comment('C2', 'P2', 'U5', 'Is it safe to sail in winter?', 60 * 24 * 2); // U5's comment, reported in REP2
  comment('C3', 'P3', 'U6', 'Alexandria is underrated.', 60 * 24 * 2); // MOD1: not reported yet
  const likers = ['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'X1', 'X2', 'X3', 'X4', 'X5'];
  luxorScores.forEach((score, i) => {
    const code = `P${i + 4}`;
    const author = luxorAuthors[i];
    const pool = likers.filter((u) => u !== author);
    const nComments = score >= 6 ? 1 : 0; // some posts get a comment so score = likes + comments
    for (let k = 0; k < score - nComments; k++) like(code, pool[k], 60 * (k + 1));
    if (nComments) comment(`C-${code}`, code, pool[pool.length - 1], 'Great tips, thank you!', 300);
  });
  for (const p of posts) {
    p.likesCount = likes.filter((l) => l.postId.equals(p._id)).length;
    p.commentsCount = comments.filter((c) => c.postId.equals(p._id)).length;
    p.score = p.likesCount + p.commentsCount;
  }

  // ---------- admin: reports, audit log ----------
  const reports = [
    { code: 'REP1', reporter: 'U1', targetType: 'POST', target: 'P5', reason: 'Spam links in the post' },
    { code: 'REP2', reporter: 'U7', targetType: 'COMMENT', target: 'C2', reason: 'Off-topic comment' },
    { code: 'REP3', reporter: 'U6', targetType: 'REVIEW', target: 'RV7', reason: 'Review seems fake' },
    { code: 'REP4', reporter: 'X2', targetType: 'ITINERARY', target: 'I7', reason: 'Copied content' },
  ].map((r, i) => ({ _id: oid(r.code), reporterId: oid(r.reporter), targetType: r.targetType, targetId: oid(r.target), reason: r.reason, status: 'OPEN', createdAt: ago(60 * (10 + i)), updatedAt: ago(60 * (10 + i)) }));

  const auditLogs = [
    { action: 'PROVIDER_CREATED', targetType: 'Airline', target: 'AL1', details: { name: 'Nile Wings' }, daysAgo: 30 },
    { action: 'MODERATOR_CREATED', targetType: 'User', target: 'M1', details: { role: 'AIRLINE_MOD' }, daysAgo: 29 },
    { action: 'ACCOUNT_SUSPENDED', targetType: 'User', target: 'U3', details: { reason: 'Abusive messages' }, daysAgo: 10 },
    { action: 'REPORT_DISMISSED', targetType: 'Report', target: 'OLD-REP', details: { reason: 'No violation' }, daysAgo: 5 },
  ].map((a, i) => ({ _id: oid(`LOG${i + 1}`), actorId: oid('A1'), action: a.action, targetType: a.targetType, targetId: oid(a.target).toString(), details: a.details, createdAt: ago(60 * 24 * a.daysAgo) }));

  const notifications = [
    { type: 'BOOKING_CONFIRMED', message: 'Your flight booking EVL-FB1 is confirmed.', m: 60 * 24 * 7 },
    { type: 'PAYMENT_REFUNDED', message: 'Your booking EVL-FB2 was cancelled. A refund of 1000.00 EGP is on its way.', m: 60 * 24 * 5 },
    { type: 'FLIGHT_SCHEDULE_CHANGED', message: 'Flight E1301 (Cairo -> Dubai) departure time changed to 10:00.', m: 60 * 24 * 2 },
  ].map((n, i) => ({ _id: oid(`NOT1-${i + 1}`), userId: oid('U1'), type: n.type, message: n.message, isRead: false, createdAt: ago(n.m) }));

  // ---------- FX cache (base USD, as fx.service.ts expects) ----------
  const exchangeRate = { base: 'USD', rates: { USD: 1, EGP: 49.5, EUR: 0.92, GBP: 0.79, AED: 3.6725, SAR: 3.75, JPY: 151.2 }, fetchedAt: now, rateDate: day(D, 0) };

  return {
    users, airlines, flights, flightBookings, hotels, hotelPolicies, rooms, roomNights, hotelBookings, reviews,
    itineraries, transportCosts, posts, comments, likes, reports, auditLogs, notifications, exchangeRate,
  };
}

/** Times recorded for the TA (F7, time-zone flight) */
export function f7Info(D) {
  const dep = local(D, 12, '10:00', 'CAI');
  const arr = local(D, 12, '15:30', 'JFK');
  return { route: 'CAI (Africa/Cairo, UTC+2) -> JFK (America/New_York, UTC-5)', departureLocal: `${day(D, 12).toISOString().slice(0, 10)} 10:00 Cairo`, departureUTC: dep.toISOString(), arrivalLocal: `${day(D, 12).toISOString().slice(0, 10)} 15:30 New York`, arrivalUTC: arr.toISOString() };
}
