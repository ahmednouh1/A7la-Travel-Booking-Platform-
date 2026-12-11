import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SearchAvailableRoomsDto } from './search-available-rooms.dto';

describe('SearchAvailableRoomsDto guest validation', () => {
  const validRequest = {
    checkIn: '2027-01-10',
    checkOut: '2027-01-12',
  };

  it('accepts 20 guests', async () => {
    const dto = plainToInstance(SearchAvailableRoomsDto, {
      ...validRequest,
      guests: '20',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects more than 20 guests with a clear validation message', async () => {
    const dto = plainToInstance(SearchAvailableRoomsDto, {
      ...validRequest,
      guests: '21',
    });

    const errors = await validate(dto);

    expect(errors.find((error) => error.property === 'guests')?.constraints)
      .toHaveProperty('max', 'Guests cannot exceed 20.');
  });
});
