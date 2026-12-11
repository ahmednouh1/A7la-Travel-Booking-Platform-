export type FavouriteType = 'FLIGHT' | 'HOTEL' | 'ITINERARY' | 'POST';

export type FavouriteItem = {
  targetType: FavouriteType;
  targetId: string;
  savedAt: string;
  title: string;
  subtitle: string;
  href: string;
  available: boolean;
};

export const FAVOURITE_TABS: { type: FavouriteType | ''; label: string }[] = [
  { type: '', label: 'All' },
  { type: 'FLIGHT', label: 'Flights' },
  { type: 'HOTEL', label: 'Hotels' },
  { type: 'ITINERARY', label: 'Itineraries' },
  { type: 'POST', label: 'Blog posts' },
];
