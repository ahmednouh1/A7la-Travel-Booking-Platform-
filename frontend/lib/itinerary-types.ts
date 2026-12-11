/** Shapes returned by the itineraries API (backend/src/itineraries). */
import type { TransportCost } from './budget-types';

export type ActivityImage = { _id: string; url: string };

export type Activity = {
  _id: string;
  title: string;
  description?: string;
  location?: string;
  startTime?: string | null;
  endTime?: string | null;
  images: ActivityImage[];
};

export type BudgetEntry = {
  _id: string;
  category: 'food' | 'accommodation' | 'local_transport' | 'activities';
  amount: number;
  currency: string;
  description?: string;
};

export type Day = {
  _id: string;
  dayNumber: number;
  date: string;
  city: string;
  notes?: string;
  activities: Activity[];
  budgets: BudgetEntry[];
};

/** One row of a list page (the backend leaves out the days). */
export type ItinerarySummary = {
  _id: string;
  title: string;
  country: string;
  startDate: string;
  isPublic: boolean;
  updatedAt: string;
};

export type AttachedBooking = { bookingType: 'flight' | 'hotel'; bookingId: string; dayId?: string };

export type Itinerary = ItinerarySummary & { days: Day[]; bookings?: AttachedBooking[] };

export type PublicItinerary = Itinerary & {
  attribution: { authorName: string | null; isClone: boolean };
  transportCosts: TransportCost[];
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};
