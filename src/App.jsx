import { lazy, Suspense, useState } from 'react';
import { Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';
import { EditorPage } from './pages/EditorPage';
import { AboutPage, NotFoundPage, PrivacyPage } from './pages/StaticPages';
import { DropZone } from './shell/DropZone';
import { Toaster } from './ui/Toaster';
import { UpdatePrompt } from './shell/UpdatePrompt';
import { MODULES, MODULE_ORDER } from './core/modules';
import { useShareStore } from './shell/share';

const TemplatesPage = lazy(() => import('./pages/TemplatesPage'));
const ShareDialog = lazy(() => import('./shell/ShareDialog'));


export default function App() {
  // The share dialog (and its QR code generator) loads the first time it is opened.
  const sharing = useShareStore((s) => s.target !== null);
  const [shareLoaded, setShareLoaded] = useState(false);
  if (sharing && !shareLoaded) setShareLoaded(true);
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        {MODULE_ORDER.map((id) => (
          <Route key={id} path={MODULES[id].path} element={<EditorPage module={id} />} />
        ))}
        <Route
          path="/templates"
          element={
            <Suspense fallback={null}>
              <TemplatesPage />
            </Suspense>
          }
        />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <DropZone />
      <Toaster />
      <UpdatePrompt />
      {shareLoaded && (
        <Suspense fallback={null}>
          <ShareDialog />
        </Suspense>
      )}
    </>
  );
}
