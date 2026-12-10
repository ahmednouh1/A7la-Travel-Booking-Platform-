import { ErrorState } from '@/components/ErrorState';

export function NoAirline() {
  return <ErrorState message="Your account is not linked to an airline yet. Ask an administrator to assign one." />;
}
