import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsService } from './admin-bookings.service';

describe('AdminBookingsController', () => {
  let controller: AdminBookingsController;
  const adminBookingsService = {
    listBookings: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new AdminBookingsController(
      adminBookingsService as unknown as AdminBookingsService,
    );
  });

  it('delegates booking listing to the service with pagination parameters', async () => {
    const query = {
      page: 2,
      limit: 5,
      sort: '-createdAt',
    };

    const expected = {
      items: [],
      total: 0,
      page: 2,
      limit: 5,
      pages: 0,
    };

    adminBookingsService.listBookings.mockResolvedValue(expected);

    await expect(controller.list(query)).resolves.toBe(expected);

    expect(adminBookingsService.listBookings).toHaveBeenCalledTimes(1);
    expect(adminBookingsService.listBookings).toHaveBeenCalledWith(query);
  });
});