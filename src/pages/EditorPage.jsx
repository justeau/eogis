import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { MODULES } from '../core/modules';
import { EditorShell } from '../shell/EditorShell';
import { Header } from '../shell/Header';
import { EditorSkeleton } from '../shell/EditorSkeleton';

import { extensionOf } from '../core/fileTypes';

// Each editor is its own chunk. Modules not implemented yet use the plain-text editor with a banner.
const DocEditor = lazy(() => import('../modules/doc/DocEditor'));
const PlainTextEditor = lazy(() => import('../modules/plain/PlainTextEditor'));
const SheetEditor = lazy(() => import('../modules/sheet/SheetEditor'));
const MapEditor = lazy(() => import('../modules/map/MapEditor'));
const SlidesEditor = lazy(() => import('../modules/slides/SlidesEditor'));

function pickEditor(doc) {
  if (doc.module === 'doc') {
    return extensionOf(doc.name) === 'txt' ? <PlainTextEditor /> : <DocEditor />;
  }
  if (doc.module === 'sheet') return <SheetEditor key={doc.id} />;
  if (doc.module === 'map') return <MapEditor key={doc.id} />;
  if (doc.module === 'slides') return <SlidesEditor key={doc.id} />;
  return <PlainTextEditor provisional />;
}

export function EditorPage({ module }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const doc = useDocumentStore((s) => s.doc);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const store = useDocumentStore.getState();
    setMissing(false);
    if (!id) {
      const created = store.createNew(module, t('editor.untitled'));
      setParams({ id: created.id }, { replace: true });
      return;
    }
    store.load(id).then((record) => {
      if (cancelled) return;
      if (!record) setMissing(true);
      else if (record.module !== module) navigate(`${MODULES[record.module].path}?id=${id}`, { replace: true });
    });
    return () => {
      cancelled = true;
    };
    // `t` deliberately omitted: a language switch must not create a new document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, module]);

  if (missing) {
    return (
      <div className="flex min-h-dvh flex-col">
        <Header />
        <main id="content" className="mx-auto max-w-xl px-4 pt-20 text-center">
          <p className="mb-6">{t('editor.not-found')}</p>
          <Link to="/" className="btn-primary">
            {t('editor.back-home')}
          </Link>
        </main>
      </div>
    );
  }

  if (!doc || doc.id !== id || doc.module !== module) return <EditorSkeleton module={module} />;

  return (
    <EditorShell>
      <Suspense fallback={<EditorSkeleton module={module} inner />}>
        <div key={doc.id} className="h-full">
          {pickEditor(doc)}
        </div>
      </Suspense>
    </EditorShell>
  );
}
