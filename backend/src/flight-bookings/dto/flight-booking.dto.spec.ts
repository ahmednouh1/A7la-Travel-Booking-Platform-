import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateFlightHoldDto, MAX_FLIGHT_PASSENGERS } from './create-flight-hold.dto';
import { CreateFlightBookingDto } from './create-flight-booking.dto';

describe('flight booking DTO passenger limits', () => {
  it('accepts a hold for between one and nine passengers', async () => {
    for (const passengerCount of [1, 2, MAX_FLIGHT_PASSENGERS]) {
      const dto = plainToInstance(CreateFlightHoldDto, {
        flightId: '64f000000000000000000001',
        cabinId: 'ECONOMY-01',
        passengerCount,
      });
      await expect(validate(dto)).resolves.toHaveLength(0);
    }
  });

  it.each([0, -1, 10, 1.5, '2'])(
    'rejects an invalid hold passenger count (%s)',
    async (passengerCount) => {
      const dto = plainToInstance(CreateFlightHoldDto, {
        flightId: '64f000000000000000000001',
        cabinId: 'ECONOMY-01',
        passengerCount,
      });
      const errors = await validate(dto);
      expect(errors.some((error) => error.property === 'passengerCount')).toBe(true);
    },
  );

  it('rejects passenger details arrays larger than the hold maximum', async () => {
    const passengers = Array.from({ length: MAX_FLIGHT_PASSENGERS + 1 }, () => ({
      firstName: 'Alex',
      lastName: 'Smith',
      passengerType: 'ADULT',
      dateOfBirth: '1990-01-01',
      passportNumber: 'A1234567',
    }));
    const dto = plainToInstance(CreateFlightBookingDto, {
      holdId: '64f000000000000000000002',
      passengers,
    });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'passengers')).toBe(true);
  });

  it('rejects empty passenger details arrays', async () => {
    const dto = plainToInstance(CreateFlightBookingDto, {
      holdId: '64f000000000000000000002',
      passengers: [],
    });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'passengers')).toBe(true);
  });
});
