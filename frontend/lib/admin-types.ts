export type AdminRole = 'USER' | 'ADMIN' | 'AIRLINE_MOD' | 'HOTEL_MOD';
export type AdminStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

/** One row of GET /admin/accounts (backend AdminAccountDto). */
export type AdminAccount = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: AdminRole;
  status: AdminStatus;
  assignedProviderId: string | null;
  createdAt?: string;
  updatedAt?: string;
};

/** GET /admin/accounts response (backend PaginatedAdminAccountsDto). */
export type PaginatedAdminAccounts = {
  items: AdminAccount[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

/** PATCH /admin/accounts/:id/suspend and /reactivate response. */
export type AccountStatusChange = {
  message: string;
  previousStatus: AdminStatus;
  account: AdminAccount;
};

export type AdminAnalytics = {
  days: number;
  bookingsPerDay: { date: string; count: number }[];
  revenuePerDay: { date: string; revenue: number }[];
  usersByRole: { role: string; count: number }[];
  topDestinations: { city: string; count: number }[];
};