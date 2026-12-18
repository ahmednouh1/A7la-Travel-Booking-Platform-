export function StatusBadge({ status }: { status: string }) {
  const style =
    status === 'CANCELLED' ? 'bg-red-50 text-red-700 ring-red-600/20' : status === 'DELAYED' ? 'bg-amber-50 text-amber-800 ring-amber-600/20' : 'bg-green-50 text-green-700 ring-green-600/20';
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}
