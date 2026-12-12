import { useEffect, useId, useRef, useState } from 'react';

/** Small modal asking for one text value. */
export function PromptDialog({ open, title, label, hint, initialValue = '', allowEmpty = false, selectBaseName = false, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  const [value, setValue] = useState(initialValue);
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setValue(initialValue);
      dlg.showModal();
      // Once the value is rendered: select it, so typing replaces it.
      requestAnimationFrame(() => {
        const el = dlg.querySelector('input');
        if (!el) return;
        el.focus();
        const dot = selectBaseName ? el.value.lastIndexOf('.') : -1;
        el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
      });
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, initialValue, selectBaseName]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="surface w-full max-w-md p-0 text-inherit shadow-xl backdrop:bg-black/40"
    >
      <form
        method="dialog"
        className="p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (allowEmpty || value.trim()) onConfirm(value.trim());
        }}
      >
        <h2 id={titleId} className="mb-4 text-base font-semibold">
          {title}
        </h2>
        <label className="block text-sm">
          <span className="muted">{label}</span>
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => {
              // For file names, select the name without its extension.
              const dot = selectBaseName ? e.target.value.lastIndexOf('.') : -1;
              e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length);
            }}
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700"
          />
        </label>
        {hint && <p className="mt-1 text-xs muted">{hint}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="submit" className="btn-primary">
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
