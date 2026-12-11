/** One row of GET /admin/bookings (flight or hotel booking as a raw lean document, plus bookingType). */
export type AdminBookingItem = {
  _id: string;
  userId: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  createdAt: string;
  bookingReference?: string;
  // Flight bookings
  status?: string;
  cabin?: string;
  passengerCount?: number;
  agreedPrice?: number;
  // Hotel bookings
  bookingStatus?: string;
  totalPrice?: number;
};

/** GET /admin/bookings response (AdminBookingsService.listBookings). */
export type PaginatedAdminBookings = {
  items: AdminBookingItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};