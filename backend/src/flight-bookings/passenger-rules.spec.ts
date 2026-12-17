import { ageOn, checkPassengers, expectedType } from './passenger-rules';

describe('passenger rules', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  const departure = new Date('2026-12-24T08:00:00Z');
  const adult = { firstName: 'Kero', lastName: 'Bassem', passengerType: 'ADULT', dateOfBirth: '2002-05-01', passportNumber: 'a1234567' };

  it('computes the age on the day of the flight', () => {
    expect(ageOn(new Date('2014-12-24'), departure)).toBe(12);
    expect(ageOn(new Date('2014-12-25'), departure)).toBe(11);
    expect(expectedType(1)).toBe('INFANT');
    expect(expectedType(2)).toBe('CHILD');
    expect(expectedType(11)).toBe('CHILD');
    expect(expectedType(12)).toBe('ADULT');
  });

  it('accepts a valid family and cleans names and passport', () => {
    const out = checkPassengers(
      [
        { ...adult, firstName: '  Kero ' },
        { firstName: 'Mina', lastName: 'Bassem', passengerType: 'CHILD', dateOfBirth: '2018-03-03', passportNumber: 'B7654321' },
        { firstName: 'Lily', lastName: 'Bassem', passengerType: 'INFANT', dateOfBirth: '2026-01-10', passportNumber: 'C1112223' },
      ],
      departure,
      now,
    );
    expect(out[0].firstName).toBe('Kero');
    expect(out[0].passportNumber).toBe('A1234567');
  });

  it('refuses a birth date in the future', () => {
    expect(() => checkPassengers([{ ...adult, dateOfBirth: '2027-01-01' }], departure, now)).toThrow(/cannot be in the future/);
  });

  it('refuses a passenger type that does not match the age', () => {
    expect(() => checkPassengers([{ ...adult, dateOfBirth: '2023-01-01' }], departure, now)).toThrow(/must be booked as CHILD, not ADULT/);
  });

  it('refuses the same passport twice, no adult, and more infants than adults', () => {
    expect(() => checkPassengers([adult, { ...adult, firstName: 'Mina' }], departure, now)).toThrow(/more than one passenger/);
    expect(() =>
      checkPassengers([{ firstName: 'Mina', lastName: 'B', passengerType: 'CHILD', dateOfBirth: '2018-03-03', passportNumber: 'B7654321' }], departure, now),
    ).toThrow(/At least one adult/);
    const infant = (n: string) => ({ firstName: 'Baby', lastName: n, passengerType: 'INFANT', dateOfBirth: '2026-01-10', passportNumber: `I${n}23456` });
    expect(() => checkPassengers([adult, infant('A'), infant('B')], departure, now)).toThrow(/more infants than adults/);
  });

  it('refuses fake names and passport numbers', () => {
    expect(() => checkPassengers([{ ...adult, firstName: '123' }], departure, now)).toThrow(/real names/);
    expect(() => checkPassengers([{ ...adult, passportNumber: '12' }], departure, now)).toThrow(/6 to 9 letters or digits/);
  });
});
