import { Suspense, lazy } from 'react';
import { useMediaStore } from './mediaStore';
import { useEmbedStore } from '../embeds/embedStore';

// The panel and its catalogue load only when it is opened.
const MediaPanel = lazy(() => import('./MediaPanel'));

/**
 * One host per screen. While the map block dialog is open, the editor behind it is inert:
 * the dialog's own host (inMapDialog) shows the panel instead.
 */
export function MediaHost({ inMapDialog = false }) {
  const open = useMediaStore((s) => !!s.request);
  const mapDialog = useEmbedStore((s) => !!s.mapEdit);
  if (!open || mapDialog !== inMapDialog) return null;
  return (
    <Suspense fallback={null}>
      <MediaPanel />
    </Suspense>
  );
}
