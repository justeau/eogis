import { X } from 'lucide-react';
import { useToastStore } from './toastStore';

const TONES = {
  info: 'border-neutral-300 dark:border-neutral-700',
  ok: 'border-brand',
  error: 'border-red-500',
};

export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="no-print pointer-events-none fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className={`surface pointer-events-auto flex items-start gap-3 border-l-4 p-3 text-sm shadow-lg ${TONES[t.tone] || TONES.info}`}
        >
          <p className="flex-1">{t.message}</p>
          {t.action && (
            <button
              type="button"
              className="font-medium text-brand-dark hover:underline dark:text-brand"
              onClick={() => {
                dismiss(t.id);
                t.action.onClick();
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" className="muted hover:text-inherit" onClick={() => dismiss(t.id)} aria-label="×">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
