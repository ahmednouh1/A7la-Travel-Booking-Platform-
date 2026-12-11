export enum BudgetCategory {
    FOOD = 'food',
    ACCOMMODATION = 'accommodation',
    LOCAL_TRANSPORT = 'local_transport',
    ACTIVITIES = 'activities',
  }
  
  export enum TransportMode {
    FLIGHT = 'flight', TRAIN = 'train', BUS = 'bus', CAR = 'car', FERRY = 'ferry', OTHER = 'other',
  }
  
  /** Our assumptions: the PDF gives no limits, so list these in the README. */
  export const LIMITS = { title: 120, short: 80, text: 1000, maxDays: 60 };
  
  export const DAY_MS = 86_400_000;
  
  /** Fields shown in list pages (no nested days, so lists stay small and fast). */
  export const LIST_FIELDS = 'title country startDate isPublic owner originalAuthor updatedAt';
  
  /** Tells MongoDB not to send nested ids, so a clone gets fresh ones. */
  export const WITHOUT_CHILD_IDS =
    '-days._id -days.activities._id -days.activities.images._id -days.budgets._id';
  
  export type DayItemKind = 'activities' | 'budgets';