export function ErrorMessage({ message = 'Something went wrong.' }: { message?: string }) {
  return (
    <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-700">
      {message}
    </div>
  );
}
