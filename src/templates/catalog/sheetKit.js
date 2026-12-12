/** Shared spreadsheet template builders: budgets, business documents, trackers, planners. */
import { A, RANGE, SheetBuilder, STYLE, book, day } from '../build/sheet';

export const cur = (t) => t('currency-eur', 'currency-usd');
export const X = '';

/** Status colours for trackers: values containing the words get the colour. */
export function statusColors(s, range, t) {
  const rules = [
    [t('Terminé', 'Done'), '#dcfce7', '#166534'],
    [t('Fait', 'Done'), '#dcfce7', '#166534'],
    [t('En cours', 'In progress'), '#dbeafe', '#1e40af'],
    [t('En retard', 'Late'), '#fee2e2', '#991b1b'],
    [t('Bloqué', 'Blocked'), '#fee2e2', '#991b1b'],
    [t('À faire', 'To do'), '#f1f5f9', '#334155'],
  ];
  for (const [a, bg, color] of rules) s.when({ range, type: 'contains', a, style: { bg, color } });
}

/**
 * Budget: sections of lines with Planned / Actual / Difference, subtotals, totals and a pie chart.
 * o: { title, sub, income: [[section, [items]]], expenses: [[section, [[item, planned]]]], accent }
 */
export function budget(t, o) {
  const s = new SheetBuilder(t('Budget', 'Budget'), { accent: o.accent || '#0f766e' });
  const fmt = cur(t);
  s.widths([230, 110, 110, 110, 30, 200, 110]).formats([null, fmt, fmt, fmt, null, null, fmt]);
  s.title(o.title, 4, o.sub || t('Saisissez vos montants dans les colonnes « Prévu » et « Réel ».', 'Enter your amounts in the “Planned” and “Actual” columns.'));
  s.blank();
  const totals = {};
  const block = (label, sections, sign) => {
    s.header([label, t('Prévu', 'Planned'), t('Réel', 'Actual'), t('Écart', 'Difference')]);
    const subRows = [];
    for (const [name, items] of sections) {
      const head = s.row([{ v: name, s: { bold: true, bg: s.soft } }, { v: '', s: { bg: s.soft } }, { v: '', s: { bg: s.soft } }, { v: '', s: { bg: s.soft } }]);
      const first = s.r;
      items.forEach((it) => {
        const [item, planned = '', actual = ''] = Array.isArray(it) ? it : [it];
        const r = s.r;
        s.table([[{ v: item, s: { indent: 1 } }, planned, actual, `=${sign > 0 ? `C${r + 1}-B${r + 1}` : `B${r + 1}-C${r + 1}`}`]]);
      });
      const last = s.r - 1;
      s.style(head, 1, { bold: true }).style(head, 2, { bold: true }).style(head, 3, { bold: true });
      s.rows[head][1] = `=SUM(${RANGE(1, first, 1, last)})`;
      s.rows[head][2] = `=SUM(${RANGE(2, first, 2, last)})`;
      s.rows[head][3] = `=SUM(${RANGE(3, first, 3, last)})`;
      subRows.push([name, head]);
    }
    const tot = s.row(
      [label === o.incomeLabel ? t('Total des revenus', 'Total income') : t('Total des dépenses', 'Total expenses'), ...[1, 2, 3].map((c) => `=${subRows.map(([, r]) => A(c, r)).join('+') || 0}`)].map((v) => ({ v, s: { bold: true, bg: s.soft, bt: STYLE.THICK } }))
    );
    s.blank();
    return { tot, subRows };
  };
  if (o.income) totals.income = block((o.incomeLabel = t('Revenus', 'Income')), o.income, 1);
  totals.expenses = block(t('Dépenses', 'Expenses'), o.expenses, -1);
  if (totals.income) {
    const r = s.row([t('Solde (revenus − dépenses)', 'Balance (income − expenses)'), ...[1, 2].map((c) => `=${A(c, totals.income.tot)}-${A(c, totals.expenses.tot)}`)].map((v) => ({ v, s: { bold: true, size: 12 } })));
    s.when({ range: RANGE(1, r, 2, r), type: 'lt', a: '0', style: { color: '#b91c1c' } }).when({ range: RANGE(1, r, 2, r), type: 'ge', a: '0', style: { color: '#15803d' } });
  }
  // Summary by section (chart data), to the right.
  const top = 3;
  s.rows[top] = s.rows[top] || [];
  const put = (r, c, v, st) => {
    while (s.rows.length <= r) s.rows.push([]);
    s.rows[r][c] = v;
    if (st) s.style(r, c, st);
  };
  put(top, 5, t('Répartition des dépenses', 'Expenses by category'), { bold: true, color: '#ffffff', bg: s.accent });
  put(top, 6, t('Prévu', 'Planned'), { bold: true, color: '#ffffff', bg: s.accent });
  totals.expenses.subRows.forEach(([name, r], i) => {
    put(top + 1 + i, 5, name, { bt: STYLE.LINE, bb: STYLE.LINE });
    put(top + 1 + i, 6, `=${A(1, r)}`, { bt: STYLE.LINE, bb: STYLE.LINE });
  });
  const lastSum = top + totals.expenses.subRows.length;
  s.chart('pie', RANGE(5, top, 6, lastSum), lastSum + 2, 5, { title: t('Dépenses prévues', 'Planned expenses'), w: 420, h: 300 });
  s.when({ range: `D1:D${s.r}`, type: 'lt', a: '0', style: { color: '#b91c1c' } });
  s.freezeAt(4, 0);
  s.setPrint({ orientation: 'portrait', fit: 'width' });
  return book([s]);
}

/** Monthly budget over 12 months: one row per item, one column per month, totals. */
export function monthlyBudget(t, o) {
  const s = new SheetBuilder(t('Budget annuel', 'Yearly budget'), { accent: o.accent || '#1d64c8' });
  const months = t('Janv.,Févr.,Mars,Avr.,Mai,Juin,Juil.,Août,Sept.,Oct.,Nov.,Déc.', 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec').split(',');
  const fmt = cur(t);
  s.widths([200, ...months.map(() => 82), 100]).formats([null, ...months.map(() => fmt), fmt]);
  s.title(o.title, 14, o.sub);
  s.blank();
  const section = (label, items) => {
    s.header([label, ...months, t('Total', 'Total')]);
    const first = s.r;
    for (const [item, amount] of items) {
      const r = s.r;
      s.table([[item, ...months.map(() => amount ?? ''), `=SUM(${RANGE(1, r, 12, r)})`]]);
    }
    const last = s.r - 1;
    return s.row([t('Total', 'Total'), ...months.map((_, i) => `=SUM(${RANGE(i + 1, first, i + 1, last)})`), `=SUM(${RANGE(13, first, 13, last)})`].map((v) => ({ v, s: { bold: true, bg: s.soft, bt: STYLE.THICK } })));
  };
  const inc = section(t('Revenus', 'Income'), o.income);
  s.blank();
  const exp = section(t('Dépenses', 'Expenses'), o.expenses);
  s.blank();
  const bal = s.row([t('Solde du mois', 'Monthly balance'), ...months.map((_, i) => `=${A(i + 1, inc)}-${A(i + 1, exp)}`), `=${A(13, inc)}-${A(13, exp)}`].map((v) => ({ v, s: { bold: true } })));
  s.row([t('Solde cumulé', 'Running balance'), ...months.map((_, i) => (i === 0 ? `=${A(1, bal)}` : `=${A(i, bal + 1)}+${A(i + 1, bal)}`))]);
  s.when({ range: RANGE(1, bal, 13, bal + 1), type: 'lt', a: '0', style: { color: '#b91c1c', bold: true } });
  s.freezeAt(3, 1);
  s.setPrint({ orientation: 'landscape', fit: 'width' });
  return book([s]);
}

/**
 * Business document (invoice, quote…): parties, lines with quantity × price, tax and totals.
 * o: { title, number, lines: [[desc, qty, price]], tax: 20, notes, extra: [[label, value]] }
 */
export function invoiceDoc(t, o) {
  const s = new SheetBuilder(o.sheet || o.title, { accent: o.accent || '#1d4e89' });
  const fmt = cur(t);
  s.widths([280, 70, 110, 70, 120]).formats([null, 'number', fmt, 'percent', fmt]);
  const r0 = s.row([{ v: t('[Votre entreprise]', '[Your company]'), s: { bold: true, size: 16, color: s.accent } }, '', '', { v: o.title.toUpperCase(), s: { bold: true, size: 18, color: s.accent, align: 'right' } }], null, 34);
  s.merge(r0, 3, r0, 4);
  s.row([t('[Adresse]', '[Address]'), '', '', { v: `${t('N°', 'No.')} ${o.number || '[0001]'}`, s: { align: 'right' } }]);
  s.merge(s.r - 1, 3, s.r - 1, 4);
  s.row([t('[Code postal, ville]', '[City, postcode]'), '', '', { v: `${t('Date :', 'Date:')} ${t('[jj/mm/aaaa]', '[dd/mm/yyyy]')}`, s: { align: 'right' } }]);
  s.merge(s.r - 1, 3, s.r - 1, 4);
  s.row([t('[Téléphone] · [e-mail]', '[Phone] · [email]'), '', '', o.extra?.[0] ? { v: o.extra[0], s: { align: 'right' } } : '']);
  s.merge(s.r - 1, 3, s.r - 1, 4);
  s.row([t('[SIRET] · [N° TVA]', '[Company no.] · [VAT no.]')]);
  s.blank();
  const rc = s.row(['', '', { v: o.toLabel || t('Client', 'Bill to'), s: { bold: true, color: s.accent } }]);
  s.merge(rc, 2, rc, 4);
  for (const line of [t('[Nom du client]', '[Client name]'), t('[Adresse]', '[Address]'), t('[Code postal, ville]', '[City, postcode]')]) {
    const r = s.row(['', '', line]);
    s.merge(r, 2, r, 4);
  }
  s.blank();
  const withTax = o.tax !== false;
  s.header([t('Désignation', 'Description'), t('Qté', 'Qty'), o.priceLabel || t('Prix unitaire HT', 'Unit price'), withTax ? t('TVA', 'Tax') : '', t('Total HT', 'Amount')]);
  const first = s.r;
  const lines = [...o.lines];
  while (lines.length < (o.rows || 8)) lines.push(['', '', '']);
  for (const [desc, qty, price, tax] of lines) {
    const r = s.r;
    s.table([[desc, qty, price, withTax ? tax ?? (desc ? (o.tax ?? 20) / 100 : '') : '', `=IF(B${r + 1}="","",B${r + 1}*C${r + 1})`]]);
  }
  const last = s.r - 1;
  s.blank();
  const lab = (v) => ({ v, s: { bold: true, align: 'right' } });
  const ht = s.row(['', '', '', lab(t('Total HT', 'Subtotal')), { v: `=SUM(${RANGE(4, first, 4, last)})`, s: { bold: true } }]);
  let ttc = ht;
  if (withTax) {
    const tva = s.row(['', '', '', lab(t('TVA', 'Tax')), `=SUMPRODUCT(${RANGE(3, first, 3, last)},${RANGE(4, first, 4, last)})`]);
    ttc = s.row(['', '', '', lab(t('Total TTC', 'Total')), { v: `=${A(4, ht)}+${A(4, tva)}`, s: { bold: true, size: 13, bg: s.soft, bt: STYLE.THICK } }]);
  }
  void ttc;
  s.blank();
  for (const n of o.notes || []) {
    const r = s.row([{ v: n, s: { italic: n.startsWith('['), color: '#555555', wrap: true } }]);
    s.merge(r, 0, r, 4);
  }
  s.setPrint({ orientation: 'portrait', fit: 'width', gridlines: false });
  return s;
}

/**
 * Tracker / list: a header, sample rows, optional empty rows, totals, status colours, filters-ready.
 * o: { title, sub, cols: [[header, width, format]], rows: [[…]], empty: n, formulas: { col: (r) => formula }, totals: [cols], status: col, sheet, accent }
 */
export function tracker(t, o) {
  const s = new SheetBuilder(o.sheet || t('Suivi', 'Tracker'), { accent: o.accent || '#1d64c8' });
  s.widths(o.cols.map((c) => c[1] || 120)).formats(o.cols.map((c) => c[2] || null));
  let head = 0;
  if (o.title) {
    s.title(o.title, Math.min(o.cols.length, 8), o.sub);
    s.blank();
    head = s.r;
  }
  for (const pre of o.before || []) pre(s);
  head = s.r;
  s.header(o.cols.map((c) => c[0]));
  const first = s.r;
  const rows = (o.rows || []).map((row, i) => {
    const r = first + i;
    return row.map((v, c) => (o.formulas?.[c] ? o.formulas[c](r) : v));
  });
  s.table(rows, { zebra: o.zebra !== false, width: o.cols.length });
  if (o.empty) s.empty(o.empty, o.cols.length, o.formulas || {}, { zebra: o.zebra !== false });
  const last = s.r - 1;
  if (o.totals?.length) s.total(o.totalLabel || t('Total', 'Total'), o.totals, first, last, { fn: o.totalFn });
  if (o.status != null) statusColors(s, RANGE(o.status, first, o.status, last), t);
  for (const rule of o.when?.(first, last) || []) s.when(rule);
  if (o.chart) s.chart(o.chart.type, o.chart.range(first, last, head), o.chart.at?.(first, last)?.[0] ?? head, o.chart.at?.(first, last)?.[1] ?? o.cols.length + 1, { title: o.chart.title, w: o.chart.w, h: o.chart.h });
  for (const after of o.after || []) after(s, first, last);
  s.freezeAt(head + 1, o.freezeCols || 0);
  s.setPrint({ orientation: o.landscape || o.cols.length > 6 ? 'landscape' : 'portrait', fit: 'width', repeatRows: head + 1 });
  return s;
}

export const one = (s) => book([s]);
export { book, day, A, RANGE, SheetBuilder, STYLE };
