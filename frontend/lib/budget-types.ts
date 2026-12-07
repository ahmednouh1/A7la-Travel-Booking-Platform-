export type TransportMode = 'flight' | 'train' | 'bus' | 'car' | 'ferry' | 'other';

export type TransportCost = {
  _id: string;
  itineraryId: string;
  fromCity: string;
  toCity: string;
  mode: TransportMode;
  amount: number;
  currency: string;
  notes?: string;
};

export type BudgetSummary = {
  currency: string;
  byCategory: Record<string, number>;
  byCity: Record<string, number>;
  byDay: { dayId: string; dayNumber: number; date: string; city: string; total: number }[];
  intercityTransport: number;
  grandTotal: number;
};
