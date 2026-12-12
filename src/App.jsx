import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';
import { EditorPage } from './pages/EditorPage';
import { AboutPage, NotFoundPage, PrivacyPage } from './pages/StaticPages';
import { DropZone } from './shell/DropZone';
import { Toaster } from './ui/Toaster';
import { UpdatePrompt } from './shell/UpdatePrompt';
import { MODULES, MODULE_ORDER } from './core/modules';

const TemplatesPage = lazy(() => import('./pages/TemplatesPage'));


export default function App() {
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
    </>
  );
}
