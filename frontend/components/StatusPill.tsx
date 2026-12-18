/** One colour per status, shared by every bookings / payments list. */
const TONES: Record<string, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  SUCCEEDED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  HELD: "bg-amber-50 text-amber-800 ring-amber-600/25",
  PENDING: "bg-amber-50 text-amber-800 ring-amber-600/25",
  PENDING_PAYMENT: "bg-amber-50 text-amber-800 ring-amber-600/25",
  DELAYED: "bg-amber-50 text-amber-800 ring-amber-600/25",
  CANCELLED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  FAILED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  SUSPENDED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  REFUNDED: "bg-violet-50 text-violet-700 ring-violet-600/20",
  EXPIRED: "bg-gray-100 text-gray-600 ring-gray-500/20",
};

export function statusTone(status: string) {
  return TONES[status] ?? "bg-gray-100 text-gray-700 ring-gray-500/20";
}

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusTone(status)}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden="true"
      />
      {label ?? status.replaceAll("_", " ")}
    </span>
  );
}
