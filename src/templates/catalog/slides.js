/** Presentation templates: decks of 5 to 9 slides built from slide kinds. */
import { def } from '../define';
import { deck } from '../build/slides';

/** P(category, id, [fr, en] title, [fr, en] description, deck options, t => slides) */
const P = (cat, id, title, desc, o, slides) => def('slides', cat, id, title, desc, (t) => deck(o, slides(t)));
const X = '[…]';
const months = (t, n = 6) => t('Janv.,Févr.,Mars,Avr.,Mai,Juin,Juil.,Août,Sept.,Oct.,Nov.,Déc.', 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec').split(',').slice(0, n);
const quarters = (t) => [t('T1', 'Q1'), t('T2', 'Q2'), t('T3', 'Q3'), t('T4', 'Q4')];
const thanks = (t, sub) => ({ kind: 'closing', title: t('Merci', 'Thank you'), subtitle: sub || t('Questions ?\n[prenom.nom@exemple.org]', 'Questions?\n[name@example.org]') });
const swot = (t) => ({
  kind: 'grid',
  title: t('Analyse SWOT', 'SWOT analysis'),
  items: [
    [t('Forces', 'Strengths'), t('[Ce que nous faisons mieux que les autres]', '[What we do better than others]')],
    [t('Faiblesses', 'Weaknesses'), t('[Ce qui nous freine]', '[What holds us back]')],
    [t('Opportunités', 'Opportunities'), t('[Tendances favorables du marché]', '[Favourable market trends]')],
    [t('Menaces', 'Threats'), t('[Risques extérieurs]', '[External risks]')],
  ],
});

// ---- Business ----

const BUSINESS = [
  P('business', 'pitch-deck', ['Pitch pour investisseurs', 'Investor pitch deck'], ['Problème, solution, marché, modèle, traction, équipe, levée.', 'Problem, solution, market, model, traction, team, ask.'], { theme: 'dark', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('[Nom de la start-up]', '[Start-up name]'), subtitle: t('[La promesse en une phrase]', '[The promise in one sentence]') },
    { kind: 'text', title: t('Le problème', 'The problem'), body: t('[Qui souffre, de quoi, et combien cela coûte aujourd’hui.]', '[Who suffers, from what, and what it costs today.]'), notes: t('Racontez une histoire réelle de client.', 'Tell a real customer story.') },
    { kind: 'cards', title: t('Notre solution', 'Our solution'), items: [[t('Simple', 'Simple'), X], [t('Rapide', 'Fast'), X], [t('Abordable', 'Affordable'), X]] },
    { kind: 'stats', title: t('Le marché', 'Market'), items: [['[5 Md€]', t('Marché total', 'Total market')], ['[800 M€]', t('Marché adressable', 'Serviceable market')], ['[40 M€]', t('Objectif à 5 ans', '5-year target')]] },
    { kind: 'bullets', title: t('Modèle économique', 'Business model'), items: [t('[Abonnement mensuel par utilisateur]', '[Monthly subscription per user]'), t('[Panier moyen : … €]', '[Average deal: …]'), t('[Marge brute : … %]', '[Gross margin: …%]')] },
    { kind: 'chart', title: t('Traction', 'Traction'), labels: months(t), series: [{ name: t('Clients', 'Customers'), values: [12, 19, 31, 46, 68, 95] }], chart: 'line' },
    { kind: 'team', title: t('L’équipe', 'The team'), items: [[t('[Prénom Nom]', '[First Last]'), t('Direction générale', 'CEO')], [t('[Prénom Nom]', '[First Last]'), t('Technique', 'CTO')], [t('[Prénom Nom]', '[First Last]'), t('Commercial', 'Sales')]] },
    { kind: 'stats', title: t('Nous levons [1,5 M€]', 'We are raising [$1.5M]'), items: [['40 %', t('Produit', 'Product')], ['35 %', t('Commercial', 'Sales')], ['25 %', t('Recrutements', 'Hiring')]] },
    thanks(t),
  ]),
  P('business', 'quarterly-review', ['Revue trimestrielle', 'Quarterly business review'], ['Résultats, indicateurs, faits marquants et priorités.', 'Results, KPIs, highlights and priorities.'], { theme: 'slate', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Revue du [T1 2026]', '[Q1 2026] review'), subtitle: t('[Équipe] — [date]', '[Team] — [date]') },
    { kind: 'stats', title: t('Le trimestre en chiffres', 'The quarter in numbers'), items: [['[+12 %]', t('Chiffre d’affaires', 'Revenue')], ['[94 %]', t('Satisfaction', 'Satisfaction')], ['[38]', t('Nouveaux clients', 'New customers')]] },
    { kind: 'chart', title: t('Ventes par mois', 'Sales by month'), labels: months(t, 3), series: [{ name: t('Objectif', 'Target'), values: [100, 110, 120] }, { name: t('Réalisé', 'Actual'), values: [96, 118, 131] }] },
    { kind: 'bullets', title: t('Faits marquants', 'Highlights'), items: [X, X, X] },
    { kind: 'compare', title: t('Bilan', 'Review'), left: [t('Ce qui a marché', 'What worked'), [X, X]], right: [t('À améliorer', 'To improve'), [X, X]] },
    { kind: 'agenda', title: t('Priorités du prochain trimestre', 'Next quarter priorities'), items: [X, X, X] },
    thanks(t),
  ]),
  P('business', 'annual-results', ['Résultats annuels', 'Annual results'], ['Chiffres de l’année, évolution et perspectives.', 'The year’s figures, trends and outlook.'], { theme: 'classic', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Résultats [année]', '[Year] results'), subtitle: t('[Organisation]', '[Organisation]') },
    { kind: 'stats', title: t('Chiffres clés', 'Key figures'), items: [[t('[12,4 M€]', '[€12.4M]'), t('Chiffre d’affaires', 'Revenue')], [t('[8,2 %]', '[8.2%]'), t('Marge nette', 'Net margin')], ['[140]', t('Collaborateurs', 'Employees')], [t('[+18 %]', '[+18%]'), t('Croissance', 'Growth')]] },
    { kind: 'chart', title: t('Évolution du chiffre d’affaires', 'Revenue trend'), labels: ['2022', '2023', '2024', '2025', '2026'], series: [{ name: t('CA (M€)', 'Revenue'), values: [7.1, 8.4, 9.6, 10.5, 12.4] }] },
    { kind: 'chart', title: t('Répartition par activité', 'Revenue by business line'), labels: [t('Services', 'Services'), t('Produits', 'Products'), t('Formation', 'Training')], series: [{ name: 'CA', values: [55, 35, 10] }], chart: 'pie' },
    { kind: 'timeline', title: t('L’année en dates', 'The year in dates'), items: [[t('Mars', 'March'), X], [t('Juin', 'June'), X], [t('Sept.', 'Sept'), X], [t('Déc.', 'Dec'), X]] },
    { kind: 'bullets', title: t('Perspectives', 'Outlook'), items: [X, X, X] },
    thanks(t),
  ]),
  P('business', 'company-profile', ['Présentation d’entreprise', 'Company profile'], ['Qui nous sommes, ce que nous faisons, nos références.', 'Who we are, what we do, our references.'], { theme: 'ocean', transition: 'push' }, (t) => [
    { kind: 'title', title: t('[Nom de l’entreprise]', '[Company name]'), subtitle: t('[Votre accroche]', '[Your tagline]') },
    { kind: 'text', title: t('Qui sommes-nous ?', 'Who we are'), body: t('[Fondée en …, nous aidons … à …]', '[Founded in …, we help … to …]') },
    { kind: 'stats', title: t('En quelques chiffres', 'At a glance'), items: [['[15]', t('ans d’expérience', 'years')], ['[250]', t('clients', 'clients')], ['[3]', t('implantations', 'offices')]] },
    { kind: 'cards', title: t('Nos métiers', 'What we do'), items: [[t('[Métier 1]', '[Service 1]'), X], [t('[Métier 2]', '[Service 2]'), X], [t('[Métier 3]', '[Service 3]'), X], [t('[Métier 4]', '[Service 4]'), X]] },
    { kind: 'quote', text: t('[Ce que dit un client satisfait de votre travail.]', '[What a happy client says about your work.]'), author: t('[Nom, fonction, entreprise]', '[Name, title, company]') },
    { kind: 'team', title: t('L’équipe dirigeante', 'Leadership'), items: [['[…]', t('Président', 'CEO')], ['[…]', t('Directrice des opérations', 'COO')], ['[…]', t('Directeur financier', 'CFO')], ['[…]', t('Directrice commerciale', 'CSO')]] },
    thanks(t, t('[site web] · [e-mail] · [téléphone]', '[website] · [email] · [phone]')),
  ]),
  P('business', 'sales-proposal', ['Proposition commerciale', 'Sales proposal'], ['Comprendre le besoin, proposer, chiffrer, conclure.', 'Understand the need, propose, price, close.'], { theme: 'terracotta', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Proposition pour [Client]', 'Proposal for [Client]'), subtitle: t('[Objet] — [date]', '[Subject] — [date]') },
    { kind: 'bullets', title: t('Ce que nous avons compris', 'What we heard'), items: [X, X, X] },
    { kind: 'steps', title: t('Notre démarche', 'Our approach'), items: [[t('Diagnostic', 'Assess'), X], [t('Conception', 'Design'), X], [t('Mise en œuvre', 'Deliver'), X], [t('Suivi', 'Support'), X]] },
    { kind: 'timeline', title: t('Planning', 'Timeline'), items: [[t('S1', 'Wk 1'), t('Lancement', 'Kick-off')], [t('S3', 'Wk 3'), t('Atelier', 'Workshop')], [t('S6', 'Wk 6'), t('Livraison', 'Delivery')], [t('S8', 'Wk 8'), t('Bilan', 'Review')]] },
    { kind: 'table', title: t('Investissement', 'Investment'), rows: [[t('Poste', 'Item'), t('Jours', 'Days'), t('Montant HT', 'Amount')], [t('Diagnostic', 'Assessment'), '3', '[…]'], [t('Mise en œuvre', 'Delivery'), '10', '[…]'], [t('Total', 'Total'), '13', '[…]']] },
    { kind: 'bullets', title: t('Pourquoi nous', 'Why us'), items: [t('[Référence similaire]', '[Similar reference]'), t('[Équipe dédiée]', '[Dedicated team]'), t('[Engagement de résultat]', '[Committed to results]')] },
    thanks(t, t('Prochaine étape : [validation le …]', 'Next step: [sign-off by …]')),
  ]),
  P('business', 'board-meeting', ['Conseil d’administration', 'Board meeting'], ['Ordre du jour, résultats, décisions à prendre.', 'Agenda, results and decisions needed.'], { theme: 'classic' }, (t) => [
    { kind: 'title', title: t('Conseil d’administration', 'Board meeting'), subtitle: '[date]' },
    { kind: 'agenda', title: t('Ordre du jour', 'Agenda'), items: [t('Approbation du dernier procès-verbal', 'Approval of minutes'), t('Résultats financiers', 'Financial results'), t('Projets en cours', 'Current projects'), t('Décisions à prendre', 'Decisions'), t('Questions diverses', 'Any other business')] },
    { kind: 'table', title: t('Résultats financiers', 'Financial results'), rows: [['', t('Budget', 'Budget'), t('Réel', 'Actual'), t('Écart', 'Variance')], [t('Produits', 'Income'), X, X, X], [t('Charges', 'Expenses'), X, X, X], [t('Résultat', 'Result'), X, X, X]] },
    { kind: 'bullets', title: t('Décisions à prendre', 'Decisions needed'), items: [t('[Résolution 1]', '[Resolution 1]'), t('[Résolution 2]', '[Resolution 2]')] },
    thanks(t, ''),
  ]),
  P('business', 'business-plan-deck', ['Business plan (présentation)', 'Business plan deck'], ['Le projet, le marché, la stratégie et les chiffres.', 'The idea, market, strategy and numbers.'], { theme: 'forest' }, (t) => [
    { kind: 'title', title: t('Business plan', 'Business plan'), subtitle: t('[Nom du projet]', '[Project name]') },
    { kind: 'text', title: t('Le projet', 'The project'), body: X },
    swot(t),
    { kind: 'cards', title: t('Stratégie', 'Strategy'), items: [[t('Cible', 'Target'), X], [t('Offre', 'Offer'), X], [t('Prix', 'Price'), X], [t('Canaux', 'Channels'), X]] },
    { kind: 'chart', title: t('Prévisions sur 3 ans', '3-year forecast'), labels: [t('Année 1', 'Year 1'), t('Année 2', 'Year 2'), t('Année 3', 'Year 3')], series: [{ name: t('Chiffre d’affaires', 'Revenue'), values: [120, 260, 410] }, { name: t('Charges', 'Costs'), values: [150, 230, 320] }] },
    { kind: 'stats', title: t('Besoin de financement', 'Funding needed'), items: [['[80 k€]', t('Investissements', 'Investment')], ['[40 k€]', t('Trésorerie', 'Working capital')]] },
    thanks(t),
  ]),
  P('business', 'strategy', ['Plan stratégique', 'Strategic plan'], ['Vision, ambitions, axes et feuille de route.', 'Vision, ambitions, priorities and roadmap.'], { theme: 'slate', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Plan stratégique [2026–2028]', 'Strategic plan [2026–2028]'), subtitle: '[Organisation]' },
    { kind: 'quote', text: t('[Notre vision : la phrase qui dit où nous voulons aller.]', '[Our vision: the sentence that says where we are going.]') },
    { kind: 'stats', title: t('Nos ambitions à 3 ans', 'Our 3-year goals'), items: [['[×2]', t('Chiffre d’affaires', 'Revenue')], ['[50 %]', t('À l’international', 'International')], ['[0]', t('Accident du travail', 'Workplace accidents')]] },
    { kind: 'cards', title: t('Quatre axes', 'Four priorities'), items: [[t('Clients', 'Customers'), X], [t('Offre', 'Offer'), X], [t('Équipes', 'People'), X], [t('Efficacité', 'Efficiency'), X]] },
    { kind: 'timeline', title: t('Feuille de route', 'Roadmap'), items: [['2026', X], ['2027', X], ['2028', X]] },
    thanks(t, ''),
  ]),
  P('business', 'budget-presentation', ['Présentation du budget', 'Budget presentation'], ['Budget prévisionnel, répartition et arbitrages.', 'Proposed budget, breakdown and trade-offs.'], { theme: 'light' }, (t) => [
    { kind: 'title', title: t('Budget [année]', '[Year] budget'), subtitle: t('Proposition au [comité]', 'Proposal to the [committee]') },
    { kind: 'stats', title: t('En résumé', 'Summary'), items: [['[2,4 M€]', t('Budget total', 'Total budget')], ['[+3 %]', t('Par rapport à N−1', 'vs last year')]] },
    { kind: 'chart', title: t('Répartition', 'Breakdown'), labels: [t('Personnel', 'Staff'), t('Fonctionnement', 'Operations'), t('Investissement', 'Capex'), t('Projets', 'Projects')], series: [{ name: t('Part', 'Share'), values: [55, 20, 15, 10] }], chart: 'pie' },
    { kind: 'table', title: t('Détail par poste', 'By line'), rows: [[t('Poste', 'Line'), t('N−1', 'Last year'), t('N', 'This year'), t('Évolution', 'Change')], [t('Personnel', 'Staff'), X, X, X], [t('Fonctionnement', 'Operations'), X, X, X], [t('Investissement', 'Capex'), X, X, X]] },
    { kind: 'bullets', title: t('Arbitrages proposés', 'Proposed trade-offs'), items: [X, X] },
    thanks(t, ''),
  ]),
  P('business', 'competitor-analysis', ['Analyse concurrentielle', 'Competitor analysis'], ['Positionnement, comparaison et différenciation.', 'Positioning, comparison and differentiation.'], { theme: 'contrast' }, (t) => [
    { kind: 'title', title: t('Analyse concurrentielle', 'Competitor analysis'), subtitle: t('[Marché]', '[Market]') },
    { kind: 'table', title: t('Comparatif', 'Comparison'), rows: [['', t('Nous', 'Us'), t('Concurrent A', 'Competitor A'), t('Concurrent B', 'Competitor B')], [t('Prix', 'Price'), X, X, X], [t('Qualité', 'Quality'), X, X, X], [t('Service', 'Service'), X, X, X], [t('Notoriété', 'Brand'), X, X, X]] },
    swot(t),
    { kind: 'bullets', title: t('Notre différence', 'Our edge'), items: [X, X, X] },
    thanks(t, ''),
  ]),
  P('business', 'customer-case', ['Étude de cas client', 'Customer case study'], ['Contexte, défi, solution et résultats chiffrés.', 'Context, challenge, solution and measured results.'], { theme: 'ocean' }, (t) => [
    { kind: 'title', title: t('Étude de cas : [Client]', 'Case study: [Client]'), subtitle: t('[Secteur]', '[Industry]') },
    { kind: 'text', title: t('Le contexte', 'Background'), body: X },
    { kind: 'text', title: t('Le défi', 'The challenge'), body: X },
    { kind: 'steps', title: t('La solution', 'The solution'), items: [[t('Étape 1', 'Step 1'), X], [t('Étape 2', 'Step 2'), X], [t('Étape 3', 'Step 3'), X]] },
    { kind: 'stats', title: t('Les résultats', 'The results'), items: [['[−30 %]', t('Coûts', 'Costs')], ['[×2]', t('Productivité', 'Productivity')], ['[6 mois]', t('Retour sur investissement', 'Payback')]] },
    { kind: 'quote', text: t('[Témoignage du client.]', '[Client testimonial.]'), author: t('[Nom, fonction]', '[Name, title]') },
  ]),
  P('business', 'partnership', ['Proposition de partenariat', 'Partnership proposal'], ['Pourquoi s’associer et ce que chacun y gagne.', 'Why partner up and what each side gains.'], { theme: 'forest', transition: 'push' }, (t) => [
    { kind: 'title', title: t('[Nous] × [Vous]', '[Us] × [You]'), subtitle: t('Proposition de partenariat', 'Partnership proposal') },
    { kind: 'text', title: t('L’idée', 'The idea'), body: X },
    { kind: 'compare', title: t('Ce que chacun apporte', 'What each brings'), left: [t('[Nous]', '[Us]'), [X, X]], right: [t('[Vous]', '[You]'), [X, X]] },
    { kind: 'cards', title: t('Ce que chacun y gagne', 'What each gains'), items: [[t('Pour vous', 'For you'), X], [t('Pour nous', 'For us'), X], [t('Pour nos clients', 'For our customers'), X]] },
    { kind: 'steps', title: t('Prochaines étapes', 'Next steps'), items: [[t('Rencontre', 'Meet'), X], [t('Pilote', 'Pilot'), X], [t('Accord', 'Agreement'), X]] },
    thanks(t),
  ]),
];

// ---- Projects ----

const PROJECTS = [
  P('projects', 'kickoff', ['Réunion de lancement', 'Project kick-off'], ['Objectifs, périmètre, équipe, planning et règles du jeu.', 'Goals, scope, team, schedule and ground rules.'], { theme: 'light', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Lancement du projet [Nom]', '[Project] kick-off'), subtitle: '[date]' },
    { kind: 'agenda', title: t('Au programme', 'Agenda'), items: [t('Pourquoi ce projet', 'Why this project'), t('Objectifs et périmètre', 'Goals and scope'), t('Équipe et rôles', 'Team and roles'), t('Planning', 'Schedule'), t('Fonctionnement', 'How we work')] },
    { kind: 'text', title: t('Pourquoi ce projet ?', 'Why this project?'), body: X },
    { kind: 'compare', title: t('Périmètre', 'Scope'), left: [t('Dans le projet', 'In scope'), [X, X, X]], right: [t('Hors projet', 'Out of scope'), [X, X]] },
    { kind: 'team', title: t('L’équipe', 'The team'), items: [['[…]', t('Sponsor', 'Sponsor')], ['[…]', t('Chef de projet', 'Project lead')], ['[…]', t('Référent métier', 'Business lead')], ['[…]', t('Référent technique', 'Tech lead')]] },
    { kind: 'timeline', title: t('Grandes étapes', 'Milestones'), items: [[t('Mars', 'March'), t('Cadrage', 'Scoping')], [t('Mai', 'May'), t('Conception', 'Design')], [t('Sept.', 'Sept'), t('Réalisation', 'Build')], [t('Déc.', 'Dec'), t('Mise en service', 'Go-live')]] },
    { kind: 'bullets', title: t('Comment nous travaillons', 'How we work'), items: [t('Point d’équipe chaque [lundi]', 'Team check-in every [Monday]'), t('Comité de pilotage [mensuel]', '[Monthly] steering committee'), t('Documents partagés dans [dossier]', 'Shared documents in [folder]')] },
    thanks(t, t('Questions et prochaines étapes', 'Questions and next steps')),
  ]),
  P('projects', 'status-report', ['Point d’avancement', 'Project status update'], ['Météo, avancement, risques et décisions attendues.', 'Status, progress, risks and decisions needed.'], { theme: 'slate' }, (t) => [
    { kind: 'title', title: t('Point d’avancement — [Projet]', 'Status update — [Project]'), subtitle: '[date]' },
    { kind: 'stats', title: t('Météo du projet', 'Project health'), items: [['🟢', t('Planning', 'Schedule')], ['🟠', t('Budget', 'Budget')], ['🟢', t('Qualité', 'Quality')]] },
    { kind: 'compare', title: t('Avancement', 'Progress'), left: [t('Fait', 'Done'), [X, X]], right: [t('À venir', 'Coming next'), [X, X]] },
    { kind: 'table', title: t('Risques', 'Risks'), rows: [[t('Risque', 'Risk'), t('Impact', 'Impact'), t('Action', 'Action')], [X, t('Élevé', 'High'), X], [X, t('Moyen', 'Medium'), X]] },
    { kind: 'bullets', title: t('Décisions attendues', 'Decisions needed'), items: [X, X] },
  ]),
  P('projects', 'steering-committee', ['Comité de pilotage', 'Steering committee'], ['Avancement, budget, risques et arbitrages.', 'Progress, budget, risks and trade-offs.'], { theme: 'classic', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Comité de pilotage n° [n]', 'Steering committee no. [n]'), subtitle: t('[Projet] — [date]', '[Project] — [date]') },
    { kind: 'agenda', title: t('Ordre du jour', 'Agenda'), items: [t('Avancement', 'Progress'), t('Budget', 'Budget'), t('Risques', 'Risks'), t('Arbitrages', 'Decisions')] },
    { kind: 'timeline', title: t('Jalons', 'Milestones'), items: [[t('✓ Janv.', '✓ Jan'), t('Cadrage', 'Scoping')], [t('✓ Mars', '✓ Mar'), t('Conception', 'Design')], [t('Juin', 'Jun'), t('Recette', 'Testing')], [t('Sept.', 'Sep'), t('Déploiement', 'Roll-out')]] },
    { kind: 'chart', title: t('Budget consommé', 'Budget spent'), labels: quarters(t), series: [{ name: t('Prévu', 'Planned'), values: [50, 120, 200, 260] }, { name: t('Réel', 'Actual'), values: [55, 130, 0, 0] }] },
    { kind: 'table', title: t('Arbitrages demandés', 'Decisions requested'), rows: [[t('Sujet', 'Topic'), t('Options', 'Options'), t('Recommandation', 'Recommendation')], [X, X, X], [X, X, X]] },
    thanks(t, ''),
  ]),
  P('projects', 'project-closure', ['Bilan de projet', 'Project closure'], ['Résultats, enseignements et remerciements.', 'Results, lessons learned and thanks.'], { theme: 'forest' }, (t) => [
    { kind: 'title', title: t('Bilan du projet [Nom]', '[Project] wrap-up'), subtitle: '[date]' },
    { kind: 'stats', title: t('Ce que nous avons livré', 'What we delivered'), items: [['[12]', t('livrables', 'deliverables')], ['[98 %]', t('du budget', 'of budget')], ['[+2 sem.]', t('de délai', 'delay')]] },
    { kind: 'compare', title: t('Enseignements', 'Lessons learned'), left: [t('À refaire', 'Keep doing'), [X, X]], right: [t('À changer', 'Change'), [X, X]] },
    { kind: 'bullets', title: t('Et maintenant ?', 'What next?'), items: [X, X] },
    thanks(t, t('Merci à toute l’équipe !', 'Thanks to the whole team!')),
  ]),
  P('projects', 'roadmap', ['Feuille de route produit', 'Product roadmap'], ['Maintenant, ensuite, plus tard.', 'Now, next, later.'], { theme: 'dark', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Feuille de route [Produit]', '[Product] roadmap'), subtitle: t('[Année]', '[Year]') },
    { kind: 'cards', title: t('Maintenant · Ensuite · Plus tard', 'Now · Next · Later'), items: [[t('Maintenant', 'Now'), X], [t('Ensuite', 'Next'), X], [t('Plus tard', 'Later'), X]] },
    { kind: 'timeline', title: t('Par trimestre', 'By quarter'), items: quarters(t).map((q) => [q, X]) },
    { kind: 'bullets', title: t('Ce que nous ne ferons pas', 'What we will not do'), items: [X, X] },
    thanks(t, t('Vos retours sont bienvenus', 'Feedback welcome')),
  ]),
  P('projects', 'retrospective', ['Rétrospective', 'Retrospective'], ['Ce qui a marché, ce qui coince, les actions.', 'What went well, what didn’t, actions.'], { theme: 'terracotta' }, (t) => [
    { kind: 'title', title: t('Rétrospective', 'Retrospective'), subtitle: t('[Sprint ou période]', '[Sprint or period]') },
    { kind: 'stats', title: t('La période en chiffres', 'The period in numbers'), items: [['[…]', t('livré', 'delivered')], ['[…]', t('incidents', 'incidents')], ['[…]/5', t('humeur de l’équipe', 'team mood')]] },
    { kind: 'grid', title: t('Notre tableau', 'Our board'), items: [[t('😀 Ce qui a marché', '😀 Went well'), X], [t('😕 Ce qui a coincé', '😕 Didn’t go well'), X], [t('💡 Idées', '💡 Ideas'), X], [t('🙏 Merci à…', '🙏 Thanks to…'), X]] },
    { kind: 'table', title: t('Nos actions', 'Our actions'), rows: [[t('Action', 'Action'), t('Qui', 'Who'), t('Quand', 'When')], [X, X, X], [X, X, X]] },
    thanks(t, t('Prochaine rétrospective : [date]', 'Next retrospective: [date]')),
  ]),
  P('projects', 'risk-review', ['Revue des risques', 'Risk review'], ['Cartographie, risques majeurs et plans d’action.', 'Risk map, top risks and action plans.'], { theme: 'contrast' }, (t) => [
    { kind: 'title', title: t('Revue des risques', 'Risk review'), subtitle: '[Projet]' },
    { kind: 'grid', title: t('Cartographie', 'Risk map'), items: [[t('Probable et grave', 'Likely, severe'), X], [t('Peu probable mais grave', 'Unlikely, severe'), X], [t('Probable mais limité', 'Likely, minor'), X], [t('Peu probable et limité', 'Unlikely, minor'), X]] },
    { kind: 'table', title: t('Risques majeurs', 'Top risks'), rows: [[t('Risque', 'Risk'), t('Probabilité', 'Likelihood'), t('Impact', 'Impact'), t('Réponse', 'Response')], [X, '4', '5', X], [X, '3', '4', X], [X, '2', '5', X]] },
    thanks(t, ''),
  ]),
  P('projects', 'change-management', ['Accompagnement du changement', 'Change management'], ['Pourquoi changer, ce qui change, comment on accompagne.', 'Why change, what changes, how we support it.'], { theme: 'ocean', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('[Nom du changement]', '[Name of the change]'), subtitle: t('Ce qui change pour vous', 'What it means for you') },
    { kind: 'text', title: t('Pourquoi changer ?', 'Why change?'), body: X },
    { kind: 'compare', title: t('Avant / après', 'Before / after'), left: [t('Aujourd’hui', 'Today'), [X, X]], right: [t('Demain', 'Tomorrow'), [X, X]] },
    { kind: 'steps', title: t('Comment on vous accompagne', 'How we will support you'), items: [[t('Informer', 'Inform'), X], [t('Former', 'Train'), X], [t('Accompagner', 'Support'), X], [t('Écouter', 'Listen'), X]] },
    { kind: 'timeline', title: t('Calendrier', 'Timeline'), items: [[t('Avril', 'April'), X], [t('Mai', 'May'), X], [t('Juin', 'June'), X]] },
    thanks(t, t('Vos questions : [contact]', 'Your questions: [contact]')),
  ]),
  P('projects', 'project-proposal', ['Proposition de projet', 'Project proposal'], ['Faire valider une idée de projet.', 'Getting a project idea approved.'], { theme: 'light' }, (t) => [
    { kind: 'title', title: t('[Nom du projet]', '[Project name]'), subtitle: t('Proposition — [auteur]', 'Proposal — [author]') },
    { kind: 'text', title: t('Le constat', 'The situation'), body: X },
    { kind: 'bullets', title: t('Objectifs', 'Objectives'), items: [X, X, X] },
    { kind: 'stats', title: t('Ressources demandées', 'Resources requested'), items: [['[45 k€]', t('Budget', 'Budget')], ['[3]', t('personnes', 'people')], ['[6 mois]', t('Durée', 'Duration')]] },
    { kind: 'stats', title: t('Bénéfices attendus', 'Expected benefits'), items: [['[−20 %]', t('Délais', 'Lead time')], ['[+15 %]', t('Satisfaction', 'Satisfaction')]] },
    thanks(t, t('Décision attendue le [date]', 'Decision needed by [date]')),
  ]),
  P('projects', 'sprint-review', ['Revue de sprint', 'Sprint review'], ['Ce qui a été livré, démonstration, prochain sprint.', 'What shipped, demo and next sprint.'], { theme: 'dark' }, (t) => [
    { kind: 'title', title: t('Revue du sprint [n]', 'Sprint [n] review'), subtitle: t('[dates]', '[dates]') },
    { kind: 'stats', title: t('Le sprint en chiffres', 'Sprint in numbers'), items: [['[21]', t('points livrés', 'points done')], ['[8]', t('histoires', 'stories')], ['[2]', t('anomalies corrigées', 'bugs fixed')]] },
    { kind: 'bullets', title: t('Livré', 'Shipped'), items: [X, X, X] },
    { kind: 'section', title: t('Démonstration', 'Demo'), subtitle: t('[Lien ou environnement]', '[Link or environment]') },
    { kind: 'bullets', title: t('Prochain sprint', 'Next sprint'), items: [X, X] },
  ]),
];

// ---- Training ----

const TRAINING = [
  P('training', 'training-course', ['Support de formation', 'Training course'], ['Objectifs, modules, exercices et évaluation.', 'Objectives, modules, exercises and assessment.'], { theme: 'light', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Formation : [thème]', 'Training: [topic]'), subtitle: t('[Formateur] — [date]', '[Trainer] — [date]') },
    { kind: 'bullets', title: t('Objectifs pédagogiques', 'Learning objectives'), items: [t('À la fin, vous saurez [faire …]', 'By the end you will be able to [do …]'), X, X] },
    { kind: 'agenda', title: t('Programme', 'Programme'), items: [t('Module 1 — [titre]', 'Module 1 — [title]'), t('Module 2 — [titre]', 'Module 2 — [title]'), t('Atelier pratique', 'Hands-on workshop'), t('Évaluation et bilan', 'Assessment and wrap-up')] },
    { kind: 'section', title: t('Module 1', 'Module 1'), subtitle: '[…]' },
    { kind: 'text', title: t('Notion clé', 'Key idea'), body: X },
    { kind: 'steps', title: t('La méthode en 3 temps', 'The 3-step method'), items: [['1', X], ['2', X], ['3', X]] },
    { kind: 'text', title: t('Exercice', 'Exercise'), body: t('[Consigne de l’exercice — 10 minutes]', '[Exercise instructions — 10 minutes]') },
    { kind: 'bullets', title: t('À retenir', 'Key takeaways'), items: [X, X, X] },
    thanks(t, t('Questionnaire de satisfaction : [lien]', 'Feedback form: [link]')),
  ]),
  P('training', 'onboarding-welcome', ['Accueil des nouveaux arrivants', 'New starter welcome'], ['L’organisation, les outils, les contacts utiles.', 'The organisation, tools and useful contacts.'], { theme: 'ocean', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Bienvenue chez [Organisation] !', 'Welcome to [Organisation]!'), subtitle: t('Votre guide de démarrage', 'Your getting-started guide') },
    { kind: 'text', title: t('Notre mission', 'Our mission'), body: X },
    { kind: 'cards', title: t('Nos valeurs', 'Our values'), items: [[t('[Valeur 1]', '[Value 1]'), X], [t('[Valeur 2]', '[Value 2]'), X], [t('[Valeur 3]', '[Value 3]'), X]] },
    { kind: 'timeline', title: t('Vos premières semaines', 'Your first weeks'), items: [[t('Jour 1', 'Day 1'), t('Accueil', 'Welcome')], [t('Semaine 1', 'Week 1'), t('Outils', 'Tools')], [t('Mois 1', 'Month 1'), t('Premiers objectifs', 'First goals')], [t('Mois 3', 'Month 3'), t('Bilan', 'Review')]] },
    { kind: 'table', title: t('Contacts utiles', 'Useful contacts'), rows: [[t('Pour…', 'For…'), t('Qui', 'Who'), t('Contact', 'Contact')], [t('Informatique', 'IT'), X, X], [t('RH', 'HR'), X, X], [t('Locaux', 'Facilities'), X, X]] },
    thanks(t, t('Ravis de vous compter parmi nous', 'Glad to have you with us')),
  ]),
  P('training', 'workshop', ['Atelier participatif', 'Interactive workshop'], ['Consignes, temps de travail, restitution.', 'Instructions, work time and report-back.'], { theme: 'terracotta' }, (t) => [
    { kind: 'title', title: t('Atelier : [thème]', 'Workshop: [topic]'), subtitle: t('[durée]', '[length]') },
    { kind: 'bullets', title: t('Règles du jeu', 'Ground rules'), items: [t('Tout le monde participe', 'Everyone takes part'), t('Pas de mauvaise idée', 'No bad ideas'), t('On respecte le temps', 'We keep to time')] },
    { kind: 'steps', title: t('Déroulé', 'Plan'), items: [[t('10 min', '10 min'), t('Inclusion', 'Check-in')], [t('30 min', '30 min'), t('Idées', 'Ideas')], [t('20 min', '20 min'), t('Vote', 'Vote')], [t('20 min', '20 min'), t('Plan d’action', 'Action plan')]] },
    { kind: 'text', title: t('À vous !', 'Your turn!'), body: t('[Question posée aux groupes]\n\nVous avez 30 minutes.', '[Question for the groups]\n\nYou have 30 minutes.'), size: 32 },
    { kind: 'table', title: t('Restitution', 'Report-back'), rows: [[t('Groupe', 'Group'), t('Idée principale', 'Main idea'), t('Prochaine étape', 'Next step')], ['1', X, X], ['2', X, X], ['3', X, X]] },
  ]),
  P('training', 'lecture', ['Cours magistral', 'Lecture'], ['Plan, notions, exemples et synthèse.', 'Outline, concepts, examples and summary.'], { theme: 'classic' }, (t) => [
    { kind: 'title', title: t('[Titre du cours]', '[Lecture title]'), subtitle: t('[Enseignant] · [établissement]', '[Lecturer] · [institution]') },
    { kind: 'agenda', title: t('Plan', 'Outline'), items: ['I. […]', 'II. […]', 'III. […]'] },
    { kind: 'section', title: 'I. […]' },
    { kind: 'text', title: t('Définition', 'Definition'), body: X },
    { kind: 'quote', text: t('[Citation d’un auteur de référence]', '[Quote from a key author]'), author: t('[Auteur, année]', '[Author, year]') },
    { kind: 'two', title: t('Exemple', 'Example'), left: [t('Cas A', 'Case A'), [X, X]], right: [t('Cas B', 'Case B'), [X, X]] },
    { kind: 'bullets', title: t('Synthèse', 'Summary'), items: [X, X, X] },
    { kind: 'bullets', title: t('Pour aller plus loin', 'Further reading'), items: [t('[Auteur, *Titre*, année]', '[Author, *Title*, year]'), X] },
  ]),
  P('training', 'thesis-defense', ['Soutenance', 'Thesis defence'], ['Problématique, méthode, résultats, conclusion.', 'Research question, method, results, conclusion.'], { theme: 'slate', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('[Titre du mémoire]', '[Thesis title]'), subtitle: t('[Prénom Nom] — sous la direction de [Nom]', '[First Last] — supervised by [Name]') },
    { kind: 'agenda', title: t('Plan', 'Outline'), items: [t('Contexte et problématique', 'Context and question'), t('Méthode', 'Method'), t('Résultats', 'Results'), t('Discussion', 'Discussion'), t('Conclusion', 'Conclusion')] },
    { kind: 'text', title: t('Problématique', 'Research question'), body: t('[Votre question de recherche]', '[Your research question]'), size: 30 },
    { kind: 'steps', title: t('Méthode', 'Method'), items: [[t('Collecte', 'Collect'), X], [t('Analyse', 'Analyse'), X], [t('Validation', 'Validate'), X]] },
    { kind: 'chart', title: t('Résultats', 'Results'), labels: [t('Groupe A', 'Group A'), t('Groupe B', 'Group B'), t('Groupe C', 'Group C')], series: [{ name: t('Mesure', 'Measure'), values: [42, 58, 71] }] },
    { kind: 'bullets', title: t('Discussion et limites', 'Discussion and limits'), items: [X, X] },
    { kind: 'bullets', title: t('Conclusion', 'Conclusion'), items: [X, X] },
    thanks(t, t('Merci de votre attention', 'Thank you for your attention')),
  ]),
  P('training', 'school-presentation', ['Exposé scolaire', 'School presentation'], ['Introduction, parties, conclusion et sources.', 'Introduction, parts, conclusion and sources.'], { theme: 'forest', transition: 'push' }, (t) => [
    { kind: 'title', title: t('[Sujet de l’exposé]', '[Topic]'), subtitle: t('[Prénoms] — [classe]', '[Names] — [class]') },
    { kind: 'agenda', title: t('Sommaire', 'Contents'), items: [t('Introduction', 'Introduction'), t('[Partie 1]', '[Part 1]'), t('[Partie 2]', '[Part 2]'), t('Conclusion', 'Conclusion')] },
    { kind: 'bullets', title: t('[Partie 1]', '[Part 1]'), items: [X, X, X] },
    { kind: 'stats', title: t('Le saviez-vous ?', 'Did you know?'), items: [['[…]', X], ['[…]', X]] },
    { kind: 'bullets', title: t('[Partie 2]', '[Part 2]'), items: [X, X, X] },
    { kind: 'text', title: t('Conclusion', 'Conclusion'), body: X },
    { kind: 'bullets', title: t('Sources', 'Sources'), items: [X, X] },
  ]),
  P('training', 'how-to', ['Tutoriel pas à pas', 'Step-by-step tutorial'], ['Expliquer une procédure en étapes simples.', 'Explaining a procedure in simple steps.'], { theme: 'light' }, (t) => [
    { kind: 'title', title: t('Comment [faire …]', 'How to [do …]'), subtitle: t('En [5] étapes', 'In [5] steps') },
    { kind: 'bullets', title: t('Ce qu’il vous faut', 'What you need'), items: [X, X] },
    ...[1, 2, 3, 4, 5].map((n) => ({ kind: 'text', title: t(`Étape ${n} — [action]`, `Step ${n} — [action]`), body: t('[Ce qu’il faut faire, et à quoi faire attention.]', '[What to do, and what to watch out for.]') })),
    { kind: 'bullets', title: t('En cas de souci', 'Troubleshooting'), items: [X, X] },
  ]),
  P('training', 'safety-briefing', ['Consignes de sécurité', 'Safety briefing'], ['Risques, équipements, conduite à tenir.', 'Hazards, equipment and what to do.'], { theme: 'contrast' }, (t) => [
    { kind: 'title', title: t('Consignes de sécurité', 'Safety briefing'), subtitle: t('[Site ou activité]', '[Site or activity]') },
    { kind: 'cards', title: t('Les risques', 'Hazards'), items: [[t('[Risque 1]', '[Hazard 1]'), X], [t('[Risque 2]', '[Hazard 2]'), X], [t('[Risque 3]', '[Hazard 3]'), X]] },
    { kind: 'bullets', title: t('Équipements obligatoires', 'Required equipment'), items: [t('[Casque]', '[Helmet]'), t('[Chaussures de sécurité]', '[Safety boots]'), t('[Gilet]', '[Hi-vis vest]')] },
    { kind: 'steps', title: t('En cas d’accident', 'In an accident'), items: [[t('Protéger', 'Protect'), X], [t('Alerter', 'Alert'), t('112', '112')], [t('Secourir', 'Help'), X]] },
    { kind: 'stats', title: t('Numéros d’urgence', 'Emergency numbers'), items: [['112', t('Urgences', 'Emergency')], ['[…]', t('Responsable sécurité', 'Safety officer')]] },
  ]),
  P('training', 'conference-talk', ['Conférence', 'Conference talk'], ['Une idée forte, des preuves, un appel à l’action.', 'One big idea, evidence and a call to action.'], { theme: 'dark', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('[Titre accrocheur]', '[Catchy title]'), subtitle: t('[Prénom Nom] · [événement]', '[First Last] · [event]') },
    { kind: 'quote', text: t('[Une question ou un chiffre qui surprend.]', '[A question or figure that surprises.]') },
    { kind: 'section', title: t('L’idée', 'The idea') },
    { kind: 'text', title: t('[Point 1]', '[Point 1]'), body: X },
    { kind: 'stats', title: t('Les preuves', 'The evidence'), items: [['[…]', X], ['[…]', X], ['[…]', X]] },
    { kind: 'text', title: t('[Point 2]', '[Point 2]'), body: X },
    { kind: 'closing', title: t('À vous de jouer', 'Your move'), subtitle: t('[Appel à l’action] · [contact]', '[Call to action] · [contact]') },
  ]),
  P('training', 'quiz', ['Quiz', 'Quiz'], ['Questions à choix multiples avec réponses.', 'Multiple-choice questions with answers.'], { theme: 'terracotta', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Quiz : [thème]', 'Quiz: [topic]'), subtitle: t('Prêts ?', 'Ready?') },
    ...[1, 2, 3].flatMap((n) => [
      { kind: 'grid', title: t(`Question ${n} : [question] ?`, `Question ${n}: [question]?`), items: [['A', X], ['B', X], ['C', X], ['D', X]] },
      { kind: 'text', title: t(`Réponse ${n}`, `Answer ${n}`), body: t('**[Bonne réponse]** — [explication]', '**[Correct answer]** — [explanation]'), size: 28 },
    ]),
    { kind: 'closing', title: t('Bravo !', 'Well done!'), subtitle: t('Comptez vos points', 'Count your points') },
  ]),
];

// ---- Marketing ----

const MARKETING = [
  P('marketing', 'product-launch', ['Lancement de produit', 'Product launch'], ['Le produit, pour qui, ses atouts, le prix et la date.', 'The product, who it is for, its strengths, price and date.'], { theme: 'dark', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Voici [Produit]', 'Introducing [Product]'), subtitle: t('[La promesse]', '[The promise]') },
    { kind: 'text', title: t('Le problème', 'The problem'), body: X },
    { kind: 'cards', title: t('Ce qui change', 'What changes'), items: [[t('[Atout 1]', '[Benefit 1]'), X], [t('[Atout 2]', '[Benefit 2]'), X], [t('[Atout 3]', '[Benefit 3]'), X]] },
    { kind: 'compare', title: t('Avant / avec [Produit]', 'Before / with [Product]'), left: [t('Avant', 'Before'), [X, X]], right: [t('Avec [Produit]', 'With [Product]'), [X, X]] },
    { kind: 'stats', title: t('Prix et disponibilité', 'Price and availability'), items: [['[29 €]', t('par mois', 'per month')], ['[1er avril]', t('disponible', 'available')]] },
    thanks(t, '[site web]'),
  ]),
  P('marketing', 'marketing-plan', ['Plan marketing', 'Marketing plan'], ['Objectifs, cibles, messages, canaux, budget, mesure.', 'Goals, audiences, messages, channels, budget, metrics.'], { theme: 'terracotta', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Plan marketing [année]', '[Year] marketing plan'), subtitle: '[Organisation]' },
    { kind: 'stats', title: t('Objectifs', 'Goals'), items: [['[+30 %]', t('Prospects', 'Leads')], ['[5 000]', t('Abonnés', 'Followers')], ['[2 %]', t('Conversion', 'Conversion')]] },
    { kind: 'cards', title: t('Nos cibles', 'Our audiences'), items: [[t('[Persona 1]', '[Persona 1]'), X], [t('[Persona 2]', '[Persona 2]'), X], [t('[Persona 3]', '[Persona 3]'), X]] },
    { kind: 'chart', title: t('Budget par canal', 'Budget by channel'), labels: [t('Réseaux sociaux', 'Social'), t('Recherche', 'Search'), t('Événements', 'Events'), t('Contenu', 'Content')], series: [{ name: t('Budget', 'Budget'), values: [30, 25, 25, 20] }], chart: 'pie' },
    { kind: 'timeline', title: t('Calendrier des campagnes', 'Campaign calendar'), items: quarters(t).map((q) => [q, X]) },
    { kind: 'table', title: t('Indicateurs', 'Metrics'), rows: [[t('Indicateur', 'Metric'), t('Cible', 'Target'), t('Fréquence', 'Frequency')], [t('Trafic', 'Traffic'), X, t('Hebdo', 'Weekly')], [t('Prospects', 'Leads'), X, t('Mensuel', 'Monthly')], [t('Ventes', 'Sales'), X, t('Mensuel', 'Monthly')]] },
  ]),
  P('marketing', 'brand-guidelines', ['Charte de marque', 'Brand guidelines'], ['Mission, ton, couleurs, typographie, à faire / à éviter.', 'Mission, voice, colours, type, do’s and don’ts.'], { theme: 'light' }, (t) => [
    { kind: 'title', title: t('Charte de marque', 'Brand guidelines'), subtitle: '[Marque]' },
    { kind: 'quote', text: t('[Notre mission en une phrase]', '[Our mission in one sentence]') },
    { kind: 'cards', title: t('Notre ton', 'Our voice'), items: [[t('Clair', 'Clear'), X], [t('Chaleureux', 'Warm'), X], [t('Expert', 'Expert'), X]] },
    { kind: 'table', title: t('Couleurs', 'Colours'), rows: [[t('Nom', 'Name'), t('Code', 'Code'), t('Usage', 'Use')], [t('Principale', 'Primary'), '#1D64C8', t('Titres, boutons', 'Headings, buttons')], [t('Secondaire', 'Secondary'), '#E76618', t('Accents', 'Accents')], [t('Texte', 'Text'), '#1F2328', t('Corps', 'Body')]] },
    { kind: 'compare', title: t('À faire / à éviter', 'Do / don’t'), left: [t('À faire', 'Do'), [X, X]], right: [t('À éviter', 'Don’t'), [X, X]] },
  ]),
  P('marketing', 'social-media-report', ['Bilan réseaux sociaux', 'Social media report'], ['Audience, engagement, meilleures publications.', 'Audience, engagement and top posts.'], { theme: 'ocean' }, (t) => [
    { kind: 'title', title: t('Réseaux sociaux — [mois]', 'Social media — [month]'), subtitle: '[Marque]' },
    { kind: 'stats', title: t('Le mois en chiffres', 'Month at a glance'), items: [[t('[12,4 k]', '[12.4k]'), t('Abonnés', 'Followers')], [t('[+6 %]', '[+6%]'), t('Croissance', 'Growth')], [t('[4,1 %]', '[4.1%]'), t('Engagement', 'Engagement')]] },
    { kind: 'chart', title: t('Abonnés par mois', 'Followers by month'), labels: months(t), series: [{ name: t('Abonnés', 'Followers'), values: [9.2, 9.8, 10.4, 11.1, 11.7, 12.4] }], chart: 'line' },
    { kind: 'cards', title: t('Meilleures publications', 'Top posts'), items: [['#1', X], ['#2', X], ['#3', X]] },
    { kind: 'bullets', title: t('Ce que nous allons tester', 'What we will try next'), items: [X, X] },
  ]),
  P('marketing', 'campaign-brief', ['Brief de campagne', 'Campaign brief'], ['Objectif, cible, message, livrables et calendrier.', 'Goal, audience, message, deliverables and timing.'], { theme: 'slate' }, (t) => [
    { kind: 'title', title: t('Brief : [campagne]', 'Brief: [campaign]'), subtitle: '[date]' },
    { kind: 'text', title: t('Objectif', 'Objective'), body: X },
    { kind: 'text', title: t('Cible', 'Audience'), body: X },
    { kind: 'quote', text: t('[Le message clé]', '[The key message]') },
    { kind: 'bullets', title: t('Livrables', 'Deliverables'), items: [X, X, X] },
    { kind: 'timeline', title: t('Calendrier', 'Timeline'), items: [[t('S1', 'Wk 1'), t('Brief', 'Brief')], [t('S3', 'Wk 3'), t('Créations', 'Creative')], [t('S5', 'Wk 5'), t('Lancement', 'Launch')], [t('S8', 'Wk 8'), t('Bilan', 'Review')]] },
  ]),
  P('marketing', 'customer-personas', ['Personas clients', 'Customer personas'], ['Qui sont vos clients, leurs besoins et freins.', 'Who your customers are, their needs and objections.'], { theme: 'forest' }, (t) => [
    { kind: 'title', title: t('Nos personas', 'Our personas'), subtitle: '[Produit]' },
    ...[1, 2, 3].map((n) => ({ kind: 'grid', title: t(`[Persona ${n}] — [âge, métier]`, `[Persona ${n}] — [age, job]`), items: [[t('Objectifs', 'Goals'), X], [t('Frustrations', 'Frustrations'), X], [t('Où le trouver', 'Where to reach them'), X], [t('Ce qui le convainc', 'What convinces them'), X]] })),
  ]),
  P('marketing', 'event-sponsorship', ['Dossier de partenariat', 'Sponsorship pack'], ['Offres de partenariat pour un événement.', 'Sponsorship packages for an event.'], { theme: 'terracotta', transition: 'fade' }, (t) => [
    { kind: 'title', title: '[Événement]', subtitle: t('Devenez partenaire', 'Become a sponsor') },
    { kind: 'stats', title: t('L’événement', 'The event'), items: [['[2 000]', t('visiteurs', 'visitors')], ['[3]', t('jours', 'days')], ['[40]', t('intervenants', 'speakers')]] },
    { kind: 'cards', title: t('Nos offres', 'Packages'), items: [[t('Bronze — [1 000 €]', 'Bronze — [$1,000]'), X], [t('Argent — [3 000 €]', 'Silver — [$3,000]'), X], [t('Or — [6 000 €]', 'Gold — [$6,000]'), X]] },
    thanks(t, '[contact]'),
  ]),
  P('marketing', 'pricing', ['Présentation des offres et tarifs', 'Plans and pricing'], ['Comparer vos formules et leurs prix.', 'Comparing your plans and prices.'], { theme: 'light', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Nos offres', 'Our plans'), subtitle: '[Produit]' },
    { kind: 'cards', title: t('Choisissez votre formule', 'Choose your plan'), items: [[t('Essentiel — [9 €/mois]', 'Basic — [$9/mo]'), X], [t('Pro — [29 €/mois]', 'Pro — [$29/mo]'), X], [t('Entreprise — [sur devis]', 'Enterprise — [contact us]'), X]] },
    { kind: 'table', title: t('Comparatif', 'Comparison'), rows: [['', t('Essentiel', 'Basic'), 'Pro', t('Entreprise', 'Enterprise')], [t('[Fonction 1]', '[Feature 1]'), '✓', '✓', '✓'], [t('[Fonction 2]', '[Feature 2]'), '—', '✓', '✓'], [t('[Fonction 3]', '[Feature 3]'), '—', '—', '✓'], [t('Support', 'Support'), t('E-mail', 'Email'), t('Prioritaire', 'Priority'), t('Dédié', 'Dedicated')]] },
    thanks(t, t('Essai gratuit : [lien]', 'Free trial: [link]')),
  ]),
  P('marketing', 'newsletter-recap', ['Actualités de l’équipe', 'Team news'], ['Les nouvelles du mois en quelques diapositives.', 'This month’s news in a few slides.'], { theme: 'ocean' }, (t) => [
    { kind: 'title', title: t('Les nouvelles de [mois]', 'News for [month]'), subtitle: '[Équipe]' },
    { kind: 'cards', title: t('À la une', 'Headlines'), items: [[X, X], [X, X], [X, X]] },
    { kind: 'team', title: t('Bienvenue à…', 'Welcome to…'), items: [['[…]', '[…]'], ['[…]', '[…]']] },
    { kind: 'agenda', title: t('À venir', 'Coming up'), items: [X, X, X] },
  ]),
  P('marketing', 'elevator-pitch', ['Pitch en 5 diapositives', 'Five-slide pitch'], ['Le plus court chemin pour convaincre.', 'The shortest path to convincing.'], { theme: 'contrast' }, (t) => [
    { kind: 'title', title: '[Nom]', subtitle: t('[Ce que vous faites, pour qui]', '[What you do, for whom]') },
    { kind: 'text', title: t('Le problème', 'Problem'), body: X, size: 30 },
    { kind: 'text', title: t('Notre solution', 'Solution'), body: X, size: 30 },
    { kind: 'stats', title: t('La preuve', 'Proof'), items: [['[…]', X], ['[…]', X]] },
    { kind: 'closing', title: t('Ce que nous demandons', 'Our ask'), subtitle: X },
  ]),
];

// ---- Events ----

const EVENTS = [
  P('events', 'event-programme', ['Programme d’événement', 'Event programme'], ['Accueil, programme, intervenants, infos pratiques.', 'Welcome, programme, speakers and practical info.'], { theme: 'dark', transition: 'fade' }, (t) => [
    { kind: 'title', title: '[Événement]', subtitle: t('[date] · [lieu]', '[date] · [venue]') },
    { kind: 'agenda', title: t('Programme', 'Programme'), items: [t('9:00 — Accueil', '9:00 — Welcome'), t('9:30 — [Conférence]', '9:30 — [Keynote]'), t('11:00 — [Table ronde]', '11:00 — [Panel]'), t('12:30 — Déjeuner', '12:30 — Lunch'), t('14:00 — [Ateliers]', '2:00 — [Workshops]')] },
    { kind: 'team', title: t('Les intervenants', 'Speakers'), items: [['[…]', '[…]'], ['[…]', '[…]'], ['[…]', '[…]'], ['[…]', '[…]']] },
    { kind: 'cards', title: t('Infos pratiques', 'Practical info'), items: [[t('Wi-Fi', 'Wi-Fi'), X], [t('Vestiaire', 'Cloakroom'), X], [t('Contact', 'Contact'), X]] },
    thanks(t, t('Bonne journée !', 'Enjoy the day!')),
  ]),
  P('events', 'awards', ['Remise de prix', 'Awards ceremony'], ['Catégories, nommés et lauréats.', 'Categories, nominees and winners.'], { theme: 'classic', transition: 'cover' }, (t) => [
    { kind: 'title', title: t('Trophées [année]', '[Year] awards'), subtitle: '[Organisation]' },
    ...[1, 2].flatMap((n) => [
      { kind: 'section', title: t(`Catégorie : [nom ${n}]`, `Category: [name ${n}]`) },
      { kind: 'cards', title: t('Les nommés', 'The nominees'), items: [['[…]', X], ['[…]', X], ['[…]', X]] },
      { kind: 'closing', title: t('[Lauréat]', '[Winner]'), subtitle: t('[Pourquoi ce prix]', '[Why they won]') },
    ]),
    thanks(t, t('Félicitations à tous !', 'Congratulations to all!')),
  ]),
  P('events', 'team-offsite', ['Séminaire d’équipe', 'Team offsite'], ['Programme, objectifs, ateliers et activités.', 'Programme, goals, workshops and activities.'], { theme: 'forest', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Séminaire [année]', '[Year] offsite'), subtitle: '[lieu]' },
    { kind: 'bullets', title: t('Nos objectifs', 'Our goals'), items: [X, X, X] },
    { kind: 'timeline', title: t('Programme', 'Schedule'), items: [['9:00', t('Bilan', 'Review')], ['11:00', t('Ateliers', 'Workshops')], ['14:00', t('Restitution', 'Report-back')], ['16:00', t('Activité', 'Activity')]] },
    { kind: 'cards', title: t('Ateliers', 'Workshops'), items: [['A', X], ['B', X], ['C', X]] },
    thanks(t, t('Bon séminaire !', 'Have a great day!')),
  ]),
  P('events', 'general-assembly', ['Assemblée générale', 'Annual general meeting'], ['Rapport moral, financier, votes et projets.', 'Reports, accounts, votes and plans.'], { theme: 'slate' }, (t) => [
    { kind: 'title', title: t('Assemblée générale [année]', '[Year] annual general meeting'), subtitle: '[Association]' },
    { kind: 'agenda', title: t('Ordre du jour', 'Agenda'), items: [t('Rapport moral', 'Chair’s report'), t('Rapport financier', 'Treasurer’s report'), t('Votes', 'Votes'), t('Projets', 'Plans'), t('Élections', 'Elections')] },
    { kind: 'stats', title: t('L’année en chiffres', 'The year in numbers'), items: [['[180]', t('adhérents', 'members')], ['[24]', t('événements', 'events')], ['[1 200]', t('heures de bénévolat', 'volunteer hours')]] },
    { kind: 'chart', title: t('Comptes', 'Accounts'), labels: [t('Cotisations', 'Fees'), t('Subventions', 'Grants'), t('Dons', 'Donations'), t('Événements', 'Events')], series: [{ name: t('Recettes', 'Income'), values: [9, 6, 2, 4] }], chart: 'pie' },
    { kind: 'bullets', title: t('Résolutions soumises au vote', 'Resolutions'), items: [X, X] },
    { kind: 'bullets', title: t('Nos projets', 'Our plans'), items: [X, X] },
    thanks(t, t('Merci aux bénévoles !', 'Thank you, volunteers!')),
  ]),
  P('events', 'fundraising', ['Appel aux dons', 'Fundraising appeal'], ['Cause, impact, objectif et comment donner.', 'Cause, impact, target and how to give.'], { theme: 'terracotta', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Ensemble pour [cause]', 'Together for [cause]'), subtitle: '[Association]' },
    { kind: 'quote', text: t('[Histoire d’une personne aidée]', '[Story of someone we helped]') },
    { kind: 'stats', title: t('Ce que vos dons permettent', 'What your gifts do'), items: [['20 €', X], ['50 €', X], ['100 €', X]] },
    { kind: 'stats', title: t('Notre objectif', 'Our target'), items: [['[25 000 €]', t('à collecter', 'to raise')], ['[31 déc.]', t('date limite', 'deadline')]] },
    { kind: 'closing', title: t('Je donne', 'Give now'), subtitle: t('[lien ou coordonnées bancaires]', '[link or details]') },
  ]),
  P('events', 'hackathon', ['Hackathon', 'Hackathon'], ['Défis, règles, jury, calendrier.', 'Challenges, rules, jury and schedule.'], { theme: 'dark', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Hackathon [nom]', '[Name] hackathon'), subtitle: t('48 heures pour [défi]', '48 hours to [challenge]') },
    { kind: 'cards', title: t('Les défis', 'Challenges'), items: [['#1', X], ['#2', X], ['#3', X]] },
    { kind: 'bullets', title: t('Règles', 'Rules'), items: [t('Équipes de 2 à 5', 'Teams of 2 to 5'), t('Code écrit sur place', 'Code written on site'), t('Démo de 3 minutes', '3-minute demo')] },
    { kind: 'table', title: t('Critères du jury', 'Judging criteria'), rows: [[t('Critère', 'Criterion'), t('Poids', 'Weight')], [t('Impact', 'Impact'), '30 %'], [t('Originalité', 'Originality'), '25 %'], [t('Réalisation', 'Execution'), '25 %'], [t('Présentation', 'Pitch'), '20 %']] },
    { kind: 'timeline', title: t('Calendrier', 'Schedule'), items: [[t('Ven. 18 h', 'Fri 6 pm'), t('Lancement', 'Kick-off')], [t('Sam.', 'Sat'), t('Code', 'Build')], [t('Dim. 14 h', 'Sun 2 pm'), t('Démos', 'Demos')], [t('Dim. 17 h', 'Sun 5 pm'), t('Prix', 'Awards')]] },
  ]),
  P('events', 'webinar', ['Webinaire', 'Webinar'], ['Intervenant, programme, contenu et questions.', 'Speaker, agenda, content and Q&A.'], { theme: 'ocean' }, (t) => [
    { kind: 'title', title: t('Webinaire : [thème]', 'Webinar: [topic]'), subtitle: '[date]' },
    { kind: 'bullets', title: t('Avant de commencer', 'Before we start'), items: [t('Micros coupés', 'Mics muted'), t('Questions dans le fil de discussion', 'Questions in the chat'), t('Enregistrement envoyé après', 'Recording sent afterwards')] },
    { kind: 'team', title: t('Votre intervenant', 'Your speaker'), items: [['[…]', '[…]']] },
    { kind: 'agenda', title: t('Au programme', 'Agenda'), items: [X, X, X] },
    { kind: 'text', title: X, body: X },
    { kind: 'closing', title: t('Vos questions', 'Your questions'), subtitle: X },
  ]),
  P('events', 'farewell', ['Pot de départ', 'Farewell'], ['Hommage à un collègue qui part.', 'A tribute to a departing colleague.'], { theme: 'terracotta', transition: 'cover' }, (t) => [
    { kind: 'title', title: t('Merci [Prénom] !', 'Thank you [Name]!'), subtitle: t('[années] ans d’aventure', '[years] years together') },
    { kind: 'timeline', title: t('Son parcours', 'The journey'), items: [['[2014]', t('Arrivée', 'Joined')], ['[2018]', X], ['[2022]', X], ['[2026]', t('Nouvelle aventure', 'New adventure')]] },
    { kind: 'stats', title: t('En chiffres', 'By the numbers'), items: [['[…]', t('cafés', 'coffees')], ['[…]', t('projets', 'projects')], ['[…]', t('fous rires', 'laughs')]] },
    { kind: 'quote', text: t('[Un mot des collègues]', '[A word from the team]'), author: t('L’équipe', 'The team') },
    { kind: 'closing', title: t('Bonne route !', 'Good luck!'), subtitle: '' },
  ]),
  P('events', 'open-day', ['Journée portes ouvertes', 'Open day'], ['Découvrir un établissement ou une entreprise.', 'Discovering a school or company.'], { theme: 'light', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('Bienvenue à [établissement]', 'Welcome to [institution]'), subtitle: t('Journée portes ouvertes', 'Open day') },
    { kind: 'stats', title: t('En bref', 'In brief'), items: [['[1 200]', t('élèves', 'students')], ['[96 %]', t('de réussite', 'pass rate')], ['[30]', t('clubs', 'clubs')]] },
    { kind: 'cards', title: t('Nos formations', 'Our courses'), items: [[X, X], [X, X], [X, X]] },
    { kind: 'agenda', title: t('Programme de la journée', 'Today'), items: [t('10:00 — Visite', '10:00 — Tour'), t('11:00 — Rencontre avec les enseignants', '11:00 — Meet the teachers'), t('14:00 — Ateliers', '2:00 — Workshops')] },
    thanks(t, t('Inscriptions : [lien]', 'Applications: [link]')),
  ]),
];

// ---- Personal ----

const PERSONAL = [
  P('personal', 'photo-album', ['Album souvenir', 'Memory album'], ['Un voyage ou un événement en images et en mots.', 'A trip or event in pictures and words.'], { theme: 'dark', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('[Notre voyage en …]', '[Our trip to …]'), subtitle: '[dates]' },
    { kind: 'timeline', title: t('L’itinéraire', 'The route'), items: [[t('J1', 'Day 1'), X], [t('J3', 'Day 3'), X], [t('J5', 'Day 5'), X], [t('J7', 'Day 7'), X]] },
    { kind: 'section', title: t('[Étape 1]', '[Stop 1]'), subtitle: t('Insérez vos photos : Insertion › Image', 'Add your photos: Insert › Image') },
    { kind: 'section', title: t('[Étape 2]', '[Stop 2]'), subtitle: t('Insérez vos photos : Insertion › Image', 'Add your photos: Insert › Image') },
    { kind: 'quote', text: t('[Le meilleur moment du voyage]', '[Best moment of the trip]') },
    { kind: 'closing', title: t('À la prochaine !', 'Until next time!'), subtitle: '' },
  ]),
  P('personal', 'birthday', ['Anniversaire', 'Birthday tribute'], ['Souvenirs et messages pour un anniversaire.', 'Memories and messages for a birthday.'], { theme: 'terracotta', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Joyeux anniversaire [Prénom] !', 'Happy birthday [Name]!'), subtitle: t('[âge] ans', '[age]') },
    { kind: 'timeline', title: t('Une vie en quelques dates', 'A life in a few dates'), items: [['[…]', X], ['[…]', X], ['[…]', X], ['[…]', X]] },
    { kind: 'cards', title: t('Vos messages', 'Your messages'), items: [['[…]', X], ['[…]', X], ['[…]', X]] },
    { kind: 'closing', title: t('À [Prénom] !', 'To [Name]!'), subtitle: '🎂' },
  ]),
  P('personal', 'wedding', ['Mariage', 'Wedding slideshow'], ['Notre histoire, le programme et les remerciements.', 'Our story, the day’s plan and thanks.'], { theme: 'classic', transition: 'fade' }, (t) => [
    { kind: 'title', title: t('[Prénom] & [Prénom]', '[Name] & [Name]'), subtitle: '[date]' },
    { kind: 'timeline', title: t('Notre histoire', 'Our story'), items: [[t('[année]', '[year]'), t('Rencontre', 'We met')], [t('[année]', '[year]'), t('Premier voyage', 'First trip')], [t('[année]', '[year]'), t('La demande', 'The proposal')], [t('[année]', '[year]'), t('Le grand jour', 'The big day')]] },
    { kind: 'agenda', title: t('Le programme', 'The day'), items: [t('15:00 — Cérémonie', '3 pm — Ceremony'), t('17:00 — Vin d’honneur', '5 pm — Drinks'), t('20:00 — Dîner', '8 pm — Dinner'), t('23:00 — Soirée dansante', '11 pm — Dancing')] },
    { kind: 'closing', title: t('Merci d’être là', 'Thank you for being here'), subtitle: '' },
  ]),
  P('personal', 'family-reunion', ['Réunion de famille', 'Family reunion'], ['Arbre, nouvelles de chacun, programme.', 'Family tree, everyone’s news and the plan.'], { theme: 'forest' }, (t) => [
    { kind: 'title', title: t('La famille [Nom] se retrouve', 'The [Name] family reunion'), subtitle: '[date] · [lieu]' },
    { kind: 'team', title: t('Les branches de la famille', 'Family branches'), items: [['[…]', '[…]'], ['[…]', '[…]'], ['[…]', '[…]'], ['[…]', '[…]']] },
    { kind: 'cards', title: t('Les nouvelles', 'News'), items: [[t('Naissances', 'Births'), X], [t('Mariages', 'Weddings'), X], [t('Diplômes', 'Graduations'), X]] },
    { kind: 'agenda', title: t('Le programme', 'Plan'), items: [X, X, X] },
  ]),
  P('personal', 'trip-plan', ['Projet de voyage', 'Trip plan'], ['Destination, budget, itinéraire, à préparer.', 'Destination, budget, itinerary and to-dos.'], { theme: 'ocean', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Cap sur [destination] !', 'Off to [destination]!'), subtitle: '[dates]' },
    { kind: 'stats', title: t('En bref', 'At a glance'), items: [['[10]', t('jours', 'days')], ['[4]', t('voyageurs', 'travellers')], ['[3 200 €]', t('budget', 'budget')]] },
    { kind: 'timeline', title: t('Itinéraire', 'Itinerary'), items: [[t('J1–3', 'Days 1–3'), X], [t('J4–6', 'Days 4–6'), X], [t('J7–10', 'Days 7–10'), X]] },
    { kind: 'chart', title: t('Budget', 'Budget'), labels: [t('Transport', 'Travel'), t('Logement', 'Lodging'), t('Repas', 'Food'), t('Activités', 'Activities')], series: [{ name: t('Budget', 'Budget'), values: [900, 1200, 700, 400] }], chart: 'pie' },
    { kind: 'bullets', title: t('À préparer', 'To do'), items: [t('Passeports', 'Passports'), t('Assurance', 'Insurance'), t('Réservations', 'Bookings')] },
  ]),
  P('personal', 'book-club', ['Club de lecture', 'Book club'], ['Le livre du mois, questions et prochain titre.', 'Book of the month, questions and next pick.'], { theme: 'classic' }, (t) => [
    { kind: 'title', title: t('Club de lecture', 'Book club'), subtitle: t('[Titre] — [Auteur]', '[Title] — [Author]') },
    { kind: 'text', title: t('L’auteur', 'The author'), body: X },
    { kind: 'quote', text: t('[Un passage marquant]', '[A striking passage]'), author: t('[p. …]', '[p. …]') },
    { kind: 'bullets', title: t('Questions pour la discussion', 'Discussion questions'), items: [X, X, X] },
    { kind: 'closing', title: t('Le mois prochain', 'Next month'), subtitle: t('[Titre] — [Auteur]', '[Title] — [Author]') },
  ]),
  P('personal', 'association-intro', ['Présentation d’association', 'Club or charity introduction'], ['Mission, activités, comment nous rejoindre.', 'Mission, activities and how to join.'], { theme: 'forest', transition: 'fade' }, (t) => [
    { kind: 'title', title: '[Association]', subtitle: t('[Notre raison d’être]', '[Why we exist]') },
    { kind: 'cards', title: t('Nos activités', 'What we do'), items: [[X, X], [X, X], [X, X]] },
    { kind: 'stats', title: t('Nous en chiffres', 'Us in numbers'), items: [['[…]', t('membres', 'members')], ['[…]', t('ans', 'years')], ['[…]', t('événements par an', 'events a year')]] },
    { kind: 'steps', title: t('Nous rejoindre', 'Join us'), items: [[t('Venir nous voir', 'Visit'), X], [t('Adhérer', 'Sign up'), X], [t('Participer', 'Take part'), X]] },
    thanks(t, '[contact]'),
  ]),
  P('personal', 'goals-vision', ['Mes objectifs de l’année', 'My goals for the year'], ['Tableau de vision et objectifs personnels.', 'A vision board and personal goals.'], { theme: 'contrast', transition: 'push' }, (t) => [
    { kind: 'title', title: t('Mon année [2026]', 'My [2026]'), subtitle: t('Objectifs et intentions', 'Goals and intentions') },
    { kind: 'quote', text: t('[Mon mot pour cette année]', '[My word for this year]') },
    { kind: 'grid', title: t('Quatre domaines', 'Four areas'), items: [[t('Santé', 'Health'), X], [t('Travail', 'Work'), X], [t('Proches', 'People'), X], [t('Loisirs', 'Fun'), X]] },
    { kind: 'timeline', title: t('Trimestre par trimestre', 'Quarter by quarter'), items: quarters(t).map((q) => [q, X]) },
  ]),
  P('personal', 'memorial', ['Hommage', 'Memorial tribute'], ['Rendre hommage à un proche disparu.', 'Honouring a loved one.'], { theme: 'slate', transition: 'fade' }, (t) => [
    { kind: 'title', title: '[Prénom Nom]', subtitle: '[année] – [année]' },
    { kind: 'timeline', title: t('Une vie', 'A life'), items: [['[…]', X], ['[…]', X], ['[…]', X]] },
    { kind: 'quote', text: t('[Une phrase qu’il ou elle aimait dire]', '[Something they liked to say]') },
    { kind: 'cards', title: t('Nos souvenirs', 'Our memories'), items: [['[…]', X], ['[…]', X], ['[…]', X]] },
    { kind: 'closing', title: t('Merci pour tout', 'Thank you for everything'), subtitle: '' },
  ]),
];

export default [...BUSINESS, ...PROJECTS, ...TRAINING, ...MARKETING, ...EVENTS, ...PERSONAL];
