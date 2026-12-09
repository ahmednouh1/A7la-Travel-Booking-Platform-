export type ProviderType = 'airline' | 'hotel';

/** One item of GET /admin/providers. `name` is missing on documents stored without one. */
export type AdminProviderItem = {
  providerType: ProviderType;
  id: string;
  name?: string;
  isActive: boolean;
};

export type AdminProviderList = {
  items: AdminProviderItem[];
  total: number;
};

/** PATCH /admin/providers/:type/:id/deactivate and /reactivate response. */
export type ProviderStatusChange = {
  message: string;
  providerType: ProviderType;
  providerId: string;
  name: string;
  notificationsSent: number;
  notificationsFailed: number;
};