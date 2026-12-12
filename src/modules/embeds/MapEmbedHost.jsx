import { Suspense, lazy } from 'react';
import { useEmbedStore } from './embedStore';
import { MapPicker } from './MapPicker';

// The map editor (OpenLayers) loads only when a map block is inserted or edited.
const MapEmbedDialog = lazy(() => import('./MapEmbedDialog'));

export function MapEmbedHost() {
  const open = useEmbedStore((s) => !!s.mapEdit);
  const picking = useEmbedStore((s) => !!s.mapPick);
  return (
    <>
      {picking && <MapPicker />}
      {open && (
        <Suspense fallback={null}>
          <MapEmbedDialog />
        </Suspense>
      )}
    </>
  );
}
