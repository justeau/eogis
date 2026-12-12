import { useState } from 'react';
import { ChevronUp, Ellipsis } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';
import { useIsPhone } from './useIsPhone';

/**
 * Editor toolbars on phones: the bar sits at the bottom of the screen, within reach of the thumb,
 * with the essential tools in one row; the others (wrapped in <More>) appear when "More tools" is
 * pressed, in a sheet that rises from the bar. Larger screens are not affected: <More> takes no
 * room in the layout there (display: contents) and the button is not rendered.
 */
export function ToolbarFrame({ className, children, ...rest }) {
  const { t } = useT();
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  return (
    <div className={`toolbar-frame ${className}`} data-expanded={phone && open ? '' : undefined} {...rest}>
      {children}
      {phone && (
        <button
          type="button"
          className="toolbar-more icon-btn shrink-0"
          aria-expanded={open}
          aria-label={open ? t('toolbar.less') : t('toolbar.more')}
          title={open ? t('toolbar.less') : t('toolbar.more')}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronUp size={18} aria-hidden /> : <Ellipsis size={18} aria-hidden />}
        </button>
      )}
    </div>
  );
}

/** Tools shown on phones only once the toolbar is expanded. */
export const More = ({ children }) => <span className="phone-more">{children}</span>;
