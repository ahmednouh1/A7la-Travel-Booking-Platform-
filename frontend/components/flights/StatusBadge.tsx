export function StatusBadge({ status }: { status: string }) {
  const style =
    status === 'CANCELLED' ? 'bg-red-100 text-red-800' : status === 'DELAYED' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800';
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${style}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}
