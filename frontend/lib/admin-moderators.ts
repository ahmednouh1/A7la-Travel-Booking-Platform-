export type ModeratorRole = 'AIRLINE_MOD' | 'HOTEL_MOD';

export interface CreateModeratorInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: ModeratorRole;
  assignedProviderId: string;
}

export interface AdminModerator {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: ModeratorRole;
  status: string;
  assignedProviderId: string;
}

export interface ModeratorProviderOption {
  id: string;
  providerType: 'airline' | 'hotel';
  name: string | null;
}