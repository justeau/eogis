import { useEffect, useRef, useState } from 'react';
import { MediaHost } from '../media/MediaHost';
import { MapEmbedHost } from '../embeds/MapEmbedHost';
import { useT } from '../../i18n/I18nProvider';
import { registerContentSource, registerSaveGuard, useDocumentStore } from '../../core/documentStore';
import { registerExporters } from '../../core/exporters';
import { baseName, extensionOf } from '../../core/fileTypes';
import { PromptDialog } from '../../ui/PromptDialog';
import { toast } from '../../ui/toastStore';
import { useSheetStore } from './sheetStore';
import { Sheet } from './model/engine';
import { Book } from './model/book';
import { DEFAULT_META, parseCsv, serializeCsv } from './model/csv';
import { readSpreadsheet, writeSpreadsheet } from './model/spreadsheet';
import { interpret } from './model/values';
import { colName } from './model/address';
import { Grid } from './components/Grid';
import { FormulaBar } from './components/FormulaBar';
import { SheetToolbar } from './components/SheetToolbar';
import { SheetTabs } from './components/SheetTabs';
import { StatusBar } from './components/StatusBar';
import { SaveFormatDialog } from './components/SaveFormatDialog';
import { PrintSheet } from './components/PrintSheet';
import { PrintDialog, CondDialog, ChartDialog } from './components/SheetDialogs';
import '../doc/rich/fonts.css';
import './sheet.css';
import { useIsPhone } from '../../ui/useIsPhone';
import { SheetPhone } from './phone/SheetPhone';

const DEFAULT_FONT = { font: 'Calibri', size: 11 };

/** A first row of labels above a row with numbers is a header. */
function looksLikeHeader(sheet) {
  if (sheet.rowCount < 2) return false;
  const first = sheet.rows[0];
  const second = sheet.rows[1];
  if (!first.length || first.some((raw) => raw && interpret(raw, sheet.lang).kind !== 'text')) return false;
  return second.some((raw) => ['number', 'date'].includes(interpret(raw, sheet.lang).kind));
}

async function loadBook(doc, lang, sheetName) {
  const ext = extensionOf(doc.name);
  if (doc.content instanceof Uint8Array && doc.content.length) {
    const { book } = await readSpreadsheet(doc.content);
    return { book, file: null };
  }
  if (ext === 'csv' || ext === 'tsv') {
    const { rows, meta, width } = parseCsv(doc.content || '', { tsv: ext === 'tsv' });
    const isNew = !doc.content;
    const sheet = new Sheet({ rows, lang, name: `${sheetName}1` });
    if (looksLikeHeader(sheet)) sheet.freeze = { rows: 1, cols: 0 };
    return { book: new Book({ sheets: [sheet] }), file: { meta: isNew ? { ...DEFAULT_META, delimiter: ext === 'tsv' ? '\t' : ',' } : meta, width } };
  }
  // New workbook.
  return { book: new Book({ sheets: [new Sheet({ name: `${sheetName}1` })] }), file: null };
}

/** Will saving to `ext` lose something? @returns null | 'formulas' | 'formats' | 'sheets' | 'layout' */
function lossFor(book, ext) {
  if (ext === 'csv' || ext === 'tsv') {
    if (book.sheets.length > 1) return 'sheets';
    const s = book.sheets[0];
    if (s.hasFormulas()) return 'formulas';
    if (s.hasFormats() || s.hasLayout()) return 'formats';
    return null;
  }
  if (ext === 'xlsx') {
    const s = book.sheets.find((x) => x.hasStyles() || x.cond.length);
    return s ? 'layout' : null;
  }
  return null;
}

/** The Spreadsheet module. */
export default function SheetEditor() {
  const { t, language } = useT();
  const phone = useIsPhone();
  const [ready, setReady] = useState(false);
  const [saveChoice, setSaveChoice] = useState(null); // { resolve, loss, ext }
  const confirmed = useRef(null); // extension the user agreed to save to despite losses
  const { filterPrompt, filter } = useSheetStore();

  // Load the document into a Book.
  useEffect(() => {
    let cancelled = false;
    const doc = useDocumentStore.getState().doc;
    loadBook(doc, language, t('sheet.sheet-name'))
      .then(({ book, file }) => {
        if (cancelled) return;
        book.defaults ||= DEFAULT_FONT;
        book.setLang(language);
        useSheetStore.getState().init({ book, file });
        if (import.meta.env.DEV) window.__sheetStore = useSheetStore;
        setReady(true);
      })
      .catch((e) => {
        console.error(e);
        toast(t('sheet.load-error', { message: e.message }), { tone: 'error' });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Numbers typed as "1,5" are read with the UI language.
  useEffect(() => {
    const { book } = useSheetStore.getState();
    if (book) {
      book.setLang(language);
      useSheetStore.getState().bump();
    }
  }, [language]);

  // Serialization in the format given by the file name (it changes after "save as .ods").
  useEffect(() => {
    if (!ready) return undefined;
    const csvOf = (ext) => {
      const { book, file } = useSheetStore.getState();
      return serializeCsv(book.sheets[book.active] || book.sheets[0], file?.meta ?? { ...DEFAULT_META, delimiter: ext === 'tsv' ? '\t' : ',' }, file?.width);
    };
    const offContent = registerContentSource(() => {
      const { book } = useSheetStore.getState();
      const name = useDocumentStore.getState().doc.name;
      const ext = extensionOf(name);
      if (ext === 'xlsx' || ext === 'ods' || ext === 'ots') return writeSpreadsheet(book, ext === 'xlsx' ? 'xlsx' : 'ods', { title: baseName(name), lang: language });
      return csvOf(ext);
    });
    const offGuard = registerSaveGuard(async (doc) => {
      const ext = extensionOf(doc.name);
      const { book } = useSheetStore.getState();
      useSheetStore.getState().commitEdit();
      const loss = lossFor(book, ext);
      if (!loss || confirmed.current === ext) return 'proceed';
      const choice = await new Promise((resolve) => setSaveChoice({ resolve, loss, ext }));
      setSaveChoice(null);
      if (choice === 'cancel') return 'cancel';
      if (choice === ext) {
        confirmed.current = ext;
        return 'proceed';
      }
      return { name: `${baseName(doc.name)}.${choice}` };
    });
    return () => {
      offContent();
      offGuard();
    };
  }, [ready, language]);

  // File › Export…
  useEffect(() => {
    if (!ready) return undefined;
    const write = (bookType) => {
      useSheetStore.getState().commitEdit();
      const title = baseName(useDocumentStore.getState().doc.name);
      return writeSpreadsheet(useSheetStore.getState().book, bookType, { title, lang: language });
    };
    return registerExporters([
      { id: 'pdf', label: t('export.pdf'), hint: t('export.sheet-pdf-hint'), print: true },
      { id: 'ods', label: t('export.ods'), hint: t('export.ods-hint'), ext: 'ods', run: async () => new Blob([await write('ods')]) },
      { id: 'xlsx', label: t('export.xlsx'), hint: t('export.xlsx-hint'), ext: 'xlsx', run: async () => new Blob([await write('xlsx')]) },
      {
        id: 'csv',
        label: t('export.csv'),
        hint: t('export.csv-hint'),
        ext: 'csv',
        run: async () => {
          useSheetStore.getState().commitEdit();
          const { book, file } = useSheetStore.getState();
          return new Blob([serializeCsv(book.sheets[book.active], file?.meta ?? DEFAULT_META, file?.width)], { type: 'text/csv;charset=utf-8' });
        },
      },
    ]);
  }, [ready, t, language]);

  if (!ready) return null;
  return (
    <div className="flex h-full flex-col">
      <PrintSheet />
      {!phone && <SheetToolbar />}
      {!phone && <FormulaBar />}
      <div className="no-print flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          <Grid />
        </div>
      </div>
      <SheetTabs />
      {phone ? <SheetPhone /> : <StatusBar />}
      <PrintDialog />
      <CondDialog />
      <ChartDialog />
      <MediaHost />
      <MapEmbedHost />
      <SaveFormatDialog open={!!saveChoice} loss={saveChoice?.loss} ext={saveChoice?.ext} onChoose={(c) => saveChoice?.resolve(c)} />
      <PromptDialog
        open={filterPrompt != null}
        title={t('sheet.filter-title', { col: filterPrompt != null ? colName(filterPrompt) : '' })}
        label={t('sheet.filter-label')}
        hint={t('sheet.filter-hint')}
        initialValue={filter?.col === filterPrompt ? filter.text : ''}
        allowEmpty
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => useSheetStore.getState().closeFilterPrompt()}
        onConfirm={(text) => {
          const st = useSheetStore.getState();
          st.closeFilterPrompt();
          st.setFilter(filterPrompt, text);
          document.querySelector('.sheet-grid')?.focus();
        }}
      />
    </div>
  );
}
