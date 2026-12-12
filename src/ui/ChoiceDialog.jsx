import { useEffect, useRef } from 'react';

/** Modal question with a few choices. choice: { title, text, options: [{ id, label, hint, primary }] } */
export function ChoiceDialog({ choice, cancelLabel, onChoose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dlg = ref.current;
    if (choice && !dlg.open) dlg.showModal();
    else if (!choice && dlg.open) dlg.close();
  }, [choice]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onChoose('cancel');
      }}
      className="surface w-full max-w-lg p-0 text-inherit shadow-xl backdrop:bg-black/40"
    >
      {choice && (
        <div className="p-5">
          <h2 className="mb-2 text-base font-semibold">{choice.title}</h2>
          <p className="mb-5 text-sm muted">{choice.text}</p>
          <div className="flex flex-col gap-2">
            {choice.options.map((o) => (
              <button key={o.id} type="button" autoFocus={o.primary} className={`${o.primary ? 'btn-primary' : 'btn-outline'} justify-between`} onClick={() => onChoose(o.id)}>
                {o.label}
                {o.hint && <span className="text-xs opacity-80">{o.hint}</span>}
              </button>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <button type="button" className="btn-ghost" onClick={() => onChoose('cancel')}>
              {cancelLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
