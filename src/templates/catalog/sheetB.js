/** Spreadsheet templates (2/2): tracking, lists, finance, people. */
import { def } from '../define';
import { A, RANGE, SheetBuilder, STYLE, book, cur, day, one, tracker } from './sheetKit';

const S = (cat, id, title, desc, build) => def('sheet', cat, id, title, desc, build);
/** A one-sheet tracker template from a config function. */
const T = (cat, id, title, desc, cfg) => S(cat, id, title, desc, (t) => one(tracker(t, cfg(t))));
const dates = (n, step = 1, from = 0) => Array.from({ length: n }, (_, i) => day(from + i * step));
const TODO = (t) => t('À faire', 'To do');
const WIP = (t) => t('En cours', 'In progress');
const DONE = (t) => t('Terminé', 'Done');
const red = { bg: '#fee2e2', color: '#991b1b' };
const green = { bg: '#dcfce7', color: '#166534' };
const amber = { bg: '#fef3c7', color: '#92400e' };

// ---- Tracking ----

const TRACKING = [
  T('tracking', 'todo-list', ['Liste de tâches', 'To-do list'], ['Priorité, échéance, statut et retards en rouge.', 'Priority, due date, status, overdue in red.'], (t) => ({
    sheet: t('Tâches', 'Tasks'),
    title: t('Mes tâches', 'My tasks'),
    cols: [[t('Tâche', 'Task'), 300], [t('Priorité', 'Priority'), 90], [t('Échéance', 'Due'), 100, 'date'], [t('Statut', 'Status'), 110], [t('Notes', 'Notes'), 240]],
    rows: [
      [t('[Préparer la réunion]', '[Prepare the meeting]'), t('Haute', 'High'), day(1), WIP(t), ''],
      [t('[Répondre à …]', '[Reply to …]'), t('Moyenne', 'Medium'), day(3), TODO(t), ''],
      [t('[Commander …]', '[Order …]'), t('Basse', 'Low'), day(-2), TODO(t), ''],
      [t('[Envoyer …]', '[Send …]'), t('Haute', 'High'), day(-4), DONE(t), ''],
    ],
    empty: 16,
    status: 3,
    when: (f, l) => [
      { range: RANGE(1, f, 1, l), type: 'eq', a: t('Haute', 'High'), style: { color: '#b91c1c', bold: true } },
      { range: RANGE(2, f, 2, l), type: 'formula', a: `=AND(C${f + 1}<>"",C${f + 1}<TODAY(),D${f + 1}<>"${DONE(t)}")`, style: red },
      { range: RANGE(0, f, 0, l), type: 'formula', a: `=D${f + 1}="${DONE(t)}"`, style: { color: '#9ca3af', strike: true } },
    ],
  })),
  T('tracking', 'project-tasks', ['Suivi de projet', 'Project task tracker'], ['Tâches, responsables, charge, avancement par statut.', 'Tasks, owners, effort and progress by status.'], (t) => ({
    sheet: t('Tâches', 'Tasks'),
    title: t('Projet [Nom] — suivi des tâches', '[Project] — task tracker'),
    cols: [['#', 40, 'integer'], [t('Tâche', 'Task'), 260], [t('Lot', 'Workstream'), 110], [t('Responsable', 'Owner'), 110], [t('Début', 'Start'), 95, 'date'], [t('Échéance', 'Due'), 95, 'date'], [t('Charge (j)', 'Effort (d)'), 80, 'number'], [t('Avancement', 'Progress'), 90, 'percent'], [t('Statut', 'Status'), 110]],
    rows: [
      [1, t('[Tâche]', '[Task]'), 'A', '[…]', day(0), day(5), 3, 1, DONE(t)],
      [2, t('[Tâche]', '[Task]'), 'A', '[…]', day(3), day(12), 5, 0.6, WIP(t)],
      [3, t('[Tâche]', '[Task]'), 'B', '[…]', day(7), day(20), 8, 0.2, WIP(t)],
      [4, t('[Tâche]', '[Task]'), 'B', '[…]', day(14), day(25), 4, 0, TODO(t)],
      [5, t('[Tâche]', '[Task]'), 'C', '[…]', day(10), day(15), 2, 0, t('Bloqué', 'Blocked')],
    ],
    empty: 15,
    totals: [6],
    status: 8,
    when: (f, l) => [{ range: RANGE(7, f, 7, l), type: 'ge', a: '1', style: green }],
    after: [
      (s, f, l) => {
        s.blank();
        s.header(['', t('Statut', 'Status'), t('Tâches', 'Tasks')]);
        s.style(s.r - 1, 0, { bg: null, bt: null, bb: null, bl: null, br: null });
        const st = [TODO(t), WIP(t), t('Bloqué', 'Blocked'), DONE(t)];
        const { first, last } = s.table(st.map((x) => ['', x, `=COUNTIF($I$${f + 1}:$I$${l + 1},"${x}")`]));
        for (let r = first; r <= last; r += 1) s.styles[r][0] = undefined;
        s.chart('pie', RANGE(1, first - 1, 2, last), first - 1, 4, { title: t('Tâches par statut', 'Tasks by status'), w: 380, h: 240 });
      },
    ],
  })),
  T('tracking', 'habit-tracker', ['Suivi d’habitudes', 'Habit tracker'], ['Cochez chaque jour (x) : taux de réussite par habitude.', 'Tick each day (x): success rate per habit.'], (t) => ({
    sheet: t('Habitudes', 'Habits'),
    title: t('Mes habitudes — [mois]', 'My habits — [month]'),
    cols: [[t('Habitude', 'Habit'), 170], ...Array.from({ length: 31 }, (_, i) => [String(i + 1), 24]), [t('Réussite', 'Rate'), 70, 'percent']],
    rows: [t('Boire 1,5 L d’eau', 'Drink 1.5 L of water'), t('30 min de marche', '30-minute walk'), t('Lire 20 pages', 'Read 20 pages'), t('Pas d’écran après 22 h', 'No screens after 10 pm'), t('Méditer', 'Meditate')].map((h, k) => [h, ...Array.from({ length: 31 }, (_, d) => (d < 9 && (d + k) % 3 ? 'x' : '')), '']),
    empty: 3,
    formulas: { 32: (r) => `=IF(A${r + 1}="","",COUNTIF(B${r + 1}:AF${r + 1},"x")/31)` },
    zebra: false,
    freezeCols: 1,
    when: (f, l) => [{ range: RANGE(1, f, 31, l), type: 'eq', a: 'x', style: { bg: '#86efac', color: '#14532d', align: 'center' } }],
  })),
  T('tracking', 'weight-tracker', ['Suivi du poids', 'Weight tracker'], ['Pesées hebdomadaires, écart à l’objectif et courbe.', 'Weekly weigh-ins, gap to goal and a chart.'], (t) => ({
    sheet: t('Poids', 'Weight'),
    title: t('Suivi du poids', 'Weight tracker'),
    before: [(s) => {
      s.rows[1] = [t('Objectif (kg)', 'Goal (kg)'), '72'];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', bold: true }];
    }],
    cols: [[t('Date', 'Date'), 100, 'date'], [t('Poids (kg)', 'Weight (kg)'), 100, 'number'], [t('Variation', 'Change'), 90, 'number'], [t('Reste à perdre', 'To goal'), 110, 'number'], [t('Notes', 'Notes'), 220]],
    rows: dates(8, 7).map((d, i) => [d, [80.2, 79.6, 79.1, 79.3, 78.4, 77.9, 77.6, 77]['01234567'.indexOf(String(i))], '', '', '']),
    empty: 20,
    formulas: { 2: (r) => `=IF(OR(B${r + 1}="",NOT(ISNUMBER(B${r}))),"",B${r + 1}-B${r})`, 3: (r) => `=IF(B${r + 1}="","",B${r + 1}-$B$2)` },
    when: (f, l) => [{ range: RANGE(2, f, 2, l), type: 'lt', a: '0', style: { color: '#15803d' } }, { range: RANGE(2, f, 2, l), type: 'gt', a: '0', style: { color: '#b91c1c' } }],
    chart: { type: 'line', title: t('Évolution du poids', 'Weight over time'), range: (f, l) => RANGE(0, f - 1, 1, l), w: 480, h: 280 },
  })),
  T('tracking', 'workout-log', ['Carnet d’entraînement', 'Workout log'], ['Exercices, séries, répétitions, charges et volume.', 'Exercises, sets, reps, weights and volume.'], (t) => ({
    sheet: t('Séances', 'Workouts'),
    title: t('Carnet d’entraînement', 'Workout log'),
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Exercice', 'Exercise'), 180], [t('Séries', 'Sets'), 70, 'integer'], [t('Répétitions', 'Reps'), 90, 'integer'], [t('Charge (kg)', 'Weight (kg)'), 90, 'number'], [t('Volume (kg)', 'Volume (kg)'), 100, 'integer'], [t('Ressenti', 'Feeling'), 160]],
    rows: [[day(0), t('Squat', 'Squat'), 4, 8, 60], [day(0), t('Développé couché', 'Bench press'), 4, 8, 45], [day(2), t('Soulevé de terre', 'Deadlift'), 3, 5, 80], [day(2), t('Tractions', 'Pull-ups'), 3, 8, 0]].map((x) => [...x, '', '']),
    empty: 25,
    formulas: { 5: (r) => `=IF(C${r + 1}="","",C${r + 1}*D${r + 1}*E${r + 1})` },
    totals: [5],
  })),
  T('tracking', 'reading-log', ['Journal de lecture', 'Reading log'], ['Livres lus, dates, pages et note.', 'Books read, dates, pages and rating.'], (t) => ({
    sheet: t('Lectures', 'Books'),
    title: t('Mes lectures [année]', 'My reading [year]'),
    cols: [[t('Titre', 'Title'), 220], [t('Auteur', 'Author'), 150], [t('Genre', 'Genre'), 110], [t('Début', 'Started'), 95, 'date'], [t('Fin', 'Finished'), 95, 'date'], [t('Pages', 'Pages'), 70, 'integer'], [t('Note /5', 'Rating /5'), 70, 'integer'], [t('Avis', 'Thoughts'), 220]],
    rows: [[t('[Titre]', '[Title]'), '[…]', t('Roman', 'Novel'), day(-30), day(-18), 320, 4, ''], [t('[Titre]', '[Title]'), '[…]', t('Essai', 'Non-fiction'), day(-15), day(-2), 240, 5, '']],
    empty: 20,
    totals: [5],
    when: (f, l) => [{ range: RANGE(6, f, 6, l), type: 'ge', a: '5', style: { color: '#b45309', bold: true } }],
  })),
  T('tracking', 'expense-tracker', ['Suivi des dépenses', 'Expense tracker'], ['Chaque dépense par catégorie, total par catégorie et graphique.', 'Each expense by category, totals per category and a chart.'], (t) => {
    const cats = [t('Courses', 'Groceries'), t('Logement', 'Housing'), t('Transport', 'Transport'), t('Loisirs', 'Leisure'), t('Santé', 'Health'), t('Divers', 'Other')];
    return {
      sheet: t('Dépenses', 'Expenses'),
      title: t('Mes dépenses — [mois]', 'My spending — [month]'),
      cols: [[t('Date', 'Date'), 95, 'date'], [t('Description', 'Description'), 220], [t('Catégorie', 'Category'), 120], [t('Montant', 'Amount'), 100, cur(t)], [t('Moyen de paiement', 'Paid by'), 130]],
      rows: [[day(0), t('[Supermarché]', '[Supermarket]'), cats[0], 64.2, t('Carte', 'Card')], [day(1), t('[Essence]', '[Fuel]'), cats[2], 55, t('Carte', 'Card')], [day(2), t('[Cinéma]', '[Cinema]'), cats[3], 22, t('Carte', 'Card')], [day(3), t('[Pharmacie]', '[Pharmacy]'), cats[4], 12.8, t('Espèces', 'Cash')], [day(4), t('[Loyer]', '[Rent]'), cats[1], 750, t('Virement', 'Transfer')]],
      empty: 30,
      totals: [3],
      after: [
        (s, f, l) => {
          const top = 3;
          const put = (r, c, v, st) => {
            while (s.rows.length <= r) s.row([]);
            s.rows[r][c] = v;
            s.style(r, c, st);
          };
          put(top - 1, 6, t('Catégorie', 'Category'), { bold: true, color: '#ffffff', bg: s.accent });
          put(top - 1, 7, t('Total', 'Total'), { bold: true, color: '#ffffff', bg: s.accent });
          cats.forEach((c, i) => {
            put(top + i, 6, c, { bt: STYLE.LINE, bb: STYLE.LINE });
            put(top + i, 7, `=SUMIF($C$${f + 1}:$C$${l + 1},G${top + i + 1},$D$${f + 1}:$D$${l + 1})`, { fmt: cur(t), bt: STYLE.LINE, bb: STYLE.LINE });
          });
          s.widths({ 6: 120, 7: 100 });
          s.chart('pie', RANGE(6, top - 1, 7, top + cats.length - 1), top + cats.length + 1, 6, { title: t('Par catégorie', 'By category'), w: 380, h: 260 });
        },
      ],
    };
  }),
  T('tracking', 'time-tracking', ['Suivi du temps passé', 'Time tracking'], ['Heures par client ou projet, facturable ou non.', 'Hours per client or project, billable or not.'], (t) => ({
    sheet: t('Temps', 'Time'),
    title: t('Temps passé — [mois]', 'Time log — [month]'),
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Client / projet', 'Client / project'), 160], [t('Tâche', 'Task'), 220], [t('Début', 'Start'), 70, 'time'], [t('Fin', 'End'), 70, 'time'], [t('Heures', 'Hours'), 70, 'number'], [t('Facturable', 'Billable'), 80], [t('Montant', 'Amount'), 100, cur(t)]],
    before: [(s) => {
      s.rows[1] = [t('Taux horaire', 'Hourly rate'), '60'];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', bold: true, fmt: cur(t) }];
    }],
    rows: [[day(0), t('[Client A]', '[Client A]'), '[…]', '09:00', '12:30', '', t('Oui', 'Yes'), ''], [day(0), t('[Interne]', '[Internal]'), '[…]', '14:00', '15:00', '', t('Non', 'No'), ''], [day(1), t('[Client B]', '[Client B]'), '[…]', '10:00', '17:00', '', t('Oui', 'Yes'), '']],
    empty: 25,
    formulas: { 5: (r) => `=IF(OR(D${r + 1}="",E${r + 1}=""),"",ROUND((E${r + 1}-D${r + 1})*24,2))`, 7: (r) => `=IF(AND(F${r + 1}<>"",G${r + 1}="${t('Oui', 'Yes')}"),F${r + 1}*$B$2,"")` },
    totals: [5, 7],
  })),
  T('tracking', 'bug-tracker', ['Suivi des anomalies', 'Bug tracker'], ['Anomalies, gravité, version, assignation et statut.', 'Bugs, severity, version, assignee and status.'], (t) => ({
    sheet: t('Anomalies', 'Bugs'),
    title: t('Anomalies — [Produit]', 'Bugs — [Product]'),
    cols: [['ID', 60], [t('Titre', 'Title'), 260], [t('Gravité', 'Severity'), 90], [t('Version', 'Version'), 80], [t('Signalé le', 'Reported'), 95, 'date'], [t('Assigné à', 'Assignee'), 110], [t('Statut', 'Status'), 110], [t('Résolu le', 'Fixed on'), 95, 'date'], [t('Délai (j)', 'Days open'), 80, 'integer']],
    rows: [['B-001', t('[Description courte]', '[Short description]'), t('Critique', 'Critical'), '1.2', day(-10), '[…]', DONE(t), day(-8), ''], ['B-002', t('[Description courte]', '[Short description]'), t('Majeure', 'Major'), '1.2', day(-6), '[…]', WIP(t), '', ''], ['B-003', t('[Description courte]', '[Short description]'), t('Mineure', 'Minor'), '1.3', day(-2), '[…]', TODO(t), '', '']],
    empty: 20,
    formulas: { 8: (r) => `=IF(E${r + 1}="","",IF(H${r + 1}="",TODAY(),H${r + 1})-E${r + 1})` },
    status: 6,
    when: (f, l) => [{ range: RANGE(2, f, 2, l), type: 'eq', a: t('Critique', 'Critical'), style: { bg: '#b91c1c', color: '#ffffff', bold: true } }, { range: RANGE(2, f, 2, l), type: 'eq', a: t('Majeure', 'Major'), style: amber }],
  })),
  T('tracking', 'risk-register', ['Registre des risques', 'Risk register'], ['Probabilité × impact = criticité, plan de réponse.', 'Likelihood × impact = score, response plan.'], (t) => ({
    sheet: t('Risques', 'Risks'),
    title: t('Registre des risques — [Projet]', 'Risk register — [Project]'),
    sub: t('Probabilité et impact de 1 (faible) à 5 (fort).', 'Likelihood and impact from 1 (low) to 5 (high).'),
    cols: [['ID', 50], [t('Risque', 'Risk'), 260], [t('Catégorie', 'Category'), 110], [t('Probabilité', 'Likelihood'), 85, 'integer'], [t('Impact', 'Impact'), 70, 'integer'], [t('Criticité', 'Score'), 75, 'integer'], [t('Réponse', 'Response'), 240], [t('Responsable', 'Owner'), 110], [t('Statut', 'Status'), 100]],
    rows: [['R1', t('[Retard d’un fournisseur]', '[Supplier delay]'), t('Planning', 'Schedule'), 3, 4, '', t('[Fournisseur de secours]', '[Backup supplier]'), '[…]', t('Ouvert', 'Open')], ['R2', t('[Départ d’une personne clé]', '[Key person leaves]'), t('Équipe', 'People'), 2, 5, '', t('[Documentation, binôme]', '[Documentation, deputy]'), '[…]', t('Ouvert', 'Open')], ['R3', t('[Dépassement de budget]', '[Budget overrun]'), t('Finances', 'Finance'), 3, 3, '', t('[Revue mensuelle]', '[Monthly review]'), '[…]', t('Ouvert', 'Open')]],
    empty: 12,
    formulas: { 5: (r) => `=IF(OR(D${r + 1}="",E${r + 1}=""),"",D${r + 1}*E${r + 1})` },
    when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'ge', a: '15', style: { bg: '#dc2626', color: '#ffffff', bold: true } }, { range: RANGE(5, f, 5, l), type: 'between', a: '8', b: '14', style: amber }, { range: RANGE(5, f, 5, l), type: 'between', a: '1', b: '7', style: green }],
  })),
  T('tracking', 'mileage-log', ['Indemnités kilométriques', 'Mileage log'], ['Trajets professionnels, kilomètres et indemnités.', 'Business trips, miles and allowance.'], (t) => ({
    sheet: t('Trajets', 'Trips'),
    title: t('Frais kilométriques — [année]', 'Mileage log — [year]'),
    before: [(s) => {
      s.rows[1] = [t('Barème (€/km)', 'Rate per mile'), '0.603'];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', bold: true, fmt: cur(t), dec: 3 }];
    }],
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Départ', 'From'), 140], [t('Arrivée', 'To'), 140], [t('Motif', 'Purpose'), 200], [t('Km', 'Miles'), 70, 'number'], [t('Aller-retour', 'Return trip'), 90], [t('Indemnité', 'Allowance'), 100, cur(t)]],
    rows: [[day(0), t('[Bureau]', '[Office]'), t('[Client A]', '[Client A]'), t('[Rendez-vous]', '[Meeting]'), 42, t('Oui', 'Yes'), ''], [day(3), t('[Bureau]', '[Office]'), t('[Salon]', '[Trade fair]'), '[…]', 120, t('Oui', 'Yes'), '']],
    empty: 25,
    formulas: { 6: (r) => `=IF(E${r + 1}="","",E${r + 1}*IF(F${r + 1}="${t('Oui', 'Yes')}",2,1)*$B$2)` },
    totals: [4, 6],
  })),
  T('tracking', 'okr', ['Objectifs et résultats clés', 'OKRs and goals'], ['Objectifs, résultats clés, cible, réalisé et score.', 'Objectives, key results, target, actual and score.'], (t) => ({
    sheet: 'OKR',
    title: t('Objectifs du trimestre [T1 2026]', 'Goals for [Q1 2026]'),
    cols: [[t('Objectif', 'Objective'), 220], [t('Résultat clé', 'Key result'), 260], [t('Départ', 'Start'), 80, 'number'], [t('Cible', 'Target'), 80, 'number'], [t('Actuel', 'Current'), 80, 'number'], [t('Score', 'Score'), 80, 'percent'], [t('Responsable', 'Owner'), 110]],
    rows: [[t('[Objectif 1]', '[Objective 1]'), t('[Atteindre … clients]', '[Reach … customers]'), 100, 200, 150], [t('[Objectif 1]', '[Objective 1]'), t('[Note de satisfaction ≥ …]', '[Satisfaction ≥ …]'), 7, 9, 8.2], [t('[Objectif 2]', '[Objective 2]'), t('[Réduire le délai à … jours]', '[Cut lead time to … days]'), 10, 5, 8]].map((x) => [...x, '', '[…]']),
    empty: 8,
    formulas: { 5: (r) => `=IF(OR(C${r + 1}="",D${r + 1}="",E${r + 1}="",D${r + 1}=C${r + 1}),"",MAX(0,MIN(1,(E${r + 1}-C${r + 1})/(D${r + 1}-C${r + 1}))))` },
    when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'ge', a: '0.7', style: green }, { range: RANGE(5, f, 5, l), type: 'between', a: '0.4', b: '0.6999', style: amber }, { range: RANGE(5, f, 5, l), type: 'lt', a: '0.4', style: red }],
  })),
  T('tracking', 'job-applications', ['Suivi des candidatures', 'Job applications'], ['Entreprises, postes, relances et réponses.', 'Companies, roles, follow-ups and replies.'], (t) => ({
    sheet: t('Candidatures', 'Applications'),
    title: t('Mes candidatures', 'My job applications'),
    cols: [[t('Entreprise', 'Company'), 160], [t('Poste', 'Role'), 180], [t('Source', 'Source'), 110], [t('Envoyée le', 'Applied'), 95, 'date'], [t('Relance le', 'Follow up'), 95, 'date'], [t('Statut', 'Status'), 120], [t('Contact', 'Contact'), 150], [t('Notes', 'Notes'), 200]],
    rows: [[t('[Entreprise]', '[Company]'), t('[Poste]', '[Role]'), t('Site d’offres', 'Job board'), day(-12), '', t('Entretien', 'Interview'), '', ''], [t('[Entreprise]', '[Company]'), t('[Poste]', '[Role]'), t('Réseau', 'Network'), day(-5), '', t('Envoyée', 'Sent'), '', ''], [t('[Entreprise]', '[Company]'), t('[Poste]', '[Role]'), t('Spontanée', 'Speculative'), day(-20), '', t('Refus', 'Rejected'), '', '']],
    empty: 20,
    formulas: { 4: (r) => `=IF(D${r + 1}="","",D${r + 1}+10)` },
    when: (f, l) => [
      { range: RANGE(5, f, 5, l), type: 'eq', a: t('Entretien', 'Interview'), style: green },
      { range: RANGE(5, f, 5, l), type: 'eq', a: t('Refus', 'Rejected'), style: { color: '#9ca3af' } },
      { range: RANGE(4, f, 4, l), type: 'formula', a: `=AND(E${f + 1}<>"",E${f + 1}<=TODAY(),F${f + 1}="${t('Envoyée', 'Sent')}")`, style: amber },
    ],
  })),
  T('tracking', 'sleep-tracker', ['Suivi du sommeil', 'Sleep tracker'], ['Coucher, lever, durée et qualité.', 'Bedtime, wake time, duration and quality.'], (t) => ({
    sheet: t('Sommeil', 'Sleep'),
    title: t('Mon sommeil', 'My sleep'),
    cols: [[t('Nuit du', 'Night of'), 100, 'date'], [t('Coucher', 'Bedtime'), 80, 'time'], [t('Lever', 'Wake'), 80, 'time'], [t('Durée (h)', 'Hours'), 80, 'number'], [t('Qualité /5', 'Quality /5'), 80, 'integer'], [t('Notes', 'Notes'), 220]],
    rows: dates(7).map((d, i) => [d, ['23:00', '23:30', '00:15', '22:45', '23:10', '01:00', '23:20'][i], ['07:00', '06:45', '07:10', '06:50', '07:00', '09:30', '07:15'][i], '', [4, 3, 2, 5, 4, 3, 4][i], '']),
    empty: 24,
    formulas: { 3: (r) => `=IF(OR(B${r + 1}="",C${r + 1}=""),"",ROUND(MOD(C${r + 1}-B${r + 1},1)*24,1))` },
    totals: [3, 4],
    totalFn: 'AVERAGE',
    totalLabel: t('Moyenne', 'Average'),
    when: (f, l) => [{ range: RANGE(3, f, 3, l), type: 'lt', a: '7', style: amber }],
    chart: { type: 'bar', title: t('Heures de sommeil', 'Hours of sleep'), range: (f) => RANGE(3, f - 1, 3, f + 6), w: 420, h: 240 },
  })),
  T('tracking', 'blood-pressure', ['Suivi de tension artérielle', 'Blood pressure log'], ['Mesures matin et soir, valeurs hautes signalées.', 'Morning and evening readings, high values flagged.'], (t) => ({
    sheet: t('Tension', 'BP'),
    title: t('Suivi de tension artérielle', 'Blood pressure log'),
    sub: t('Ce tableau ne remplace pas un avis médical.', 'This sheet does not replace medical advice.'),
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Moment', 'Time'), 80], [t('Systolique', 'Systolic'), 85, 'integer'], [t('Diastolique', 'Diastolic'), 85, 'integer'], [t('Pouls', 'Pulse'), 70, 'integer'], [t('Notes', 'Notes'), 220]],
    rows: [[day(0), t('Matin', 'AM'), 128, 82, 68, ''], [day(0), t('Soir', 'PM'), 135, 86, 72, ''], [day(1), t('Matin', 'AM'), 142, 91, 75, '']],
    empty: 25,
    when: (f, l) => [{ range: RANGE(2, f, 2, l), type: 'ge', a: '140', style: red }, { range: RANGE(3, f, 3, l), type: 'ge', a: '90', style: red }],
  })),
  T('tracking', 'car-maintenance', ['Entretien du véhicule', 'Car maintenance log'], ['Révisions, réparations, kilométrage et coûts.', 'Services, repairs, mileage and costs.'], (t) => ({
    sheet: t('Entretien', 'Maintenance'),
    title: t('Entretien — [véhicule, immatriculation]', 'Maintenance — [vehicle, registration]'),
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Kilométrage', 'Mileage'), 100, 'integer'], [t('Intervention', 'Work done'), 240], [t('Garage', 'Garage'), 150], [t('Coût', 'Cost'), 100, cur(t)], [t('Prochaine échéance', 'Next due'), 130]],
    rows: [[day(-200), 45200, t('Révision, vidange', 'Service, oil change'), '[…]', 220, t('à 60 000 km', 'at 60,000')], [day(-90), 51800, t('Pneus avant', 'Front tyres'), '[…]', 260, ''], [day(-20), 54100, t('Contrôle technique', 'MOT / inspection'), '[…]', 78, day(710)]],
    empty: 15,
    totals: [4],
  })),
  T('tracking', 'subscriptions', ['Abonnements', 'Subscriptions'], ['Tous les abonnements, coût mensuel et annuel.', 'All subscriptions, monthly and yearly cost.'], (t) => ({
    sheet: t('Abonnements', 'Subscriptions'),
    title: t('Mes abonnements', 'My subscriptions'),
    cols: [[t('Service', 'Service'), 180], [t('Catégorie', 'Category'), 120], [t('Montant', 'Amount'), 90, cur(t)], [t('Périodicité', 'Billing'), 100], [t('Coût mensuel', 'Per month'), 100, cur(t)], [t('Coût annuel', 'Per year'), 100, cur(t)], [t('Renouvellement', 'Renews'), 110, 'date'], [t('À garder ?', 'Keep?'), 90]],
    rows: [[t('[Téléphone]', '[Phone]'), t('Télécom', 'Telecom'), 15, t('Mensuel', 'Monthly')], [t('[Internet]', '[Broadband]'), t('Télécom', 'Telecom'), 30, t('Mensuel', 'Monthly')], [t('[Vidéo à la demande]', '[Streaming]'), t('Loisirs', 'Leisure'), 13.49, t('Mensuel', 'Monthly')], [t('[Assurance]', '[Insurance]'), t('Assurance', 'Insurance'), 240, t('Annuel', 'Yearly')], [t('[Salle de sport]', '[Gym]'), t('Sport', 'Sport'), 35, t('Mensuel', 'Monthly')]].map((x) => [...x, '', '', day(30), t('Oui', 'Yes')]),
    empty: 10,
    formulas: { 4: (r) => `=IF(C${r + 1}="","",IF(D${r + 1}="${t('Annuel', 'Yearly')}",C${r + 1}/12,C${r + 1}))`, 5: (r) => `=IF(E${r + 1}="","",E${r + 1}*12)` },
    totals: [4, 5],
    when: (f, l) => [{ range: RANGE(7, f, 7, l), type: 'eq', a: t('Non', 'No'), style: red }],
  })),
  T('tracking', 'savings-goal', ['Objectif d’épargne', 'Savings goal'], ['Versements, cumul et progression vers l’objectif.', 'Deposits, running total and progress to the goal.'], (t) => ({
    sheet: t('Épargne', 'Savings'),
    title: t('Objectif : [projet]', 'Goal: [project]'),
    before: [(s) => {
      s.rows[1] = [t('Objectif', 'Goal'), '5000', t('Atteint', 'Reached'), ''];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', bold: true, fmt: cur(t) }, { bold: true }, { fmt: 'percent', bold: true, size: 14 }];
    }],
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Versement', 'Deposit'), 100, cur(t)], [t('Cumul', 'Total saved'), 110, cur(t)], [t('Progression', 'Progress'), 100, 'percent'], [t('Note', 'Note'), 200]],
    rows: dates(6, 30).map((d) => [d, 300, '', '', '']),
    empty: 18,
    formulas: { 2: (r) => `=IF(B${r + 1}="","",SUM($B$4:B${r + 1}))`, 3: (r) => `=IF(C${r + 1}="","",C${r + 1}/$B$2)` },
    after: [(s, f, l) => { s.rows[1][3] = `=SUM(B${f + 1}:B${l + 1})/B2`; }],
    when: (f, l) => [{ range: RANGE(3, f, 3, l), type: 'ge', a: '1', style: green }],
  })),
  T('tracking', 'meter-readings', ['Relevés de compteurs', 'Meter readings'], ['Eau, électricité, gaz : consommation entre relevés.', 'Water, power, gas: usage between readings.'], (t) => ({
    sheet: t('Relevés', 'Readings'),
    title: t('Relevés de compteurs', 'Meter readings'),
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Électricité (kWh)', 'Electricity (kWh)'), 120, 'integer'], [t('Conso.', 'Used'), 80, 'integer'], [t('Eau (m³)', 'Water (m³)'), 100, 'number'], [t('Conso.', 'Used'), 80, 'number'], [t('Gaz (m³)', 'Gas (m³)'), 100, 'number'], [t('Conso.', 'Used'), 80, 'number']],
    rows: dates(4, 30).map((d, i) => [d, 12000 + i * 310, '', 410 + i * 9.5, '', 2300 + i * 85, '']),
    empty: 20,
    formulas: { 2: (r) => `=IF(OR(B${r + 1}="",NOT(ISNUMBER(B${r}))),"",B${r + 1}-B${r})`, 4: (r) => `=IF(OR(D${r + 1}="",NOT(ISNUMBER(D${r}))),"",D${r + 1}-D${r})`, 6: (r) => `=IF(OR(F${r + 1}="",NOT(ISNUMBER(F${r}))),"",F${r + 1}-F${r})` },
  })),
  T('tracking', 'attendance', ['Feuille de présence', 'Attendance sheet'], ['Présences par séance, taux par personne.', 'Attendance per session, rate per person.'], (t) => ({
    sheet: t('Présences', 'Attendance'),
    title: t('Présences — [groupe, activité]', 'Attendance — [group, activity]'),
    sub: t('P = présent, A = absent, E = excusé', 'P = present, A = absent, E = excused'),
    cols: [[t('Nom', 'Name'), 170], ...dates(12, 7).map((d) => [d.slice(8, 10) + '/' + d.slice(5, 7), 46]), [t('Présence', 'Rate'), 80, 'percent']],
    rows: ['[…]', '[…]', '[…]', '[…]', '[…]', '[…]', '[…]', '[…]'].map((n, k) => [n, ...Array.from({ length: 12 }, (_, i) => (i < 5 ? ((i + k) % 5 === 0 ? 'A' : 'P') : '')), '']),
    empty: 6,
    formulas: { 13: (r) => `=IF(COUNTA(B${r + 1}:M${r + 1})=0,"",COUNTIF(B${r + 1}:M${r + 1},"P")/COUNTA(B${r + 1}:M${r + 1}))` },
    zebra: false,
    freezeCols: 1,
    when: (f, l) => [{ range: RANGE(1, f, 12, l), type: 'eq', a: 'P', style: green }, { range: RANGE(1, f, 12, l), type: 'eq', a: 'A', style: red }, { range: RANGE(1, f, 12, l), type: 'eq', a: 'E', style: amber }],
  })),
];

// ---- Lists ----

const LISTS = [
  T('lists', 'inventory', ['Inventaire de stock', 'Stock inventory'], ['Quantités, valeur du stock et alertes de réapprovisionnement.', 'Quantities, stock value and reorder alerts.'], (t) => ({
    sheet: t('Stock', 'Stock'),
    title: t('Inventaire', 'Inventory'),
    cols: [[t('Référence', 'SKU'), 90], [t('Article', 'Item'), 220], [t('Catégorie', 'Category'), 120], [t('Emplacement', 'Location'), 100], [t('Quantité', 'Qty'), 80, 'integer'], [t('Seuil mini', 'Reorder at'), 80, 'integer'], [t('Prix unitaire', 'Unit cost'), 100, cur(t)], [t('Valeur', 'Value'), 110, cur(t)], [t('À commander', 'Reorder'), 100]],
    rows: [['A-001', t('[Article]', '[Item]'), '[…]', 'R1-A', 42, 10, 3.5], ['A-002', t('[Article]', '[Item]'), '[…]', 'R1-B', 6, 10, 12], ['B-001', t('[Article]', '[Item]'), '[…]', 'R2-A', 120, 50, 0.8], ['B-002', t('[Article]', '[Item]'), '[…]', 'R2-C', 0, 5, 45]].map((x) => [...x, '', '']),
    empty: 20,
    formulas: { 7: (r) => `=IF(E${r + 1}="","",E${r + 1}*G${r + 1})`, 8: (r) => `=IF(E${r + 1}="","",IF(E${r + 1}<=F${r + 1},"${t('Oui', 'Yes')}",""))` },
    totals: [4, 7],
    when: (f, l) => [{ range: RANGE(8, f, 8, l), type: 'eq', a: t('Oui', 'Yes'), style: red }, { range: RANGE(4, f, 4, l), type: 'formula', a: `=AND(E${f + 1}<>"",E${f + 1}<=F${f + 1})`, style: red }],
  })),
  T('lists', 'contacts', ['Carnet d’adresses', 'Contact list'], ['Nom, organisation, téléphone, e-mail, adresse.', 'Name, organisation, phone, email and address.'], (t) => ({
    sheet: t('Contacts', 'Contacts'),
    title: t('Contacts', 'Contacts'),
    cols: [[t('Nom', 'Last name'), 130], [t('Prénom', 'First name'), 110], [t('Organisation', 'Organisation'), 150], [t('Fonction', 'Role'), 130], [t('Téléphone', 'Phone'), 120, 'text'], [t('E-mail', 'Email'), 200], [t('Adresse', 'Address'), 220], [t('Notes', 'Notes'), 180]],
    rows: [[t('[Nom]', '[Surname]'), t('[Prénom]', '[First]'), '[…]', '[…]', '06 00 00 00 00', 'prenom.nom@exemple.org', '[…]', '']],
    empty: 30,
  })),
  T('lists', 'guest-list', ['Liste des invités', 'Guest list'], ['Invitations, réponses, nombre de personnes, régimes.', 'Invitations, replies, head count, dietary needs.'], (t) => ({
    sheet: t('Invités', 'Guests'),
    title: t('Liste des invités — [événement]', 'Guest list — [event]'),
    cols: [[t('Nom', 'Name'), 180], [t('Groupe', 'Group'), 110], [t('Adultes', 'Adults'), 70, 'integer'], [t('Enfants', 'Children'), 70, 'integer'], [t('Invitation envoyée', 'Invited'), 100], [t('Réponse', 'Reply'), 90], [t('Régime', 'Diet'), 120], [t('Table', 'Table'), 60]],
    rows: [[t('[Famille …]', '[The … family]'), t('Famille', 'Family'), 2, 2, t('Oui', 'Yes'), t('Oui', 'Yes'), '', '1'], ['[…]', t('Amis', 'Friends'), 2, 0, t('Oui', 'Yes'), t('Non', 'No'), '', ''], ['[…]', t('Collègues', 'Colleagues'), 1, 0, t('Oui', 'Yes'), '', t('Végétarien', 'Vegetarian'), '']],
    empty: 40,
    totals: [2, 3],
    when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'eq', a: t('Oui', 'Yes'), style: green }, { range: RANGE(5, f, 5, l), type: 'eq', a: t('Non', 'No'), style: red }],
    after: [(s, f, l) => {
      s.blank();
      s.kv(t('Personnes confirmées', 'Confirmed guests'), `=SUMIF(F${f + 1}:F${l + 1},"${t('Oui', 'Yes')}",C${f + 1}:C${l + 1})+SUMIF(F${f + 1}:F${l + 1},"${t('Oui', 'Yes')}",D${f + 1}:D${l + 1})`, { bold: true });
    }],
  })),
  T('lists', 'packing-list', ['Liste de bagages', 'Packing list'], ['Tout ce qu’il faut emporter, coché au fur et à mesure.', 'Everything to pack, ticked as you go.'], (t) => {
    const items = [
      [t('Documents', 'Documents'), [t('Carte d’identité / passeport', 'ID / passport'), t('Billets', 'Tickets'), t('Assurance', 'Insurance'), t('Permis de conduire', 'Driving licence')]],
      [t('Vêtements', 'Clothes'), [t('T-shirts', 'T-shirts'), t('Pantalons', 'Trousers'), t('Sous-vêtements', 'Underwear'), t('Pull', 'Jumper'), t('Veste de pluie', 'Rain jacket'), t('Chaussures', 'Shoes')]],
      [t('Toilette', 'Toiletries'), [t('Brosse à dents', 'Toothbrush'), t('Crème solaire', 'Sunscreen'), t('Médicaments', 'Medicine')]],
      [t('Électronique', 'Electronics'), [t('Chargeur de téléphone', 'Phone charger'), t('Adaptateur', 'Plug adapter'), t('Écouteurs', 'Headphones')]],
    ];
    return {
      sheet: t('Bagages', 'Packing'),
      title: t('Valise — [destination]', 'Packing — [destination]'),
      cols: [[t('Catégorie', 'Category'), 130], [t('Objet', 'Item'), 220], [t('Quantité', 'Qty'), 70, 'integer'], [t('Pris', 'Packed'), 70]],
      rows: items.flatMap(([c, list]) => list.map((x) => [c, x, 1, ''])),
      empty: 10,
      when: (f, l) => [{ range: RANGE(0, f, 3, l), type: 'formula', a: `=$D${f + 1}<>""`, style: { color: '#9ca3af', strike: true } }],
    };
  }),
  T('lists', 'shopping-list', ['Liste de courses', 'Shopping list'], ['Articles par rayon avec prix estimé.', 'Items by aisle with estimated prices.'], (t) => ({
    sheet: t('Courses', 'Shopping'),
    title: t('Liste de courses', 'Shopping list'),
    cols: [[t('Rayon', 'Aisle'), 120], [t('Article', 'Item'), 200], [t('Quantité', 'Qty'), 70], [t('Prix estimé', 'Est. price'), 90, cur(t)], [t('Acheté', 'Bought'), 70]],
    rows: [[t('Fruits et légumes', 'Fruit and veg'), t('Pommes', 'Apples'), '1 kg', 2.5, ''], [t('Fruits et légumes', 'Fruit and veg'), t('Salade', 'Lettuce'), '1', 1.2, ''], [t('Crèmerie', 'Dairy'), t('Lait', 'Milk'), '2 L', 2, ''], [t('Épicerie', 'Pantry'), t('Pâtes', 'Pasta'), '500 g', 1.1, ''], [t('Hygiène', 'Household'), t('Savon', 'Soap'), '1', 2.3, '']],
    empty: 20,
    totals: [3],
    when: (f, l) => [{ range: RANGE(0, f, 4, l), type: 'formula', a: `=$E${f + 1}<>""`, style: { color: '#9ca3af', strike: true } }],
  })),
  T('lists', 'book-collection', ['Bibliothèque personnelle', 'Book collection'], ['Livres possédés, prêtés, à lire.', 'Books owned, lent, to read.'], (t) => ({
    sheet: t('Livres', 'Books'),
    title: t('Ma bibliothèque', 'My library'),
    cols: [[t('Titre', 'Title'), 220], [t('Auteur', 'Author'), 150], [t('Genre', 'Genre'), 110], [t('Année', 'Year'), 60], ['ISBN', 130, 'text'], [t('Emplacement', 'Shelf'), 90], [t('Lu', 'Read'), 50], [t('Prêté à', 'Lent to'), 120]],
    rows: [[t('[Titre]', '[Title]'), '[…]', t('Roman', 'Novel'), '2019', '978-0-00-000000-0', 'A1', t('Oui', 'Yes'), '']],
    empty: 40,
    when: (f, l) => [{ range: RANGE(7, f, 7, l), type: 'formula', a: `=H${f + 1}<>""`, style: amber }],
  })),
  T('lists', 'suppliers', ['Fichier fournisseurs', 'Supplier list'], ['Coordonnées, conditions, évaluation.', 'Contact details, terms, rating.'], (t) => ({
    sheet: t('Fournisseurs', 'Suppliers'),
    title: t('Fournisseurs', 'Suppliers'),
    cols: [[t('Fournisseur', 'Supplier'), 170], [t('Produits / services', 'Products / services'), 200], [t('Contact', 'Contact'), 140], [t('Téléphone', 'Phone'), 120, 'text'], [t('E-mail', 'Email'), 190], [t('Délai de paiement', 'Payment terms'), 110], [t('Note /5', 'Rating /5'), 70, 'integer'], [t('Dernière commande', 'Last order'), 110, 'date']],
    rows: [[t('[Fournisseur]', '[Supplier]'), '[…]', '[…]', '01 00 00 00 00', 'contact@exemple.org', t('30 jours', '30 days'), 4, day(-15)]],
    empty: 25,
    when: (f, l) => [{ range: RANGE(6, f, 6, l), type: 'le', a: '2', style: red }],
  })),
  T('lists', 'home-inventory', ['Inventaire du logement', 'Home inventory'], ['Biens, valeur et factures, pour l’assurance.', 'Belongings, value and receipts, for insurance.'], (t) => ({
    sheet: t('Biens', 'Belongings'),
    title: t('Inventaire du logement', 'Home inventory'),
    sub: t('Utile en cas de sinistre : gardez les factures et des photos.', 'Useful for insurance claims: keep receipts and photos.'),
    cols: [[t('Pièce', 'Room'), 110], [t('Objet', 'Item'), 200], [t('Marque / modèle', 'Brand / model'), 150], [t('N° de série', 'Serial no.'), 120, 'text'], [t('Date d’achat', 'Purchased'), 95, 'date'], [t('Prix d’achat', 'Price'), 100, cur(t)], [t('Facture', 'Receipt'), 80]],
    rows: [[t('Salon', 'Living room'), t('Téléviseur', 'Television'), '[…]', '', day(-400), 600, t('Oui', 'Yes')], [t('Cuisine', 'Kitchen'), t('Réfrigérateur', 'Fridge'), '[…]', '', day(-800), 750, t('Oui', 'Yes')], [t('Bureau', 'Study'), t('Ordinateur portable', 'Laptop'), '[…]', '', day(-200), 1100, t('Non', 'No')]],
    empty: 30,
    totals: [5],
    when: (f, l) => [{ range: RANGE(6, f, 6, l), type: 'eq', a: t('Non', 'No'), style: amber }],
  })),
  T('lists', 'loan-register', ['Registre des prêts de matériel', 'Equipment loan register'], ['Qui a emprunté quoi, quand rendre.', 'Who borrowed what and when it is due back.'], (t) => ({
    sheet: t('Prêts', 'Loans'),
    title: t('Prêts de matériel', 'Equipment loans'),
    cols: [[t('Matériel', 'Item'), 200], [t('Emprunteur', 'Borrower'), 150], [t('Prêté le', 'Lent on'), 95, 'date'], [t('À rendre le', 'Due back'), 95, 'date'], [t('Rendu le', 'Returned'), 95, 'date'], [t('État au retour', 'Condition'), 150]],
    rows: [[t('[Vidéoprojecteur]', '[Projector]'), '[…]', day(-10), day(-3), '', ''], [t('[Perceuse]', '[Drill]'), '[…]', day(-2), day(5), '', ''], [t('[Tente]', '[Tent]'), '[…]', day(-30), day(-20), day(-21), t('Bon', 'Good')]],
    empty: 20,
    when: (f, l) => [{ range: RANGE(3, f, 3, l), type: 'formula', a: `=AND(D${f + 1}<>"",D${f + 1}<TODAY(),E${f + 1}="")`, style: red }, { range: RANGE(0, f, 5, l), type: 'formula', a: `=$E${f + 1}<>""`, style: { color: '#9ca3af' } }],
  })),
  T('lists', 'watchlist', ['Films et séries à voir', 'Watch list'], ['Titres, plateforme, vu ou non, note.', 'Titles, where to watch, seen or not, rating.'], (t) => ({
    sheet: t('À voir', 'Watch list'),
    title: t('Films et séries à voir', 'Films and shows to watch'),
    cols: [[t('Titre', 'Title'), 220], [t('Type', 'Type'), 80], [t('Genre', 'Genre'), 110], [t('Où', 'Where'), 120], [t('Recommandé par', 'Recommended by'), 130], [t('Vu', 'Seen'), 50], [t('Note /5', 'Rating /5'), 70, 'integer']],
    rows: [[t('[Titre]', '[Title]'), t('Film', 'Film'), '[…]', '[…]', '[…]', '', ''], [t('[Titre]', '[Title]'), t('Série', 'Series'), '[…]', '[…]', '', 'x', 4]],
    empty: 30,
    when: (f, l) => [{ range: RANGE(0, f, 6, l), type: 'formula', a: `=$F${f + 1}<>""`, style: { color: '#6b7280' } }],
  })),
  T('lists', 'asset-register', ['Registre du matériel informatique', 'IT asset register'], ['Postes, numéros de série, utilisateurs, garanties.', 'Devices, serial numbers, users and warranties.'], (t) => ({
    sheet: t('Matériel', 'Assets'),
    title: t('Parc informatique', 'IT assets'),
    cols: [[t('N° d’inventaire', 'Asset tag'), 100], [t('Type', 'Type'), 110], [t('Marque / modèle', 'Brand / model'), 170], [t('N° de série', 'Serial no.'), 140, 'text'], [t('Utilisateur', 'User'), 130], [t('Achat', 'Purchased'), 95, 'date'], [t('Fin de garantie', 'Warranty ends'), 110, 'date'], [t('État', 'State'), 100]],
    rows: [['IT-001', t('Portable', 'Laptop'), '[…]', '', '[…]', day(-500), day(230), t('En service', 'In use')], ['IT-002', t('Écran', 'Monitor'), '[…]', '', '[…]', day(-900), day(-170), t('En service', 'In use')], ['IT-003', t('Téléphone', 'Phone'), '[…]', '', '', day(-300), day(60), t('En stock', 'In stock')]],
    empty: 25,
    when: (f, l) => [{ range: RANGE(6, f, 6, l), type: 'formula', a: `=AND(G${f + 1}<>"",G${f + 1}<TODAY())`, style: red }, { range: RANGE(6, f, 6, l), type: 'formula', a: `=AND(G${f + 1}<>"",G${f + 1}>=TODAY(),G${f + 1}<TODAY()+90)`, style: amber }],
  })),
  T('lists', 'phone-directory', ['Annuaire interne', 'Staff directory'], ['Postes, services, téléphones et bureaux.', 'Roles, departments, phones and offices.'], (t) => ({
    sheet: t('Annuaire', 'Directory'),
    title: t('Annuaire — [Organisation]', 'Directory — [Organisation]'),
    cols: [[t('Nom', 'Name'), 170], [t('Service', 'Department'), 130], [t('Fonction', 'Role'), 160], [t('Poste', 'Extension'), 70, 'text'], [t('Mobile', 'Mobile'), 120, 'text'], [t('E-mail', 'Email'), 200], [t('Bureau', 'Office'), 80]],
    rows: [['[…]', t('Direction', 'Management'), '[…]', '100', '', '', ''], ['[…]', t('Comptabilité', 'Finance'), '[…]', '120', '', '', ''], ['[…]', t('Accueil', 'Reception'), '[…]', '101', '', '', '']],
    empty: 30,
  })),
];

// ---- Finance ----

/** Loan amortisation: inputs at the top, one row per month. */
function loanSchedule(t) {
  const s = new SheetBuilder(t('Échéancier', 'Schedule'), { accent: '#1d4e89' });
  const f = cur(t);
  s.widths([170, 110, 120, 120, 120, 130]).formats(['integer', 'date', f, f, f, f]);
  s.title(t('Tableau d’amortissement', 'Loan amortisation schedule'), 6, t('Saisissez les valeurs en jaune.', 'Enter the values in yellow.'));
  const input = (label, v, fmt) => {
    const r = s.row([{ v: label, s: { bold: true } }, { v, s: { bg: '#fff7d6', bold: true, fmt } }]);
    return A(1, r).replace(/([A-Z]+)(\d+)/, '$$$1$$$2');
  };
  const P = input(t('Montant emprunté', 'Loan amount'), '150000', f);
  const R = input(t('Taux annuel', 'Annual rate'), '0.035', 'percent');
  const N = input(t('Durée (années)', 'Term (years)'), '20', 'integer');
  const D0 = input(t('Première échéance', 'First payment'), day(26), 'date');
  const M = `${s.r + 1}`;
  s.row([{ v: t('Mensualité', 'Monthly payment'), s: { bold: true } }, { v: `=PMT(${R}/12,${N}*12,-${P})`, s: { bold: true, fmt: f, size: 13, color: s.accent } }]);
  const pay = `$B$${M}`;
  s.row([{ v: t('Coût total du crédit', 'Total interest'), s: { bold: true } }, { v: `=${pay}*${N}*12-${P}`, s: { fmt: f } }]);
  s.blank();
  const h = s.header(['#', t('Date', 'Date'), t('Mensualité', 'Payment'), t('Intérêts', 'Interest'), t('Capital', 'Principal'), t('Capital restant', 'Balance')]);
  const first = h + 1;
  for (let i = 0; i < 360; i += 1) {
    const r = first + i + 1;
    const prev = i === 0 ? P : `F${r - 1}`;
    s.row([
      `=IF(${i + 1}>${N}*12,"",${i + 1})`,
      `=IF(A${r}="","",EDATE(${D0},${i}))`,
      `=IF(A${r}="","",${pay})`,
      `=IF(A${r}="","",${prev}*${R}/12)`,
      `=IF(A${r}="","",C${r}-D${r})`,
      `=IF(A${r}="","",${prev}-E${r})`,
    ]);
  }
  s.freezeAt(first, 0);
  s.setPrint({ fit: 'width', repeatRows: first });
  return one(s);
}

const FINANCE = [
  S('finance', 'loan-amortisation', ['Tableau d’amortissement de prêt', 'Loan amortisation'], ['Mensualité, intérêts et capital restant, mois par mois.', 'Payment, interest and balance, month by month.'], (t) => loanSchedule(t)),
  S('finance', 'savings-plan', ['Plan d’épargne', 'Savings plan'], ['Capital final avec versements réguliers et intérêts composés.', 'Final amount with regular deposits and compound interest.'], (t) => {
    const s = new SheetBuilder(t('Épargne', 'Savings'), { accent: '#15803d' });
    const f = cur(t);
    s.widths([200, 120, 120, 120, 120]).formats([null, f, f, f, f]);
    s.title(t('Simulateur d’épargne', 'Savings calculator'), 5);
    s.kv(t('Capital de départ', 'Starting amount'), '1000', { bg: '#fff7d6', fmt: f });
    s.kv(t('Versement mensuel', 'Monthly deposit'), '150', { bg: '#fff7d6', fmt: f });
    s.kv(t('Taux annuel', 'Annual rate'), '0.03', { bg: '#fff7d6', fmt: 'percent' });
    s.kv(t('Durée (années)', 'Years'), '10', { bg: '#fff7d6' });
    s.kv(t('Capital final', 'Final amount'), '=FV(B4/12,B5*12,-B3,-B2)', { bold: true, size: 14, color: s.accent, fmt: f });
    s.blank();
    s.header([t('Année', 'Year'), t('Versements cumulés', 'Total deposited'), t('Intérêts cumulés', 'Total interest'), t('Capital', 'Balance')]);
    const first = s.r;
    for (let y = 1; y <= 30; y += 1) {
      const r = s.r + 1;
      s.table([[`=IF(${y}>$B$5,"",${y})`, `=IF(A${r}="","",$B$2+$B$3*12*A${r})`, `=IF(A${r}="","",D${r}-B${r})`, `=IF(A${r}="","",FV($B$4/12,A${r}*12,-$B$3,-$B$2))`]]);
    }
    for (let r = first; r < s.r; r += 1) s.style(r, 0, { fmt: 'integer' });
    s.chart('area', RANGE(0, first - 1, 3, first + 9), 1, 5, { title: t('Évolution sur 10 ans', 'Growth over 10 years'), w: 460, h: 280 });
    return one(s);
  }),
  S('finance', 'cash-flow', ['Plan de trésorerie', 'Cash-flow forecast'], ['Encaissements et décaissements sur 12 mois, trésorerie fin de mois.', 'Cash in and out over 12 months, month-end cash.'], (t) => {
    const s = new SheetBuilder(t('Trésorerie', 'Cash flow'), { accent: '#0f766e' });
    const months = t('Janv.,Févr.,Mars,Avr.,Mai,Juin,Juil.,Août,Sept.,Oct.,Nov.,Déc.', 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec').split(',');
    const f = cur(t);
    s.widths([220, ...months.map(() => 86), 100]).formats([null, ...months.map(() => f), f]);
    s.title(t('Plan de trésorerie [année]', '[Year] cash-flow forecast'), 14);
    const open = s.row([{ v: t('Trésorerie de début', 'Opening cash'), s: { bold: true } }, { v: '10000', s: { bg: '#fff7d6', bold: true } }]);
    s.blank();
    const block = (label, items) => {
      s.header([label, ...months, t('Total', 'Total')]);
      const a = s.r;
      for (const [name, v] of items) {
        const r = s.r + 1;
        s.table([[name, ...months.map(() => v), `=SUM(B${r}:M${r})`]]);
      }
      const b = s.r - 1;
      return s.row([t('Total', 'Total'), ...months.map((_, i) => `=SUM(${RANGE(i + 1, a, i + 1, b)})`), `=SUM(${RANGE(13, a, 13, b)})`].map((v) => ({ v, s: { bold: true, bg: s.soft, bt: STYLE.THICK } })));
    };
    const inn = block(t('Encaissements', 'Cash in'), [[t('Ventes encaissées', 'Customer receipts'), 12000], [t('Apports, prêts', 'Capital, loans'), 0], [t('Subventions', 'Grants'), 0], [t('Autres', 'Other'), 0]]);
    s.blank();
    const out = block(t('Décaissements', 'Cash out'), [[t('Achats', 'Purchases'), 4500], [t('Salaires et charges', 'Payroll'), 5000], [t('Loyer', 'Rent'), 1200], [t('Impôts et taxes', 'Taxes'), 600], [t('Remboursement d’emprunt', 'Loan repayments'), 500], [t('Autres', 'Other'), 300]]);
    s.blank();
    const net = s.row([t('Solde du mois', 'Net cash flow'), ...months.map((_, i) => `=${A(i + 1, inn)}-${A(i + 1, out)}`)].map((v) => ({ v, s: { bold: true } })));
    const end = s.row([t('Trésorerie de fin de mois', 'Closing cash'), ...months.map((_, i) => `=${i === 0 ? A(1, open) : A(i, net + 1)}+${A(i + 1, net)}`)].map((v) => ({ v, s: { bold: true, bg: s.soft } })));
    s.when({ range: RANGE(1, net, 12, end), type: 'lt', a: '0', style: { color: '#b91c1c' } });
    s.freezeAt(0, 1);
    s.setPrint({ orientation: 'landscape', fit: 'width' });
    return one(s);
  }),
  S('finance', 'profit-loss', ['Compte de résultat simplifié', 'Profit and loss'], ['Produits, charges, marges et résultat sur deux exercices.', 'Revenue, costs, margins and profit over two years.'], (t) => {
    const s = new SheetBuilder(t('Résultat', 'P&L'), { accent: '#1d4e89' });
    const f = cur(t);
    s.widths([260, 120, 120, 100]).formats([null, f, f, 'percent']);
    s.title(t('Compte de résultat', 'Profit and loss'), 4);
    s.blank();
    s.header(['', t('N', 'This year'), t('N−1', 'Last year'), t('Évolution', 'Change')]);
    const lines = [
      [t('Chiffre d’affaires', 'Revenue'), 250000, 220000, 'bold'],
      [t('Achats consommés', 'Cost of sales'), -90000, -82000],
      [t('Marge brute', 'Gross margin'), '=B4+B5', '=C4+C5', 'bold'],
      [t('Charges externes', 'Overheads'), -40000, -38000],
      [t('Salaires et charges sociales', 'Staff costs'), -80000, -72000],
      [t('Impôts et taxes', 'Taxes'), -4000, -3800],
      [t('Dotations aux amortissements', 'Depreciation'), -6000, -5500],
      [t('Résultat d’exploitation', 'Operating profit'), '=SUM(B6:B10)', '=SUM(C6:C10)', 'bold'],
      [t('Résultat financier', 'Net interest'), -1500, -1800],
      [t('Impôt sur les bénéfices', 'Income tax'), -6000, -4500],
      [t('Résultat net', 'Net profit'), '=SUM(B11:B13)', '=SUM(C11:C13)', 'bold'],
    ];
    for (const [label, a, b, bold] of lines) {
      const r = s.r + 1;
      const st = bold ? { bold: true, bg: s.soft } : {};
      s.table([[{ v: label, s: st }, { v: a, s: st }, { v: b, s: st }, { v: `=IF(C${r}=0,"",(B${r}-C${r})/ABS(C${r}))`, s: st }]]);
    }
    s.blank();
    s.kv(t('Taux de marge brute', 'Gross margin %'), '=B6/B4', { fmt: 'percent' });
    s.kv(t('Taux de résultat net', 'Net margin %'), '=B14/B4', { fmt: 'percent' });
    s.when({ range: 'B4:C14', type: 'lt', a: '0', style: { color: '#b91c1c' } });
    return one(s);
  }),
  S('finance', 'break-even', ['Seuil de rentabilité', 'Break-even analysis'], ['Coûts fixes, marge unitaire et point mort.', 'Fixed costs, unit margin and break-even point.'], (t) => {
    const s = new SheetBuilder(t('Point mort', 'Break-even'), { accent: '#c2410c' });
    const f = cur(t);
    s.widths([240, 120, 120, 120, 120]).formats([null, f, f, f, f]);
    s.title(t('Seuil de rentabilité', 'Break-even analysis'), 5);
    s.kv(t('Prix de vente unitaire', 'Unit price'), '45', { bg: '#fff7d6', fmt: f });
    s.kv(t('Coût variable unitaire', 'Unit variable cost'), '18', { bg: '#fff7d6', fmt: f });
    s.kv(t('Coûts fixes annuels', 'Annual fixed costs'), '54000', { bg: '#fff7d6', fmt: f });
    s.kv(t('Marge unitaire', 'Unit margin'), '=B2-B3', { fmt: f });
    s.kv(t('Point mort (unités)', 'Break-even (units)'), '=ROUNDUP(B4/B5,0)', { bold: true, size: 14, color: s.accent, fmt: 'integer' });
    s.kv(t('Point mort (chiffre d’affaires)', 'Break-even (revenue)'), '=B6*B2', { bold: true, fmt: f });
    s.blank();
    s.header([t('Unités vendues', 'Units sold'), t('Chiffre d’affaires', 'Revenue'), t('Coûts totaux', 'Total costs'), t('Résultat', 'Profit')]);
    const first = s.r;
    for (let k = 0; k <= 10; k += 1) {
      const r = s.r + 1;
      s.table([[String(k * 400), `=A${r}*$B$2`, `=$B$4+A${r}*$B$3`, `=B${r}-C${r}`]]);
    }
    for (let r = first; r < s.r; r += 1) s.style(r, 0, { fmt: 'integer' });
    s.when({ range: RANGE(3, first, 3, s.r - 1), type: 'lt', a: '0', style: red }).when({ range: RANGE(3, first, 3, s.r - 1), type: 'ge', a: '0', style: green });
    s.chart('line', RANGE(1, first - 1, 2, s.r - 1), 1, 5, { title: t('Chiffre d’affaires et coûts', 'Revenue and costs'), w: 460, h: 280 });
    return one(s);
  }),
  T('finance', 'cash-book', ['Livre de caisse', 'Cash book'], ['Entrées, sorties et solde de caisse au jour le jour.', 'Money in, money out and running balance.'], (t) => ({
    sheet: t('Caisse', 'Cash book'),
    title: t('Livre de caisse — [mois]', 'Cash book — [month]'),
    before: [(s) => {
      s.rows[1] = [t('Solde initial', 'Opening balance'), '200'];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', bold: true, fmt: cur(t) }];
    }],
    cols: [[t('Date', 'Date'), 95, 'date'], [t('N° pièce', 'Ref.'), 80], [t('Libellé', 'Description'), 240], [t('Entrée', 'In'), 100, cur(t)], [t('Sortie', 'Out'), 100, cur(t)], [t('Solde', 'Balance'), 110, cur(t)]],
    rows: [[day(0), '001', t('[Vente comptoir]', '[Counter sale]'), 85, '', ''], [day(0), '002', t('[Achat fournitures]', '[Office supplies]'), '', 23.5, ''], [day(1), '003', t('[Vente comptoir]', '[Counter sale]'), 140, '', '']],
    empty: 30,
    formulas: { 5: (r) => `=IF(AND(D${r + 1}="",E${r + 1}=""),"",$B$2+SUM($D$4:D${r + 1})-SUM($E$4:E${r + 1}))` },
    totals: [3, 4],
    when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'lt', a: '0', style: red }],
  })),
  T('finance', 'bank-reconciliation', ['Rapprochement bancaire', 'Bank reconciliation'], ['Pointer les opérations du relevé et de la comptabilité.', 'Matching the bank statement with your books.'], (t) => ({
    sheet: t('Rapprochement', 'Reconciliation'),
    title: t('Rapprochement bancaire — [mois]', 'Bank reconciliation — [month]'),
    before: [(s) => {
      s.rows[1] = [t('Solde du relevé', 'Statement balance'), '4820.50', t('Solde comptable', 'Book balance'), '', t('Écart', 'Difference'), ''];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', fmt: cur(t) }, { bold: true }, { fmt: cur(t) }, { bold: true }, { fmt: cur(t), bold: true }];
    }],
    cols: [[t('Date', 'Date'), 95, 'date'], [t('Libellé', 'Description'), 240], [t('Débit', 'Debit'), 100, cur(t)], [t('Crédit', 'Credit'), 100, cur(t)], [t('Sur le relevé', 'On statement'), 100], [t('Commentaire', 'Comment'), 200]],
    rows: [[day(0), t('[Virement client]', '[Customer transfer]'), '', 1200, 'x', ''], [day(1), t('[Chèque n° …]', '[Cheque no. …]'), 350, '', '', t('Pas encore débité', 'Not yet cleared')], [day(2), t('[Prélèvement]', '[Direct debit]'), 89.9, '', 'x', '']],
    empty: 25,
    when: (f, l) => [{ range: RANGE(0, f, 5, l), type: 'formula', a: `=AND($B${f + 1}<>"",$E${f + 1}="")`, style: amber }],
    after: [(s, f, l) => {
      s.rows[1][3] = `=B2-SUMIF(E${f + 1}:E${l + 1},"",D${f + 1}:D${l + 1})+SUMIF(E${f + 1}:E${l + 1},"",C${f + 1}:C${l + 1})`;
      s.rows[1][5] = '=B2-D2';
    }],
  })),
  S('finance', 'net-worth', ['Patrimoine', 'Net worth'], ['Actifs, dettes et patrimoine net.', 'Assets, debts and net worth.'], (t) => {
    const s = new SheetBuilder(t('Patrimoine', 'Net worth'), { accent: '#7c3aed' });
    const f = cur(t);
    s.widths([260, 130, 30, 260, 130]).formats([null, f, null, null, f]);
    s.title(t('Mon patrimoine au [date]', 'My net worth on [date]'), 5);
    s.blank();
    s.header([t('Actifs', 'Assets'), t('Valeur', 'Value'), '', t('Dettes', 'Debts'), t('Montant', 'Amount')]);
    s.styles[s.r - 1][2] = {};
    const a = [[t('Comptes courants', 'Current accounts'), 3500], [t('Livrets d’épargne', 'Savings accounts'), 15000], [t('Placements', 'Investments'), 22000], [t('Résidence principale', 'Home'), 260000], [t('Véhicule', 'Car'), 9000], [t('Autres biens', 'Other assets'), 5000]];
    const d = [[t('Crédit immobilier', 'Mortgage'), 170000], [t('Crédit auto', 'Car loan'), 6500], [t('Autres dettes', 'Other debts'), 0]];
    const first = s.r;
    for (let i = 0; i < a.length; i += 1) s.table([[a[i][0], a[i][1], '', d[i]?.[0] ?? '', d[i]?.[1] ?? '']]);
    const last = s.r - 1;
    for (let r = first; r <= last; r += 1) s.styles[r][2] = {};
    const tot = s.total(t('Total des actifs', 'Total assets'), [1, 4], first, last);
    s.rows[tot][3] = t('Total des dettes', 'Total debts');
    s.blank();
    s.kv(t('Patrimoine net', 'Net worth'), `=B${tot + 1}-E${tot + 1}`, { bold: true, size: 16, color: s.accent, fmt: f });
    s.chart('pie', RANGE(0, first - 1, 1, last), tot + 4, 0, { title: t('Répartition des actifs', 'Assets'), w: 420, h: 260 });
    return one(s);
  }),
  T('finance', 'receivables', ['Suivi des factures clients', 'Accounts receivable'], ['Factures émises, échéances, retards et relances.', 'Invoices issued, due dates, overdue and reminders.'], (t) => ({
    sheet: t('Factures', 'Invoices'),
    title: t('Factures clients', 'Customer invoices'),
    cols: [[t('N° facture', 'Invoice no.'), 100], [t('Client', 'Client'), 170], [t('Date', 'Date'), 95, 'date'], [t('Échéance', 'Due'), 95, 'date'], [t('Montant TTC', 'Amount'), 110, cur(t)], [t('Payé le', 'Paid on'), 95, 'date'], [t('Retard (j)', 'Days late'), 80, 'integer'], [t('Relance', 'Reminder'), 120]],
    rows: [['F-001', '[…]', day(-60), day(-30), 1200, day(-28), '', ''], ['F-002', '[…]', day(-40), day(-10), 850, '', '', t('1re relance', '1st reminder')], ['F-003', '[…]', day(-10), day(20), 2300, '', '', '']],
    empty: 25,
    formulas: { 6: (r) => `=IF(OR(D${r + 1}="",F${r + 1}<>""),"",MAX(0,TODAY()-D${r + 1}))` },
    totals: [4],
    when: (f, l) => [{ range: RANGE(6, f, 6, l), type: 'gt', a: '0', style: red }, { range: RANGE(0, f, 7, l), type: 'formula', a: `=$F${f + 1}<>""`, style: { color: '#6b7280' } }],
    after: [(s, f, l) => {
      s.blank();
      s.kv(t('Reste à encaisser', 'Outstanding'), `=SUMIF(F${f + 1}:F${l + 1},"",E${f + 1}:E${l + 1})`, { bold: true, fmt: cur(t) });
    }],
  })),
  S('finance', 'vat-calculator', ['Calcul HT / TVA / TTC', 'Sales tax calculator'], ['Passer du HT au TTC et inversement.', 'Convert between net and gross amounts.'], (t) => {
    const s = new SheetBuilder(t('Calcul', 'Calculator'), { accent: '#1d64c8' });
    const f = cur(t);
    s.widths([200, 120, 120, 120, 120]).formats([null, f, 'percent', f, f]);
    s.title(t('Calculatrice HT / TTC', 'Net / gross calculator'), 5);
    s.blank();
    s.header([t('Libellé', 'Label'), t('Montant HT', 'Net'), t('Taux', 'Rate'), t('TVA', 'Tax'), t('Montant TTC', 'Gross')]);
    const rates = t('0.2,0.1,0.055,0.021', '0.2,0.05,0,0.2').split(',');
    const first = s.r;
    s.table(rates.map((x, i) => [`[…]`, String([100, 250, 40, 1000][i]), x, '', '']));
    s.empty(8, 5);
    for (let r = first; r < s.r; r += 1) {
      s.rows[r][3] = `=IF(B${r + 1}="","",B${r + 1}*C${r + 1})`;
      s.rows[r][4] = `=IF(B${r + 1}="","",B${r + 1}+D${r + 1})`;
    }
    s.total(t('Total', 'Total'), [1, 3, 4], first, s.r - 1);
    s.blank();
    s.row([{ v: t('Du TTC vers le HT', 'From gross to net'), s: { bold: true, color: s.accent } }]);
    s.kv(t('Montant TTC', 'Gross amount'), '120', { bg: '#fff7d6', fmt: f });
    s.kv(t('Taux', 'Rate'), '0.2', { bg: '#fff7d6', fmt: 'percent' });
    s.kv(t('Montant HT', 'Net amount'), `=B${s.r - 1}/(1+B${s.r})`, { bold: true, fmt: f });
    return one(s);
  }),
  T('finance', 'pricing-margin', ['Calcul de prix et de marge', 'Pricing and margin'], ['Coût de revient, coefficient, prix et taux de marge.', 'Cost, mark-up, price and margin rate.'], (t) => ({
    sheet: t('Prix', 'Pricing'),
    title: t('Calcul des prix de vente', 'Price calculation'),
    cols: [[t('Produit', 'Product'), 200], [t('Coût d’achat', 'Purchase cost'), 100, cur(t)], [t('Frais', 'Overheads'), 90, cur(t)], [t('Coût de revient', 'Unit cost'), 110, cur(t)], [t('Coefficient', 'Mark-up'), 90, 'number'], [t('Prix de vente HT', 'Price'), 110, cur(t)], [t('Marge', 'Margin'), 100, cur(t)], [t('Taux de marge', 'Margin %'), 100, 'percent']],
    rows: [[t('[Produit A]', '[Product A]'), 12, 2, '', 2.2], [t('[Produit B]', '[Product B]'), 30, 4, '', 1.8], [t('[Produit C]', '[Product C]'), 5, 0.5, '', 3]].map((x) => [...x, '', '', '']),
    empty: 12,
    formulas: { 3: (r) => `=IF(B${r + 1}="","",B${r + 1}+C${r + 1})`, 5: (r) => `=IF(D${r + 1}="","",ROUND(D${r + 1}*E${r + 1},2))`, 6: (r) => `=IF(F${r + 1}="","",F${r + 1}-D${r + 1})`, 7: (r) => `=IF(OR(F${r + 1}="",F${r + 1}=0),"",G${r + 1}/F${r + 1})` },
    when: (f, l) => [{ range: RANGE(7, f, 7, l), type: 'lt', a: '0.3', style: amber }],
  })),
  T('finance', 'depreciation', ['Plan d’amortissement des immobilisations', 'Depreciation schedule'], ['Amortissement linéaire annuel et valeur nette.', 'Straight-line depreciation and net book value.'], (t) => ({
    sheet: t('Amortissements', 'Depreciation'),
    title: t('Immobilisations et amortissements', 'Fixed assets and depreciation'),
    cols: [[t('Bien', 'Asset'), 200], [t('Date d’achat', 'Purchased'), 100, 'date'], [t('Valeur d’origine', 'Cost'), 110, cur(t)], [t('Durée (ans)', 'Life (years)'), 80, 'integer'], [t('Annuité', 'Yearly charge'), 110, cur(t)], [t('Années écoulées', 'Years used'), 100, 'integer'], [t('Amortissements cumulés', 'Accumulated'), 130, cur(t)], [t('Valeur nette', 'Net book value'), 110, cur(t)]],
    rows: [[t('[Ordinateurs]', '[Computers]'), day(-500), 3600, 3], [t('[Véhicule]', '[Vehicle]'), day(-900), 24000, 5], [t('[Mobilier]', '[Furniture]'), day(-200), 5000, 10]].map((x) => [...x, '', '', '', '']),
    empty: 12,
    formulas: { 4: (r) => `=IF(C${r + 1}="","",C${r + 1}/D${r + 1})`, 5: (r) => `=IF(B${r + 1}="","",MIN(D${r + 1},DATEDIF(B${r + 1},TODAY(),"y")))`, 6: (r) => `=IF(E${r + 1}="","",E${r + 1}*F${r + 1})`, 7: (r) => `=IF(C${r + 1}="","",C${r + 1}-G${r + 1})` },
    totals: [2, 4, 6, 7],
  })),
  S('finance', 'investment-comparison', ['Comparaison d’investissements', 'Investment comparison'], ['Flux annuels et valeur actuelle nette de plusieurs projets.', 'Yearly cash flows and net present value of options.'], (t) => {
    const s = new SheetBuilder(t('Comparaison', 'Comparison'), { accent: '#0f766e' });
    const f = cur(t);
    s.widths([200, 110, 110, 110]).formats([null, f, f, f]);
    s.title(t('Comparer des investissements', 'Compare investments'), 4);
    s.kv(t('Taux d’actualisation', 'Discount rate'), '0.06', { bg: '#fff7d6', fmt: 'percent' });
    s.blank();
    s.header([t('Année', 'Year'), t('Option A', 'Option A'), t('Option B', 'Option B'), t('Option C', 'Option C')]);
    const first = s.r;
    const flows = [[-50000, -30000, -80000], [12000, 9000, 15000], [14000, 9000, 20000], [15000, 9000, 22000], [15000, 9000, 25000], [16000, 9000, 25000]];
    s.table(flows.map((x, i) => [String(i), ...x.map(String)]));
    const last = s.r - 1;
    const npv = s.row([t('Valeur actuelle nette', 'Net present value'), ...[1, 2, 3].map((c) => `=${A(c, first)}+NPV($B$2,${RANGE(c, first + 1, c, last)})`)].map((v) => ({ v, s: { bold: true, bg: s.soft, bt: STYLE.THICK } })));
    s.row([t('Gain total non actualisé', 'Total undiscounted gain'), ...[1, 2, 3].map((c) => `=SUM(${RANGE(c, first, c, last)})`)]);
    s.when({ range: RANGE(1, npv, 3, npv), type: 'gt', a: '0', style: green }).when({ range: RANGE(1, npv, 3, npv), type: 'lt', a: '0', style: red });
    s.chart('bar', RANGE(0, first - 1, 3, last), 1, 5, { title: t('Flux par année', 'Cash flows by year'), w: 460, h: 280, legend: true });
    return one(s);
  }),
  S('finance', 'expense-report', ['Note de frais', 'Expense claim'], ['Frais professionnels à rembourser, par nature.', 'Business expenses to be reimbursed, by type.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Note de frais', 'Expenses'),
        title: t('Note de frais — [Nom] — [mois]', 'Expense claim — [Name] — [month]'),
        cols: [[t('Date', 'Date'), 95, 'date'], [t('Nature', 'Type'), 130], [t('Description', 'Description'), 220], [t('Montant TTC', 'Amount'), 100, cur(t)], [t('dont TVA', 'Tax'), 90, cur(t)], [t('Justificatif', 'Receipt'), 90]],
        rows: [[day(0), t('Repas', 'Meal'), t('[Déjeuner client]', '[Client lunch]'), 48.5, 4.41, t('Oui', 'Yes')], [day(1), t('Transport', 'Travel'), t('[Train Paris–Lyon]', '[Train ticket]'), 87, 7.91, t('Oui', 'Yes')], [day(1), t('Hébergement', 'Hotel'), t('[Hôtel, 1 nuit]', '[Hotel, 1 night]'), 110, 10, t('Oui', 'Yes')]],
        empty: 15,
        totals: [3, 4],
        when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'formula', a: `=AND(D${f + 1}<>"",F${f + 1}<>"${t('Oui', 'Yes')}")`, style: red }],
        after: [(s) => {
          s.blank();
          s.row([t('Signature du salarié :', 'Employee signature:'), '', '', t('Visa du responsable :', 'Approved by:')]);
        }],
      })
    )
  ),
];

// ---- People ----

const PEOPLE = [
  T('people', 'employee-directory', ['Registre du personnel', 'Employee register'], ['Identité, poste, contrat, date d’entrée et ancienneté.', 'Identity, role, contract, start date and service.'], (t) => ({
    sheet: t('Personnel', 'Staff'),
    title: t('Registre du personnel', 'Employee register'),
    cols: [[t('Matricule', 'ID'), 80], [t('Nom', 'Name'), 170], [t('Poste', 'Role'), 160], [t('Service', 'Department'), 120], [t('Contrat', 'Contract'), 90], [t('Entrée', 'Start date'), 95, 'date'], [t('Ancienneté (ans)', 'Years of service'), 110, 'integer'], [t('Temps de travail', 'Hours'), 100, 'percent']],
    rows: [['001', '[…]', t('[Directeur]', '[Director]'), t('Direction', 'Management'), t('CDI', 'Permanent'), day(-2400), '', 1], ['002', '[…]', t('[Comptable]', '[Accountant]'), t('Finances', 'Finance'), t('CDI', 'Permanent'), day(-900), '', 0.8], ['003', '[…]', t('[Assistant]', '[Assistant]'), t('Administration', 'Admin'), t('CDD', 'Fixed-term'), day(-120), '', 1]],
    empty: 20,
    formulas: { 6: (r) => `=IF(F${r + 1}="","",DATEDIF(F${r + 1},TODAY(),"y"))` },
  })),
  S('people', 'leave-tracker', ['Suivi des congés', 'Leave balance tracker'], ['Droits, jours pris, solde par salarié et demandes.', 'Allowance, days taken, balance and requests.'], (t) => {
    const bal = tracker(t, {
      sheet: t('Soldes', 'Balances'),
      title: t('Soldes de congés [année]', '[Year] leave balances'),
      cols: [[t('Salarié', 'Employee'), 180], [t('Droits', 'Allowance'), 90, 'number'], [t('Report', 'Carried over'), 90, 'number'], [t('Pris', 'Taken'), 90, 'number'], [t('Solde', 'Remaining'), 90, 'number']],
      rows: ['[A]', '[B]', '[C]', '[D]'].map((n) => [n, 25, 2, '', '']),
      empty: 6,
      formulas: { 3: (r) => `=IF(A${r + 1}="","",SUMIF(${t('Demandes', 'Requests')}!$A$4:$A$100,A${r + 1},${t('Demandes', 'Requests')}!$D$4:$D$100))`, 4: (r) => `=IF(A${r + 1}="","",B${r + 1}+C${r + 1}-D${r + 1})` },
      when: (f, l) => [{ range: RANGE(4, f, 4, l), type: 'lt', a: '0', style: red }],
    });
    const req = tracker(t, {
      sheet: t('Demandes', 'Requests'),
      title: t('Demandes de congés', 'Leave requests'),
      cols: [[t('Salarié', 'Employee'), 180], [t('Du', 'From'), 95, 'date'], [t('Au', 'To'), 95, 'date'], [t('Jours ouvrés', 'Working days'), 100, 'integer'], [t('Type', 'Type'), 110], [t('Validé', 'Approved'), 90]],
      rows: [['[A]', day(30), day(39), '', t('Congés payés', 'Annual leave'), t('Oui', 'Yes')], ['[B]', day(10), day(11), '', t('RTT', 'Time off'), t('Oui', 'Yes')], ['[C]', day(60), day(74), '', t('Congés payés', 'Annual leave'), '']],
      empty: 40,
      formulas: { 3: (r) => `=IF(OR(B${r + 1}="",C${r + 1}=""),"",NETWORKDAYS(B${r + 1},C${r + 1}))` },
      when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'eq', a: t('Oui', 'Yes'), style: green }],
    });
    return book([bal, req]);
  }),
  T('people', 'timesheet', ['Feuille de temps hebdomadaire', 'Weekly timesheet'], ['Arrivée, pauses, départ et heures supplémentaires.', 'Start, breaks, finish and overtime.'], (t) => ({
    sheet: t('Feuille de temps', 'Timesheet'),
    title: t('Feuille de temps — [Nom] — semaine du [date]', 'Timesheet — [Name] — week of [date]'),
    before: [(s) => {
      s.rows[1] = [t('Heures prévues / semaine', 'Contract hours / week'), '35'];
      s.styles[1] = [{ bold: true }, { bg: '#fff7d6', bold: true }];
    }],
    cols: [[t('Jour', 'Day'), 110], [t('Date', 'Date'), 95, 'date'], [t('Arrivée', 'Start'), 80, 'time'], [t('Pause (min)', 'Break (min)'), 90, 'integer'], [t('Départ', 'Finish'), 80, 'time'], [t('Heures', 'Hours'), 80, 'number'], [t('Commentaire', 'Comment'), 200]],
    rows: t('Lundi,Mardi,Mercredi,Jeudi,Vendredi,Samedi,Dimanche', 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday').split(',').map((d, i) => [d, day(i), i < 5 ? '08:30' : '', i < 5 ? 60 : '', i < 5 ? '17:00' : '', '', '']),
    formulas: { 5: (r) => `=IF(OR(C${r + 1}="",E${r + 1}=""),"",ROUND((E${r + 1}-C${r + 1})*24-D${r + 1}/60,2))` },
    totals: [5],
    after: [(s, f, l) => {
      s.kv(t('Heures supplémentaires', 'Overtime'), `=MAX(0,SUM(F${f + 1}:F${l + 1})-B2)`, { bold: true, fmt: 'number' });
      s.blank();
      s.row([t('Signature du salarié :', 'Employee signature:'), '', '', t('Visa du responsable :', 'Manager:')]);
    }],
  })),
  T('people', 'training-plan', ['Plan de formation', 'Training plan'], ['Formations prévues, coûts, dates et statut.', 'Planned courses, costs, dates and status.'], (t) => ({
    sheet: t('Formations', 'Training'),
    title: t('Plan de formation [année]', '[Year] training plan'),
    cols: [[t('Salarié', 'Employee'), 160], [t('Formation', 'Course'), 220], [t('Organisme', 'Provider'), 140], [t('Durée (h)', 'Hours'), 80, 'integer'], [t('Coût', 'Cost'), 100, cur(t)], [t('Date', 'Date'), 95, 'date'], [t('Statut', 'Status'), 110]],
    rows: [['[…]', t('[Sécurité incendie]', '[Fire safety]'), '[…]', 7, 250, day(20), TODO(t)], ['[…]', t('[Tableur avancé]', '[Advanced spreadsheets]'), '[…]', 14, 600, day(-10), DONE(t)], ['[…]', t('[Management]', '[Management]'), '[…]', 21, 1500, day(60), WIP(t)]],
    empty: 15,
    totals: [3, 4],
    status: 6,
  })),
  S('people', 'skills-matrix', ['Matrice de compétences', 'Skills matrix'], ['Niveau de chaque personne sur chaque compétence.', 'Each person’s level in each skill.'], (t) => {
    const skills = [t('[Compétence 1]', '[Skill 1]'), t('[Compétence 2]', '[Skill 2]'), t('[Compétence 3]', '[Skill 3]'), t('[Compétence 4]', '[Skill 4]'), t('[Compétence 5]', '[Skill 5]'), t('[Compétence 6]', '[Skill 6]')];
    const s = tracker(t, {
      sheet: t('Compétences', 'Skills'),
      title: t('Matrice de compétences — [équipe]', 'Skills matrix — [team]'),
      sub: t('0 = aucune, 1 = notions, 2 = autonome, 3 = expert, 4 = formateur', '0 = none, 1 = basic, 2 = independent, 3 = expert, 4 = can teach'),
      cols: [[t('Personne', 'Person'), 160], ...skills.map((x) => [x, 100, 'integer'])],
      rows: ['[A]', '[B]', '[C]', '[D]', '[E]'].map((n, k) => [n, ...skills.map((_, i) => String((k * 3 + i * 2) % 5))]),
      zebra: false,
      freezeCols: 1,
      when: (f, l) => [0, 1, 2, 3, 4].map((v) => ({ range: RANGE(1, f, skills.length, l), type: 'eq', a: String(v), style: { bg: ['#fee2e2', '#fef3c7', '#d9f99d', '#86efac', '#22c55e'][v], align: 'center' } })),
      after: [(s, f, l) => {
        s.row([{ v: t('Experts (≥ 3)', 'Experts (≥ 3)'), s: { bold: true } }, ...skills.map((_, i) => ({ v: `=COUNTIF(${RANGE(1 + i, f, 1 + i, l)},">=3")`, s: { bold: true, align: 'center', bg: s.soft } }))]);
      }],
    });
    return one(s);
  }),
  T('people', 'recruitment-pipeline', ['Suivi des recrutements', 'Recruitment tracker'], ['Candidats par poste et étape du processus.', 'Candidates by role and stage.'], (t) => ({
    sheet: t('Recrutement', 'Hiring'),
    title: t('Suivi des recrutements', 'Recruitment tracker'),
    cols: [[t('Candidat', 'Candidate'), 160], [t('Poste', 'Role'), 160], [t('Source', 'Source'), 110], [t('Reçu le', 'Applied'), 95, 'date'], [t('Étape', 'Stage'), 130], [t('Note /5', 'Score /5'), 70, 'integer'], [t('Prochaine action', 'Next step'), 200]],
    rows: [['[…]', t('[Poste]', '[Role]'), t('Site carrière', 'Careers page'), day(-12), t('Entretien 2', 'Interview 2'), 4, ''], ['[…]', t('[Poste]', '[Role]'), t('Cooptation', 'Referral'), day(-8), t('Entretien 1', 'Interview 1'), 3, ''], ['[…]', t('[Poste]', '[Role]'), t('Site d’offres', 'Job board'), day(-3), t('Présélection', 'Screening'), '', ''], ['[…]', t('[Poste]', '[Role]'), t('Spontanée', 'Speculative'), day(-20), t('Refusé', 'Rejected'), 2, '']],
    empty: 20,
    when: (f, l) => [{ range: RANGE(4, f, 4, l), type: 'contains', a: t('Entretien', 'Interview'), style: { bg: '#dbeafe' } }, { range: RANGE(4, f, 4, l), type: 'eq', a: t('Offre', 'Offer'), style: green }, { range: RANGE(0, f, 6, l), type: 'formula', a: `=$E${f + 1}="${t('Refusé', 'Rejected')}"`, style: { color: '#9ca3af' } }],
  })),
  S('people', 'interview-scorecard', ['Grille d’évaluation des candidats', 'Interview scorecard'], ['Critères pondérés et score de chaque candidat.', 'Weighted criteria and a score per candidate.'], (t) => {
    const s = new SheetBuilder(t('Évaluation', 'Scorecard'), { accent: '#1d64c8' });
    s.widths([220, 80, 110, 110, 110]).formats([null, 'percent', 'integer', 'integer', 'integer']);
    s.title(t('Évaluation — poste [intitulé]', 'Scorecard — [role]'), 5, t('Notes de 1 à 5 ; les poids doivent faire 100 %.', 'Scores from 1 to 5; weights must add up to 100%.'));
    s.blank();
    s.header([t('Critère', 'Criterion'), t('Poids', 'Weight'), t('[Candidat A]', '[Candidate A]'), t('[Candidat B]', '[Candidate B]'), t('[Candidat C]', '[Candidate C]')]);
    const crit = [[t('Compétences techniques', 'Technical skills'), 0.3, 4, 3, 5], [t('Expérience', 'Experience'), 0.2, 3, 4, 3], [t('Communication', 'Communication'), 0.2, 4, 3, 3], [t('Motivation', 'Motivation'), 0.15, 5, 4, 3], [t('Adéquation à l’équipe', 'Team fit'), 0.15, 4, 4, 2]];
    const { first, last } = s.table(crit.map((x) => x.map(String)));
    s.row([{ v: t('Total des poids', 'Total weight'), s: { italic: true } }, { v: `=SUM(${RANGE(1, first, 1, last)})`, s: { fmt: 'percent', italic: true } }]);
    s.row([t('Score pondéré /5', 'Weighted score /5'), '', ...[2, 3, 4].map((c) => `=SUMPRODUCT($B$${first + 1}:$B$${last + 1},${RANGE(c, first, c, last)})`)].map((v) => ({ v, s: { bold: true, bg: s.soft, bt: STYLE.THICK, fmt: 'number' } })));
    s.when({ range: RANGE(2, first, 4, last), type: 'ge', a: '4', style: green }).when({ range: RANGE(2, first, 4, last), type: 'le', a: '2', style: red });
    s.when({ range: RANGE(1, last + 1, 1, last + 1), type: 'ne', a: '1', style: red });
    return one(s);
  }),
  T('people', 'org-chart-list', ['Organigramme (liste)', 'Org chart list'], ['Qui rend compte à qui, effectifs par service.', 'Who reports to whom, headcount per team.'], (t) => ({
    sheet: t('Organisation', 'Organisation'),
    title: t('Organigramme — [Organisation]', 'Organisation chart — [Organisation]'),
    cols: [[t('Nom', 'Name'), 170], [t('Fonction', 'Role'), 180], [t('Service', 'Department'), 130], [t('Responsable', 'Reports to'), 170], [t('Équipe directe', 'Direct reports'), 110, 'integer']],
    rows: [[t('[Dirigeant]', '[CEO]'), t('Direction générale', 'Chief executive'), t('Direction', 'Management'), '—'], [t('[Responsable A]', '[Manager A]'), t('Directeur commercial', 'Sales director'), t('Ventes', 'Sales'), t('[Dirigeant]', '[CEO]')], [t('[Responsable B]', '[Manager B]'), t('Directeur financier', 'Finance director'), t('Finances', 'Finance'), t('[Dirigeant]', '[CEO]')], ['[…]', t('Commercial', 'Sales rep'), t('Ventes', 'Sales'), t('[Responsable A]', '[Manager A]')], ['[…]', t('Comptable', 'Accountant'), t('Finances', 'Finance'), t('[Responsable B]', '[Manager B]')]].map((x) => [...x, '']),
    empty: 15,
    formulas: { 4: (r) => `=IF(A${r + 1}="","",COUNTIF($D$4:$D$40,A${r + 1}))` },
  })),
  T('people', 'on-call-rota', ['Planning d’astreinte', 'On-call rota'], ['Semaines d’astreinte, titulaire et suppléant.', 'On-call weeks, primary and backup.'], (t) => ({
    sheet: t('Astreinte', 'On call'),
    title: t('Astreintes — [service]', 'On-call — [team]'),
    cols: [[t('Semaine', 'Week'), 70, 'integer'], [t('Du', 'From'), 95, 'date'], [t('Au', 'To'), 95, 'date'], [t('Titulaire', 'Primary'), 150], [t('Suppléant', 'Backup'), 150], [t('Téléphone d’astreinte', 'On-call phone'), 150, 'text']],
    rows: dates(12, 7).map((d, i) => ['', d, '', ['[A]', '[B]', '[C]', '[D]'][i % 4], ['[B]', '[C]', '[D]', '[A]'][i % 4], '']),
    empty: 4,
    formulas: { 0: (r) => `=IF(B${r + 1}="","",ISOWEEKNUM(B${r + 1}))`, 2: (r) => `=IF(B${r + 1}="","",B${r + 1}+6)` },
    when: (f, l) => [{ range: RANGE(0, f, 5, l), type: 'formula', a: `=AND($B${f + 1}<>"",TODAY()>=$B${f + 1},TODAY()<=$C${f + 1})`, style: { bg: '#fef3c7', bold: true } }],
  })),
  T('people', 'volunteers', ['Gestion des bénévoles', 'Volunteer roster'], ['Bénévoles, disponibilités, missions et heures.', 'Volunteers, availability, tasks and hours.'], (t) => ({
    sheet: t('Bénévoles', 'Volunteers'),
    title: t('Bénévoles — [association]', 'Volunteers — [organisation]'),
    cols: [[t('Nom', 'Name'), 160], [t('Téléphone', 'Phone'), 120, 'text'], [t('E-mail', 'Email'), 190], [t('Disponibilités', 'Availability'), 150], [t('Mission', 'Role'), 160], [t('Heures données', 'Hours given'), 100, 'number'], [t('Depuis', 'Since'), 95, 'date']],
    rows: [['[…]', '', '', t('Week-ends', 'Weekends'), t('Accueil', 'Welcome desk'), 24, day(-300)], ['[…]', '', '', t('Mercredi', 'Wednesdays'), t('Aide aux devoirs', 'Homework club'), 40, day(-500)]],
    empty: 30,
    totals: [5],
  })),
  T('people', 'gradebook', ['Carnet de notes', 'Gradebook'], ['Notes par évaluation, coefficients et moyenne.', 'Marks per test, weights and average.'], (t) => ({
    sheet: t('Notes', 'Grades'),
    title: t('Carnet de notes — [classe] — [matière]', 'Gradebook — [class] — [subject]'),
    before: [(s) => {
      s.rows[1] = [t('Coefficients →', 'Weights →'), '1', '1', '2', '1', '3'];
      s.styles[1] = [{ bold: true, align: 'right' }, ...Array.from({ length: 5 }, () => ({ bg: '#fff7d6', align: 'center' }))];
    }],
    cols: [[t('Élève', 'Student'), 170], [t('Éval. 1', 'Test 1'), 70, 'number'], [t('Éval. 2', 'Test 2'), 70, 'number'], [t('Éval. 3', 'Test 3'), 70, 'number'], [t('Éval. 4', 'Test 4'), 70, 'number'], [t('Examen', 'Exam'), 70, 'number'], [t('Moyenne /20', 'Average /20'), 90, 'number'], [t('Rang', 'Rank'), 60, 'integer']],
    rows: ['[A]', '[B]', '[C]', '[D]', '[E]', '[F]'].map((n, k) => [n, ...[12, 14.5, 9, 16, 11].map((v) => String(Math.min(20, v + ((k * 3) % 5) - 2))), '', '']),
    empty: 20,
    formulas: { 6: (r) => `=IF(COUNT(B${r + 1}:F${r + 1})=0,"",ROUND(SUMPRODUCT(B${r + 1}:F${r + 1},$B$2:$F$2)/SUMIF(B${r + 1}:F${r + 1},"<>",$B$2:$F$2),2))`, 7: (r) => `=IF(G${r + 1}="","",RANK(G${r + 1},$G$4:$G$30))` },
    totals: [1, 2, 3, 4, 5, 6],
    totalFn: 'AVERAGE',
    totalLabel: t('Moyenne de la classe', 'Class average'),
    when: (f, l) => [{ range: RANGE(1, f, 6, l), type: 'lt', a: '10', style: { color: '#b91c1c' } }, { range: RANGE(1, f, 6, l), type: 'ge', a: '16', style: { color: '#15803d', bold: true } }],
  })),
  T('people', 'league-table', ['Classement de championnat', 'League table'], ['Matchs, victoires, nuls, défaites et points.', 'Played, won, drawn, lost and points.'], (t) => ({
    sheet: t('Classement', 'Table'),
    title: t('Classement — [compétition]', 'League table — [competition]'),
    sub: t('Victoire 3 pts, nul 1 pt.', 'Win 3 pts, draw 1 pt.'),
    cols: [[t('Équipe', 'Team'), 170], [t('J', 'P'), 50, 'integer'], [t('G', 'W'), 50, 'integer'], [t('N', 'D'), 50, 'integer'], [t('P', 'L'), 50, 'integer'], [t('Bp', 'GF'), 50, 'integer'], [t('Bc', 'GA'), 50, 'integer'], [t('Diff.', 'GD'), 60, 'integer'], [t('Points', 'Pts'), 70, 'integer'], [t('Rang', 'Pos'), 60, 'integer']],
    rows: [['[Équipe A]', 5, 3, 1, 4, 2], ['[Équipe B]', 3, 2, 0, 9, 4], ['[Équipe C]', 2, 1, 2, 6, 7], ['[Équipe D]', 1, 1, 3, 3, 8], ['[Équipe E]', 0, 2, 3, 2, 6], ['[Équipe F]', 4, 1, 0, 11, 5]].map(([n, w, d, l, gf, ga]) => [t(n, n.replace('Équipe', 'Team')), '', w, d, l, gf, ga, '', '', '']),
    formulas: { 1: (r) => `=C${r + 1}+D${r + 1}+E${r + 1}`, 7: (r) => `=F${r + 1}-G${r + 1}`, 8: (r) => `=3*C${r + 1}+D${r + 1}`, 9: (r) => `=RANK(I${r + 1},$I$5:$I$10)+COUNTIFS($I$5:$I$10,I${r + 1},$H$5:$H$10,">"&H${r + 1})` },
    when: (f, l) => [{ range: RANGE(9, f, 9, l), type: 'eq', a: '1', style: { bg: '#fde68a', bold: true } }],
  })),
  T('people', 'membership-fees', ['Suivi des cotisations', 'Membership fees'], ['Adhérents, montant, mode de paiement et retards.', 'Members, amount, payment method and arrears.'], (t) => ({
    sheet: t('Cotisations', 'Fees'),
    title: t('Cotisations [saison]', '[Season] membership fees'),
    cols: [[t('Adhérent', 'Member'), 170], [t('Formule', 'Plan'), 110], [t('Montant dû', 'Due'), 100, cur(t)], [t('Payé', 'Paid'), 100, cur(t)], [t('Reste dû', 'Balance'), 100, cur(t)], [t('Mode', 'Method'), 100], [t('Date', 'Date'), 95, 'date']],
    rows: [['[…]', t('Adulte', 'Adult'), 120, 120, '', t('Chèque', 'Cheque'), day(-20)], ['[…]', t('Jeune', 'Youth'), 80, 40, '', t('Espèces', 'Cash'), day(-15)], ['[…]', t('Famille', 'Family'), 200, '', '', '', '']],
    empty: 40,
    formulas: { 4: (r) => `=IF(C${r + 1}="","",C${r + 1}-N(D${r + 1}))` },
    totals: [2, 3, 4],
    when: (f, l) => [{ range: RANGE(4, f, 4, l), type: 'gt', a: '0', style: red }, { range: RANGE(4, f, 4, l), type: 'eq', a: '0', style: green }],
  })),
  T('people', 'payroll-summary', ['Récapitulatif des salaires', 'Payroll summary'], ['Brut, cotisations estimées, net et coût employeur.', 'Gross, estimated deductions, net and employer cost.'], (t) => ({
    sheet: t('Salaires', 'Payroll'),
    title: t('Salaires — [mois]', 'Payroll — [month]'),
    sub: t('Taux indicatifs : ajustez-les en C2 et E2 selon votre situation.', 'Indicative rates: adjust C2 and E2 to your situation.'),
    before: [(s) => {
      s.rows[2] = [t('Taux salarial', 'Employee rate'), '', '0.22', t('Taux patronal', 'Employer rate'), '0.42'];
      s.styles[2] = [{ bold: true }, {}, { bg: '#fff7d6', fmt: 'percent' }, { bold: true }, { bg: '#fff7d6', fmt: 'percent' }];
    }],
    cols: [[t('Salarié', 'Employee'), 170], [t('Brut', 'Gross'), 110, cur(t)], [t('Cotisations salariales', 'Employee deductions'), 140, cur(t)], [t('Net', 'Net'), 110, cur(t)], [t('Charges patronales', 'Employer contributions'), 140, cur(t)], [t('Coût total', 'Total cost'), 110, cur(t)]],
    rows: [['[A]', 3200], ['[B]', 2400], ['[C]', 1900]].map((x) => [...x, '', '', '', '']),
    empty: 10,
    formulas: { 2: (r) => `=IF(B${r + 1}="","",B${r + 1}*$C$3)`, 3: (r) => `=IF(B${r + 1}="","",B${r + 1}-C${r + 1})`, 4: (r) => `=IF(B${r + 1}="","",B${r + 1}*$E$3)`, 5: (r) => `=IF(B${r + 1}="","",B${r + 1}+E${r + 1})` },
    totals: [1, 2, 3, 4, 5],
  })),
];

export default [...TRACKING, ...LISTS, ...FINANCE, ...PEOPLE];
