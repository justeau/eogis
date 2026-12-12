import { createPortal } from 'react-dom';
import { usePhoneStore } from './phoneStore';

/** Module buttons placed in the phone top bar (undo, redo, done, present…). */
export function TopActions({ children }) {
  const slot = usePhoneStore((s) => s.slot);
  return slot ? createPortal(children, slot) : null;
}

/** Round icon button of the phone top bar. */
export function TopButton({ icon: Icon, label, onClick, disabled, className = '' }) {
  return (
    <button type="button" className={`icon-btn h-10 w-10 shrink-0 ${className}`} aria-label={label} title={label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      <Icon size={21} aria-hidden />
    </button>
  );
}
