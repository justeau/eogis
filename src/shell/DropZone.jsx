import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { useFileActions } from './useFileActions';

/** Global drag & drop: dropping a file anywhere opens it in the right module. */
export function DropZone() {
  const { t } = useT();
  const { openDropped } = useFileActions();
  const [active, setActive] = useState(false);
  const depth = useRef(0);

  useEffect(() => {
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    // Editors that accept dropped files themselves (images in a text) handle drops inside them.
    const inEditor = (e) => e.target instanceof Element && e.target.closest('.ProseMirror');
    const onEnter = (e) => {
      if (!hasFiles(e) || inEditor(e)) return;
      depth.current += 1;
      setActive(true);
    };
    const onLeave = (e) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setActive(false);
    };
    const onOver = (e) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e) => {
      if (!hasFiles(e) || e.defaultPrevented) {
        depth.current = 0;
        setActive(false);
        return;
      }
      e.preventDefault();
      depth.current = 0;
      setActive(false);
      const item = [...e.dataTransfer.items].find((i) => i.kind === 'file');
      const file = e.dataTransfer.files[0];
      if (!file) return;
      // getAsFileSystemHandle must be called synchronously during the drop event.
      const handlePromise = item?.getAsFileSystemHandle ? item.getAsFileSystemHandle() : Promise.resolve(null);
      openDropped(file, handlePromise);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [openDropped]);

  if (!active) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-brand/10 backdrop-blur-[1px]">
      <div className="rounded-2xl border-2 border-dashed border-brand bg-white/90 px-10 py-8 text-lg font-medium text-brand-dark dark:bg-neutral-900/90 dark:text-brand">
        {t('drop.overlay')}
      </div>
    </div>
  );
}
