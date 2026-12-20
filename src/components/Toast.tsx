import { Check, AlertCircle, X } from 'lucide-react';

export interface ToastState {
  id: number;
  kind: 'ok' | 'err';
  text: string;
}

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink shadow-sm"
    >
      {toast.kind === 'ok' ? (
        <Check className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
      )}
      <span className="leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 shrink-0 rounded p-0.5 text-ink-muted hover:bg-subtle hover:text-ink"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
