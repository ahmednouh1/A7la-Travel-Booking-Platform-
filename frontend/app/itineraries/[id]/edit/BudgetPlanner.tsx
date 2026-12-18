'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { inputClass } from '@/components/FormField';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { BudgetSummary, TransportCost, TransportMode } from '@/lib/budget-types';
import type { BudgetEntry, Day } from '@/lib/itinerary-types';

const categories = [
  { value: 'food', label: 'Food' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'local_transport', label: 'Local transport' },
  { value: 'activities', label: 'Activities' },
] as const;

const currencies = ['USD', 'EUR', 'GBP', 'EGP', 'SAR', 'AED', 'JPY'];
const transportModes: { value: TransportMode; label: string }[] = [
  { value: 'flight', label: 'Flight' },
  { value: 'train', label: 'Train' },
  { value: 'bus', label: 'Bus' },
  { value: 'car', label: 'Car' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'other', label: 'Other' },
];
const buttonClass = 'rounded-md border px-3 py-1 text-sm hover:bg-gray-100 hover:text-black disabled:opacity-40';
const primaryClass = 'rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50';
const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
const textValue = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

type Props = { itineraryId: string; days: Day[] };
type PendingDelete = { path: string; label: string } | null;
type BudgetFormValues = Pick<BudgetEntry, 'category' | 'amount' | 'currency' | 'description'>;
type TransportFormValues = Pick<TransportCost, 'fromCity' | 'toCity' | 'mode' | 'amount' | 'currency' | 'notes'>;

export function BudgetPlanner({ itineraryId, days }: Props) {
  const router = useRouter();
  const [currency, setCurrency] = useState('EGP');
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [transportCosts, setTransportCosts] = useState<TransportCost[]>([]);
  const [transportLoading, setTransportLoading] = useState(true);
  const [transportError, setTransportError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [editingTransport, setEditingTransport] = useState<TransportCost | null>(null);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ currency });

    void apiClient<BudgetSummary>(`/itineraries/${itineraryId}/budget-summary?${query}`)
      .then((result) => {
        if (active) setSummary(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setSummary(null);
          setSummaryError(errorMessage(error));
        }
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currency, itineraryId, refreshKey]);

  useEffect(() => {
    let active = true;
    void apiClient<TransportCost[]>(`/itineraries/${itineraryId}/transport-costs`)
      .then((result) => {
        if (active) setTransportCosts(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setTransportCosts([]);
          setTransportError(errorMessage(error));
        }
      })
      .finally(() => {
        if (active) setTransportLoading(false);
      });

    return () => {
      active = false;
    };
  }, [itineraryId, refreshKey]);

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    setMutationError(null);
    try {
      await action();
      setSummaryLoading(true);
      setSummaryError(null);
      setTransportLoading(true);
      setTransportError(null);
      setRefreshKey((current) => current + 1);
      router.refresh();
      return true;
    } catch (error) {
      setMutationError(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const deleted = await mutate(() => apiClient(pendingDelete.path, { method: 'DELETE' }));
    if (deleted) setPendingDelete(null);
  }

  return (
    <section className="space-y-6 border-t pt-6">
      <h2 className="text-xl font-semibold">Budgets and transport</h2>
      {mutationError && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {mutationError}
        </p>
      )}

      <section className="space-y-4">
        <h3 className="font-semibold">Daily budgets</h3>
        {days.length === 0 ? (
          <EmptyState title="Add a day before budgeting" hint="Budget entries belong to a specific itinerary day." />
        ) : (
          days.map((day) => (
            <div key={day._id} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <h4 className="font-medium">
                Day {day.dayNumber}: {day.city}
              </h4>
              {day.budgets.length === 0 ? (
                <p className="text-sm text-gray-500">No budget entries for this day yet.</p>
              ) : (
                <ul className="space-y-2">
                  {day.budgets.map((entry) => (
                    <BudgetEntryRow
                      key={entry._id}
                      entry={entry}
                      itineraryId={itineraryId}
                      dayId={day._id}
                      busy={busy}
                      onMutate={mutate}
                      onDelete={() => setPendingDelete({ path: `/budgets/${entry._id}`, label: entry.category })}
                    />
                  ))}
                </ul>
              )}
              <BudgetEntryForm
                itineraryId={itineraryId}
                dayId={day._id}
                busy={busy}
                onMutate={mutate}
              />
            </div>
          ))
        )}
      </section>

      <section className="space-y-4">
        <h3 className="font-semibold">Intercity transport</h3>
        {transportLoading ? (
          <p role="status" className="text-sm text-gray-500">Loading transport costs...</p>
        ) : transportError ? (
          <p role="alert" className="text-sm text-red-700">{transportError}</p>
        ) : transportCosts.length === 0 ? (
          <EmptyState title="No transport costs yet" hint="Add costs for travel between cities." />
        ) : (
          <ul className="space-y-2">
            {transportCosts.map((cost) => (
              <li key={cost._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
                <div className="text-sm">
                  <p className="font-medium">{cost.fromCity} to {cost.toCity} · {cost.mode}</p>
                  <p className="text-gray-600">
                    {cost.amount} {cost.currency}{cost.notes ? ` · ${cost.notes}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={buttonClass} disabled={busy} onClick={() => setEditingTransport(cost)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className={`${buttonClass} text-red-600`}
                    disabled={busy}
                    onClick={() => setPendingDelete({ path: `/transport-costs/${cost._id}`, label: `${cost.fromCity} to ${cost.toCity}` })}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {transportError && (
          <p className="text-sm text-gray-600">Existing transport costs are unavailable until this error is resolved.</p>
        )}
        <TransportCostForm
          key={editingTransport?._id ?? 'new'}
          itineraryId={itineraryId}
          cost={editingTransport}
          busy={busy}
          onCancel={() => setEditingTransport(null)}
          onMutate={mutate}
          onSaved={() => setEditingTransport(null)}
        />
      </section>

      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Budget summary</h3>
          <label className="flex items-center gap-2 text-sm">
            Currency
            <select
              value={currency}
              onChange={(event) => {
                setSummaryLoading(true);
                setSummaryError(null);
                setCurrency(event.target.value);
              }}
              className={inputClass}
              aria-label="Summary currency"
            >
              {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
        </div>
        {summaryLoading ? (
          <p role="status" className="text-sm text-gray-500">Loading budget summary...</p>
        ) : summaryError ? (
          <p role="alert" className="text-sm text-red-700">{summaryError}</p>
        ) : summary ? (
          <>
            {summary.grandTotal === 0 && (
              <EmptyState title="No budget totals yet" hint="Add daily or intercity costs to see your totals." />
            )}
            <p className="text-lg font-semibold">
              Total: {formatAmount(summary.grandTotal, summary.currency)}
            </p>
            <p className="text-sm text-gray-600">
              Intercity transport: {formatAmount(summary.intercityTransport, summary.currency)}
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <SummaryGroup
                title="By category"
                values={Object.entries(summary.byCategory).map(([label, amount]) => [label.replace('_', ' '), amount])}
                currency={summary.currency}
              />
              <SummaryGroup
                title="By city"
                values={Object.entries(summary.byCity)}
                currency={summary.currency}
              />
              <SummaryGroup
                title="By day"
                values={summary.byDay.map((day) => [`Day ${day.dayNumber}: ${day.city}`, day.total])}
                currency={summary.currency}
              />
            </div>
          </>
        ) : null}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this cost?"
        message={`"${pendingDelete?.label ?? ''}" will be permanently removed.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}

function BudgetEntryRow({
  entry,
  itineraryId,
  dayId,
  busy,
  onMutate,
  onDelete,
}: {
  entry: BudgetEntry;
  itineraryId: string;
  dayId: string;
  busy: boolean;
  onMutate: (action: () => Promise<unknown>) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li>
        <BudgetEntryForm
          key={entry._id}
          itineraryId={itineraryId}
          dayId={dayId}
          entry={entry}
          busy={busy}
          onMutate={onMutate}
          onCancel={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-gray-50 p-3">
      <div className="text-sm">
        <p className="font-medium">{entry.category.replace('_', ' ')}: {entry.amount} {entry.currency}</p>
        {entry.description && <p className="text-gray-600">{entry.description}</p>}
      </div>
      <div className="flex gap-2">
        <button type="button" className={buttonClass} disabled={busy} onClick={() => setEditing(true)}>Edit</button>
        <button type="button" className={`${buttonClass} text-red-600`} disabled={busy} onClick={onDelete}>Delete</button>
      </div>
    </li>
  );
}

function BudgetEntryForm({
  itineraryId,
  dayId,
  entry,
  busy,
  onMutate,
  onCancel,
  onSaved,
}: {
  itineraryId: string;
  dayId: string;
  entry?: BudgetEntry;
  busy: boolean;
  onMutate: (action: () => Promise<unknown>) => Promise<boolean>;
  onCancel?: () => void;
  onSaved?: () => void;
}) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body: BudgetFormValues = {
      category: textValue(form, 'category') as BudgetEntry['category'],
      amount: Number(form.get('amount')),
      currency: textValue(form, 'currency').toUpperCase(),
      description: textValue(form, 'description'),
    };
    const saved = await onMutate(() =>
      apiClient(entry ? `/budgets/${entry._id}` : `/itineraries/${itineraryId}/days/${dayId}/budgets`, {
        method: entry ? 'PATCH' : 'POST',
        body,
      }),
    );
    if (saved) {
      formElement.reset();
      onSaved?.();
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-2 rounded-md border border-dashed p-3 sm:grid-cols-2 lg:grid-cols-5">
      <select name="category" required defaultValue={entry?.category ?? 'food'} className={inputClass} aria-label="Budget category">
        {categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
      </select>
      <input name="amount" type="number" min="0" step="0.01" required defaultValue={entry?.amount ?? ''} placeholder="Amount" aria-label="Budget amount" className={inputClass} />
      <CurrencyInput defaultValue={entry?.currency} />
      <input name="description" maxLength={120} defaultValue={entry?.description ?? ''} placeholder="Description (optional)" aria-label="Budget description" className={inputClass} />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryClass}>{entry ? 'Save' : 'Add budget'}</button>
        {onCancel && <button type="button" disabled={busy} className={buttonClass} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function TransportCostForm({
  itineraryId,
  cost,
  busy,
  onCancel,
  onMutate,
  onSaved,
}: {
  itineraryId: string;
  cost: TransportCost | null;
  busy: boolean;
  onCancel: () => void;
  onMutate: (action: () => Promise<unknown>) => Promise<boolean>;
  onSaved: () => void;
}) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body: TransportFormValues = {
      fromCity: textValue(form, 'fromCity'),
      toCity: textValue(form, 'toCity'),
      mode: textValue(form, 'mode') as TransportMode,
      amount: Number(form.get('amount')),
      currency: textValue(form, 'currency').toUpperCase(),
      notes: textValue(form, 'notes'),
    };
    const saved = await onMutate(() =>
      apiClient(cost ? `/transport-costs/${cost._id}` : `/itineraries/${itineraryId}/transport-costs`, {
        method: cost ? 'PATCH' : 'POST',
        body,
      }),
    );
    if (saved) {
      formElement.reset();
      onSaved();
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
      <h4 className="font-medium sm:col-span-2 lg:col-span-3">{cost ? 'Edit transport cost' : 'Add transport cost'}</h4>
      <input name="fromCity" required maxLength={80} defaultValue={cost?.fromCity ?? ''} placeholder="From city" aria-label="From city" className={inputClass} />
      <input name="toCity" required maxLength={80} defaultValue={cost?.toCity ?? ''} placeholder="To city" aria-label="To city" className={inputClass} />
      <select name="mode" defaultValue={cost?.mode ?? 'other'} className={inputClass} aria-label="Transport mode">
        {transportModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
      </select>
      <input name="amount" type="number" min="0" step="0.01" required defaultValue={cost?.amount ?? ''} placeholder="Amount" aria-label="Transport amount" className={inputClass} />
      <CurrencyInput defaultValue={cost?.currency} />
      <input name="notes" maxLength={120} defaultValue={cost?.notes ?? ''} placeholder="Notes (optional)" aria-label="Transport notes" className={inputClass} />
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={busy} className={primaryClass}>{cost ? 'Save changes' : 'Add transport cost'}</button>
        {cost && <button type="button" disabled={busy} className={buttonClass} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function CurrencyInput({ defaultValue }: { defaultValue?: string }) {
  return (
    <input
      name="currency"
      required
      minLength={3}
      maxLength={3}
      pattern="[A-Za-z]{3}"
      defaultValue={defaultValue ?? 'EGP'}
      placeholder="Currency (e.g. EGP)"
      aria-label="Currency code"
      className={inputClass}
    />
  );
}

function SummaryGroup({ title, values, currency }: { title: string; values: [string, number][]; currency: string }) {
  return (
    <div>
      <h4 className="text-sm font-medium">{title}</h4>
      {values.length === 0 ? (
        <p className="text-sm text-gray-500">No totals yet.</p>
      ) : (
        <ul className="mt-1 space-y-1 text-sm text-gray-600">
          {values.map(([label, amount]) => (
            <li key={label} className="flex justify-between gap-2">
              <span>{label}</span>
              <span>{formatAmount(amount, currency)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
}
