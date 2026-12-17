import { BadRequestException } from '@nestjs/common';

/** Passenger type by age on the day of departure (IATA-style): infant < 2, child 2-11, adult 12+. */
export const PASSENGER_AGE = { INFANT_MAX: 2, CHILD_MAX: 12 } as const;

const NAME = /^[\p{L}][\p{L}' .-]{0,49}$/u;
const PASSPORT = /^[A-Z0-9]{6,9}$/;

export interface PassengerInput {
  firstName: string;
  lastName: string;
  passengerType: string;
  dateOfBirth: string;
  passportNumber: string;
}

/** Full years between birth and the given day. */
export function ageOn(dateOfBirth: Date, day: Date): number {
  let age = day.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const beforeBirthday =
    day.getUTCMonth() < dateOfBirth.getUTCMonth() ||
    (day.getUTCMonth() === dateOfBirth.getUTCMonth() && day.getUTCDate() < dateOfBirth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function expectedType(age: number): 'INFANT' | 'CHILD' | 'ADULT' {
  if (age < PASSENGER_AGE.INFANT_MAX) return 'INFANT';
  if (age < PASSENGER_AGE.CHILD_MAX) return 'CHILD';
  return 'ADULT';
}

/**
 * Checks passenger details against real-world rules and returns them cleaned up
 * (trimmed names, upper-case passport). Throws 400 with a message naming the passenger.
 */
export function checkPassengers<T extends PassengerInput>(passengers: T[], departureAt: Date, now = new Date()): T[] {
  const cleaned = passengers.map((p, i) => {
    const who = `Passenger ${i + 1}`;
    const firstName = String(p.firstName ?? '').trim();
    const lastName = String(p.lastName ?? '').trim();
    if (!NAME.test(firstName) || !NAME.test(lastName)) {
      throw new BadRequestException(`${who}: first and last name must be real names (letters only, up to 50 characters)`);
    }
    const passportNumber = String(p.passportNumber ?? '').replace(/\s+/g, '').toUpperCase();
    if (!PASSPORT.test(passportNumber)) {
      throw new BadRequestException(`${who}: passport number must be 6 to 9 letters or digits`);
    }
    const dob = new Date(p.dateOfBirth);
    if (Number.isNaN(dob.getTime()) || dob.getTime() > now.getTime()) {
      throw new BadRequestException(`${who}: date of birth cannot be in the future`);
    }
    const age = ageOn(dob, departureAt);
    if (age > 120) throw new BadRequestException(`${who}: date of birth is not realistic`);
    const type = expectedType(age);
    if (p.passengerType !== type) {
      throw new BadRequestException(
        `${who} (${firstName} ${lastName}) is ${age} on the day of the flight, so they must be booked as ${type}, not ${p.passengerType}` +
          ' (infant under 2, child 2-11, adult 12+)',
      );
    }
    return { ...p, firstName, lastName, passportNumber };
  });

  const passports = cleaned.map((p) => p.passportNumber);
  const duplicate = passports.find((n, i) => passports.indexOf(n) !== i);
  if (duplicate) throw new BadRequestException(`Passport ${duplicate} is entered for more than one passenger`);

  const adults = cleaned.filter((p) => p.passengerType === 'ADULT').length;
  const infants = cleaned.filter((p) => p.passengerType === 'INFANT').length;
  if (adults === 0) throw new BadRequestException('At least one adult (12+) must travel on the booking');
  if (infants > adults) throw new BadRequestException('Each infant must travel with its own adult (more infants than adults)');
  return cleaned;
}
