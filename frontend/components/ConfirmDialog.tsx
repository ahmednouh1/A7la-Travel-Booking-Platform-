'use client';

import { useEffect, useId, useRef } from 'react';

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  className?: string;
  highContrastActions?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  className = '',
  highContrastActions = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const accessibleHotelStyle = highContrastActions || Boolean(className);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Escape key: let the parent decide, and block it while the action is running.
        event.preventDefault();
        if (!loading) onCancel();
      }}
      className={`m-auto w-full max-w-md ${accessibleHotelStyle ? 'rounded-xl p-7 text-gray-900 shadow-lg backdrop:bg-black/40' : 'rounded-xl p-6 shadow-xl backdrop:bg-gray-900/40 backdrop:backdrop-blur-sm'} ${className}`}
    >
      <h2 id={titleId} className={accessibleHotelStyle ? 'text-xl font-semibold' : 'text-lg font-semibold'}>
        {title}
      </h2>
      <p className={accessibleHotelStyle ? 'mt-3 text-base text-gray-700' : 'mt-2 text-sm text-gray-600'}>{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className={accessibleHotelStyle
            ? 'min-h-11 rounded-md border border-gray-400 px-5 py-3 text-base font-medium text-gray-900 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600'
            : 'rounded-md border border-gray-300 px-4 py-2 text-sm disabled:opacity-50'}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={accessibleHotelStyle
            ? `min-h-11 rounded-md px-5 py-3 text-base font-semibold text-white disabled:cursor-not-allowed ${destructive ? 'bg-red-600 hover:bg-red-700 disabled:bg-red-300 disabled:text-red-950' : 'bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 disabled:text-blue-950'}`
            : `rounded-md px-4 py-2 text-sm text-white disabled:opacity-50 ${destructive ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}
        >
          {loading ? 'Please wait...' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
