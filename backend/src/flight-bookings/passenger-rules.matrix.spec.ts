import { BadRequestException } from '@nestjs/common';
import { checkPassengers, expectedType } from './passenger-rules';

const departure = new Date('2027-06-15T10:00:00.000Z');
const now = new Date('2026-12-18T10:00:00.000Z');

type PassengerType = 'ADULT' | 'CHILD' | 'INFANT';
function passenger(type: PassengerType, index: number) {
  const birthDates: Record<PassengerType, string> = {
    ADULT: '1990-02-10', CHILD: '2018-02-10', INFANT: '2026-02-10',
  };
  return {
    firstName: type === 'INFANT' ? 'Baby' : type === 'CHILD' ? 'Child' : 'Adult',
    lastName: `Traveler${index}`,
    passengerType: type,
    dateOfBirth: birthDates[type],
    passportNumber: `P${String(index).padStart(7, '0')}`,
  };
}
function family(adults: number, children: number, infants: number) {
  return [
    ...Array.from({ length: adults }, (_, i) => passenger('ADULT', i + 1)),
    ...Array.from({ length: children }, (_, i) => passenger('CHILD', adults + i + 1)),
    ...Array.from({ length: infants }, (_, i) => passenger('INFANT', adults + children + i + 1)),
  ];
}

describe('passenger mix evaluation matrix', () => {
  it.each([
    ['1 adult travelling alone', 1, 0, 0],
    ['1 adult and 1 child', 1, 1, 0],
    ['2 adults and 4 children', 2, 4, 0],
    ['2 adults, 2 children and 2 infants', 2, 2, 2],
    ['3 adults, 4 children and 2 infants (maximum 9)', 3, 4, 2],
    ['9 adults (maximum booking size)', 9, 0, 0],
  ])('accepts %s', (_label, adults, children, infants) => {
    const passengers = family(adults as number, children as number, infants as number);
    expect(checkPassengers(passengers, departure, now)).toHaveLength(passengers.length);
  });

  it.each([
    ['children without an adult', family(0, 2, 0), /At least one adult/],
    ['infants without an adult', family(0, 0, 1), /At least one adult/],
    ['more infants than adults', family(1, 0, 2), /more infants than adults/],
    ['a child incorrectly entered as an adult', [{ ...passenger('CHILD', 1), passengerType: 'ADULT' }], /must be booked as CHILD, not ADULT/],
  ])('rejects %s', (_label, passengers, expectedError) => {
    expect(() => checkPassengers(passengers as ReturnType<typeof passenger>[], departure, now))
      .toThrow(expectedError as RegExp);
  });

  it('rejects duplicate passports after trimming and case normalization', () => {
    const first = passenger('ADULT', 1);
    const second = { ...passenger('ADULT', 2), passportNumber: `  ${first.passportNumber.toLowerCase()}  ` };
    expect(() => checkPassengers([first, second], departure, now)).toThrow(BadRequestException);
  });

  it('normalizes passport numbers before saving', () => {
    const result = checkPassengers([{ ...passenger('ADULT', 1), passportNumber: ' ab123456 ' }], departure, now);
    expect(result[0].passportNumber).toBe('AB123456');
  });

  it('uses the exact infant, child and adult age boundaries', () => {
    expect(expectedType(1)).toBe('INFANT');
    expect(expectedType(2)).toBe('CHILD');
    expect(expectedType(11)).toBe('CHILD');
    expect(expectedType(12)).toBe('ADULT');
  });
});
