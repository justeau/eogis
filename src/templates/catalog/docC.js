/** Text templates (3/3): reports, education, personal life, marketing and communication. */
import { def } from '../define';
import { cols, doc, fields, h1, h2, h3, hr, ol, p, pageBreak, quote, sp, strong, table, tasks, toc, ul } from '../build/doc';

const D = (cat, id, title, desc, build) => def('doc', cat, id, title, desc, build);
const X = '[…]';

/** Report with a cover page, contents and numbered sections. */
const report = (t, o) =>
  doc({ look: o.look || 'report', accent: o.accent, header: { right: o.title }, footer: { left: t('[Organisation]', '[Organisation]'), right: '{page} / {pages}' } }, [
    sp(),
    sp(),
    sp(),
    h1(o.title, { size: 30 }),
    p(o.subtitle || t('[Sous-titre ou période couverte]', '[Subtitle or period covered]'), { size: 15, color: '#555555', after: 30 }),
    fields([[t('Auteur', 'Author'), X], [t('Date', 'Date'), X], [t('Version', 'Version'), '1.0'], [t('Diffusion', 'Distribution'), o.distribution || X]], { borders: 'horizontal' }),
    pageBreak(),
    o.toc === false ? null : [toc(2), pageBreak()],
    o.sections.flatMap(([title, body], i) => [h2(`${i + 1}. ${title}`), ...(Array.isArray(body) ? body : [body]).map((x) => (typeof x === 'string' ? p(x, { align: 'justify' }) : x))]),
  ]);

const kpis = (t, rows) => table([[t('Indicateur', 'Indicator'), t('Objectif', 'Target'), t('Réalisé', 'Actual'), t('Écart', 'Variance')], ...rows], { widths: [3, 1, 1, 1], zebra: '#f5f7fa' });

const REPORTS = [
  D('reports', 'report-activity', ['Rapport d’activité', 'Activity report'], ['Bilan d’une période : faits marquants, chiffres, perspectives.', 'Review of a period: highlights, figures and outlook.'], (t) =>
    report(t, {
      title: t('Rapport d’activité [année]', '[Year] activity report'),
      sections: [
        [t('Le mot de la direction', 'Foreword'), t('[Quelques lignes sur l’année : contexte, fierté, remerciements.]', '[A few lines on the year: context, achievements, thanks.]')],
        [t('Faits marquants', 'Highlights'), ul([t('[Événement 1 — date]', '[Event 1 — date]'), t('[Événement 2 — date]', '[Event 2 — date]'), t('[Événement 3 — date]', '[Event 3 — date]')])],
        [t('Chiffres clés', 'Key figures'), kpis(t, [[t('[Chiffre d’affaires / bénéficiaires]', '[Revenue / beneficiaries]'), X, X, X], [t('[Effectif]', '[Headcount]'), X, X, X], [t('[Satisfaction]', '[Satisfaction]'), X, X, X]])],
        [t('Activités par pôle', 'Activities by team'), [h3(t('[Pôle 1]', '[Team 1]')), p(X), h3(t('[Pôle 2]', '[Team 2]')), p(X)]],
        [t('Perspectives', 'Outlook'), t('[Priorités et projets de l’année à venir.]', '[Priorities and projects for next year.]')],
      ],
    })
  ),
  D('reports', 'report-project', ['Rapport de projet', 'Project report'], ['Objectifs, réalisations, écarts et suites d’un projet.', 'A project’s goals, results, gaps and next steps.'], (t) =>
    report(t, {
      title: t('Rapport de projet — [Nom du projet]', 'Project report — [Project name]'),
      sections: [
        [t('Résumé', 'Summary'), t('[Le projet en cinq lignes : objectif, résultat, coût, délai.]', '[The project in five lines: goal, result, cost, time.]')],
        [t('Objectifs initiaux', 'Original goals'), ul([X, X])],
        [t('Réalisations', 'What was delivered'), table([[t('Livrable', 'Deliverable'), t('Prévu', 'Planned'), t('Livré', 'Delivered'), t('Commentaire', 'Comment')], [X, X, X, X], [X, X, X, X]])],
        [t('Budget et planning', 'Budget and schedule'), kpis(t, [[t('Budget (€)', 'Budget'), X, X, X], [t('Date de fin', 'End date'), X, X, X]])],
        [t('Difficultés rencontrées', 'Challenges'), p(X)],
        [t('Enseignements', 'Lessons learned'), ul([t('[Ce qu’on refera]', '[What we would do again]'), t('[Ce qu’on fera autrement]', '[What we would do differently]')])],
        [t('Suites', 'Next steps'), p(X)],
      ],
    })
  ),
  D('reports', 'report-internship', ['Rapport de stage', 'Internship report'], ['Structure classique attendue par les écoles.', 'The classic structure schools expect.'], (t) =>
    report(t, {
      title: t('Rapport de stage', 'Internship report'),
      subtitle: t('[Entreprise] — du [date] au [date]\n[Formation, établissement]', '[Company] — [date] to [date]\n[Course, school]'),
      look: 'academic',
      sections: [
        [t('Remerciements', 'Acknowledgements'), p(t('[Votre tuteur, l’équipe, l’école.]', '[Your supervisor, the team, the school.]'))],
        [t('Introduction', 'Introduction'), t('[Contexte du stage, objectifs, annonce du plan.]', '[Context, goals and outline.]')],
        [t('Présentation de l’entreprise', 'The company'), [h3(t('Activité et marché', 'Business and market')), p(X), h3(t('Organisation', 'Organisation')), p(X)]],
        [t('Missions réalisées', 'My assignments'), [h3(t('[Mission 1]', '[Assignment 1]')), p(t('[Objectif, démarche, résultat, outils utilisés.]', '[Goal, approach, result, tools used.]')), h3(t('[Mission 2]', '[Assignment 2]')), p(X)]],
        [t('Bilan', 'Review'), [h3(t('Compétences acquises', 'Skills gained')), ul([X, X]), h3(t('Difficultés et solutions', 'Difficulties and solutions')), p(X)]],
        [t('Conclusion', 'Conclusion'), t('[Ce que ce stage vous a apporté et votre projet professionnel.]', '[What you gained and your career plans.]')],
        [t('Annexes', 'Appendices'), ul([X])],
      ],
    })
  ),
  D('reports', 'report-incident', ['Rapport d’incident', 'Incident report'], ['Décrire un incident, ses causes et les mesures prises.', 'Describing an incident, its causes and actions taken.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Rapport d’incident n° [n]', 'Incident report no. [n]')),
      fields([[t('Date et heure', 'Date and time'), X], [t('Lieu', 'Place'), X], [t('Rédigé par', 'Written by'), X], [t('Gravité', 'Severity'), t('☐ Mineure  ☐ Modérée  ☐ Grave', '☐ Minor  ☐ Moderate  ☐ Serious')]], { borders: 'all' }),
      h2(t('Description des faits', 'What happened')),
      p(t('[Chronologie précise, sans interprétation.]', '[Precise timeline, without interpretation.]')),
      h2(t('Personnes concernées', 'People involved')),
      table([[t('Nom', 'Name'), t('Rôle', 'Role'), t('Conséquences', 'Consequences')], [X, X, X]]),
      h2(t('Causes identifiées', 'Causes identified')),
      ul([t('[Cause immédiate]', '[Immediate cause]'), t('[Cause profonde]', '[Root cause]')]),
      h2(t('Mesures prises', 'Actions taken')),
      table([[t('Mesure', 'Action'), t('Type', 'Type'), t('Responsable', 'Owner'), t('Date', 'Date')], [X, t('Immédiate', 'Immediate'), X, X], [X, t('Corrective', 'Corrective'), X, X], [X, t('Préventive', 'Preventive'), X, X]]),
    ])
  ),
  D('reports', 'market-study', ['Étude de marché', 'Market research'], ['Marché, clients, concurrents et opportunités.', 'Market, customers, competitors and opportunities.'], (t) =>
    report(t, {
      title: t('Étude de marché — [Produit ou secteur]', 'Market research — [Product or sector]'),
      sections: [
        [t('Synthèse', 'Executive summary'), ul([t('[Taille du marché]', '[Market size]'), t('[Tendance principale]', '[Main trend]'), t('[Opportunité retenue]', '[Opportunity]')])],
        [t('Le marché', 'The market'), t('[Taille, croissance, segments, réglementation. Citez vos sources.]', '[Size, growth, segments, regulation. Cite your sources.]')],
        [t('Les clients', 'Customers'), table([[t('Segment', 'Segment'), t('Besoin', 'Need'), t('Taille', 'Size'), t('Prêt à payer', 'Willingness to pay')], [X, X, X, X], [X, X, X, X]])],
        [t('La concurrence', 'Competition'), table([[t('Concurrent', 'Competitor'), t('Offre', 'Offer'), t('Prix', 'Price'), t('Forces', 'Strengths'), t('Faiblesses', 'Weaknesses')], [X, X, X, X, X], [X, X, X, X, X]])],
        [t('Analyse SWOT', 'SWOT analysis'), table([[t('Forces', 'Strengths'), t('Faiblesses', 'Weaknesses')], [X, X], [{ text: t('Opportunités', 'Opportunities'), bold: true, bg: '#e8eef7' }, { text: t('Menaces', 'Threats'), bold: true, bg: '#e8eef7' }], [X, X]])],
        [t('Recommandations', 'Recommendations'), ol([X, X])],
      ],
    })
  ),
  D('reports', 'business-plan', ['Business plan', 'Business plan'], ['Projet, marché, stratégie, équipe et prévisions financières.', 'Idea, market, strategy, team and financial forecasts.'], (t) =>
    report(t, {
      title: t('Business plan — [Nom de l’entreprise]', 'Business plan — [Company name]'),
      accent: '#0f766e',
      distribution: t('Confidentiel', 'Confidential'),
      sections: [
        [t('Résumé', 'Executive summary'), t('[Une page : le problème, votre solution, le marché, le modèle économique, l’équipe, le besoin de financement.]', '[One page: the problem, your solution, the market, business model, team and funding needed.]')],
        [t('Le projet', 'The business'), [h3(t('Problème', 'Problem')), p(X), h3(t('Solution', 'Solution')), p(X)]],
        [t('Marché et concurrence', 'Market and competition'), p(X)],
        [t('Stratégie commerciale', 'Go-to-market'), ul([t('**Cible :** […]', '**Target:** […]'), t('**Prix :** […]', '**Pricing:** […]'), t('**Canaux :** […]', '**Channels:** […]')])],
        [t('Équipe', 'Team'), table([[t('Nom', 'Name'), t('Rôle', 'Role'), t('Expérience', 'Background')], [X, X, X], [X, X, X]])],
        [t('Prévisions financières', 'Financial forecast'), table([['', t('Année 1', 'Year 1'), t('Année 2', 'Year 2'), t('Année 3', 'Year 3')], [t('Chiffre d’affaires', 'Revenue'), X, X, X], [t('Charges', 'Costs'), X, X, X], [t('Résultat', 'Profit'), X, X, X], [t('Trésorerie fin d’année', 'Closing cash'), X, X, X]], { widths: [2, 1, 1, 1] })],
        [t('Besoin de financement', 'Funding'), t('[Montant, utilisation des fonds, sources envisagées.]', '[Amount, use of funds, sources.]')],
      ],
    })
  ),
  D('reports', 'specifications', ['Cahier des charges', 'Requirements specification'], ['Besoin, fonctions attendues, contraintes et critères de réception.', 'Needs, required features, constraints and acceptance criteria.'], (t) =>
    report(t, {
      title: t('Cahier des charges — [Projet]', 'Requirements specification — [Project]'),
      sections: [
        [t('Contexte', 'Background'), p(X)],
        [t('Objectifs', 'Objectives'), ul([X, X])],
        [t('Périmètre', 'Scope'), table([[t('Inclus', 'In scope'), t('Exclu', 'Out of scope')], [X, X]])],
        [t('Besoins fonctionnels', 'Functional requirements'), table([[t('Réf.', 'Ref.'), t('Besoin', 'Requirement'), t('Priorité', 'Priority')], ['F1', X, t('Indispensable', 'Must have')], ['F2', X, t('Important', 'Should have')], ['F3', X, t('Souhaitable', 'Nice to have')]], { widths: [0.6, 4, 1.4] })],
        [t('Contraintes', 'Constraints'), ul([t('**Techniques :** […]', '**Technical:** […]'), t('**Réglementaires :** […]', '**Regulatory:** […]'), t('**Budget :** […]', '**Budget:** […]'), t('**Délais :** […]', '**Timing:** […]')])],
        [t('Critères de réception', 'Acceptance criteria'), ul([X])],
        [t('Modalités de réponse', 'How to respond'), t('[Contenu attendu des offres, date limite, critères de choix.]', '[Expected content of proposals, deadline, selection criteria.]')],
      ],
    })
  ),
  D('reports', 'commercial-proposal', ['Proposition commerciale', 'Sales proposal'], ['Comprendre le besoin, proposer une solution chiffrée.', 'Understanding the need and proposing a priced solution.'], (t) =>
    report(t, {
      title: t('Proposition commerciale', 'Proposal'),
      subtitle: t('Pour [Client] — [Objet]', 'For [Client] — [Subject]'),
      accent: '#c2410c',
      toc: false,
      sections: [
        [t('Votre besoin', 'Your needs'), t('[Reformulez le besoin du client avec ses mots.]', '[Restate the client’s need in their own words.]')],
        [t('Notre proposition', 'Our proposal'), [p(X), ul([X, X, X])]],
        [t('Planning', 'Timeline'), table([[t('Étape', 'Phase'), t('Contenu', 'Content'), t('Durée', 'Duration')], [X, X, X], [X, X, X]])],
        [t('Investissement', 'Investment'), table([[t('Poste', 'Item'), t('Quantité', 'Qty'), t('Prix unitaire HT', 'Unit price'), t('Total HT', 'Total')], [X, X, X, X], [X, X, X, X], [{ text: t('Total', 'Total'), bold: true, colspan: 3 }, { text: X, bold: true }]], { widths: [3, 0.8, 1.2, 1.2] })],
        [t('Pourquoi nous', 'Why us'), ul([t('[Référence similaire]', '[Similar reference]'), t('[Engagement]', '[Commitment]')])],
        [t('Conditions', 'Terms'), t('Offre valable [30] jours. [Conditions de paiement.]', 'Offer valid for [30] days. [Payment terms.]')],
      ],
    })
  ),
  D('reports', 'grant-application', ['Dossier de demande de subvention', 'Grant application'], ['Présenter un projet associatif à un financeur.', 'Presenting a non-profit project to a funder.'], (t) =>
    report(t, {
      title: t('Demande de subvention — [Projet]', 'Grant application — [Project]'),
      look: 'friendly',
      sections: [
        [t('L’association', 'The organisation'), fields([[t('Nom', 'Name'), X], [t('Objet', 'Purpose'), X], [t('Adhérents / bénévoles', 'Members / volunteers'), X], [t('Contact', 'Contact'), X]], { borders: 'horizontal' })],
        [t('Le projet', 'The project'), [p(t('[Description, public visé, lieu, dates.]', '[Description, audience, place, dates.]')), h3(t('Objectifs', 'Objectives')), ul([X, X])]],
        [t('Moyens', 'Resources'), p(t('[Humains, matériels, partenaires.]', '[People, equipment, partners.]'))],
        [t('Budget prévisionnel', 'Budget'), table([[t('Dépenses', 'Expenses'), t('Montant', 'Amount'), t('Recettes', 'Income'), t('Montant', 'Amount')], [X, X, t('Subvention demandée', 'Grant requested'), X], [X, X, t('Fonds propres', 'Own funds'), X], [{ text: t('Total', 'Total'), bold: true }, X, { text: t('Total', 'Total'), bold: true }, X]])],
        [t('Évaluation', 'Evaluation'), p(t('[Indicateurs qui permettront de mesurer le succès.]', '[Indicators that will measure success.]'))],
      ],
    })
  ),
  D('reports', 'audit-report', ['Rapport d’audit', 'Audit report'], ['Constats, niveau de risque et recommandations.', 'Findings, risk levels and recommendations.'], (t) =>
    report(t, {
      title: t('Rapport d’audit — [Périmètre]', 'Audit report — [Scope]'),
      sections: [
        [t('Synthèse', 'Summary'), t('[Conclusion générale et principaux risques.]', '[Overall conclusion and main risks.]')],
        [t('Périmètre et méthode', 'Scope and method'), p(X)],
        [t('Constats', 'Findings'), table([[t('N°', 'No.'), t('Constat', 'Finding'), t('Risque', 'Risk'), t('Recommandation', 'Recommendation')], ['1', X, t('Élevé', 'High'), X], ['2', X, t('Moyen', 'Medium'), X], ['3', X, t('Faible', 'Low'), X]], { widths: [0.4, 3, 0.9, 3] })],
        [t('Plan d’action', 'Action plan'), table([[t('Recommandation', 'Recommendation'), t('Responsable', 'Owner'), t('Échéance', 'Due')], [X, X, X]])],
      ],
    })
  ),
  D('reports', 'lessons-learned', ['Retour d’expérience', 'Lessons learned'], ['Ce qu’un projet ou un événement nous a appris.', 'What a project or event taught us.'], (t) =>
    doc({ look: 'modern' }, [
      h1(t('Retour d’expérience — [Projet ou événement]', 'Lessons learned — [Project or event]')),
      fields([[t('Date', 'Date'), X], [t('Participants', 'Participants'), X]], { borders: 'horizontal' }),
      h2(t('Rappel du contexte', 'Context')),
      p(X),
      h2(t('Ce qui a bien fonctionné', 'What worked')),
      ul([X, X]),
      h2(t('Ce qui a moins bien fonctionné', 'What did not work')),
      ul([X, X]),
      h2(t('Recommandations', 'Recommendations')),
      table([[t('Recommandation', 'Recommendation'), t('Pour qui', 'For whom'), t('Priorité', 'Priority')], [X, X, X]]),
    ])
  ),
  D('reports', 'communication-plan', ['Plan de communication', 'Communication plan'], ['Objectifs, cibles, messages, canaux et calendrier.', 'Goals, audiences, messages, channels and calendar.'], (t) =>
    report(t, {
      title: t('Plan de communication [année]', '[Year] communication plan'),
      toc: false,
      sections: [
        [t('Objectifs', 'Goals'), ul([X, X])],
        [t('Cibles et messages', 'Audiences and messages'), table([[t('Cible', 'Audience'), t('Message clé', 'Key message'), t('Ton', 'Tone')], [X, X, X], [X, X, X]])],
        [t('Canaux', 'Channels'), table([[t('Canal', 'Channel'), t('Fréquence', 'Frequency'), t('Responsable', 'Owner'), t('Indicateur', 'Metric')], [t('Newsletter', 'Newsletter'), t('Mensuelle', 'Monthly'), X, t('Taux d’ouverture', 'Open rate')], [t('Réseaux sociaux', 'Social media'), t('Hebdomadaire', 'Weekly'), X, t('Engagement', 'Engagement')], [t('Presse', 'Press'), t('Ponctuelle', 'As needed'), X, t('Retombées', 'Coverage')]])],
        [t('Calendrier', 'Calendar'), table([[t('Mois', 'Month'), t('Action', 'Action'), t('Canal', 'Channel')], [X, X, X], [X, X, X]])],
        [t('Budget', 'Budget'), p(X)],
      ],
    })
  ),
  D('reports', 'swot', ['Analyse SWOT', 'SWOT analysis'], ['Forces, faiblesses, opportunités et menaces sur une page.', 'Strengths, weaknesses, opportunities and threats on one page.'], (t) =>
    doc({ look: 'modern', landscape: true, margins: 1.5 }, [
      h1(t('Analyse SWOT — [Sujet]', 'SWOT analysis — [Subject]')),
      table(
        [
          [{ text: t('Forces (internes, positives)', 'Strengths (internal, positive)'), bg: '#dcfce7' }, { text: t('Faiblesses (internes, négatives)', 'Weaknesses (internal, negative)'), bg: '#fee2e2' }],
          [{ blocks: [ul([X, X, X])] }, { blocks: [ul([X, X, X])] }],
          [{ text: t('Opportunités (externes, positives)', 'Opportunities (external, positive)'), bold: true, bg: '#dbeafe' }, { text: t('Menaces (externes, négatives)', 'Threats (external, negative)'), bold: true, bg: '#fef3c7' }],
          [{ blocks: [ul([X, X, X])] }, { blocks: [ul([X, X, X])] }],
        ],
        { headColor: '#1f2328' }
      ),
      h2(t('Ce que nous en retenons', 'What we take from it')),
      p(X),
    ])
  ),
  D('reports', 'functional-specs', ['Spécifications fonctionnelles', 'Functional specification'], ['Écrans, règles de gestion et cas d’utilisation.', 'Screens, business rules and use cases.'], (t) =>
    report(t, {
      title: t('Spécifications fonctionnelles — [Application]', 'Functional specification — [Application]'),
      sections: [
        [t('Objet du document', 'Purpose'), p(X)],
        [t('Acteurs', 'Actors'), table([[t('Acteur', 'Actor'), t('Description', 'Description'), t('Droits', 'Permissions')], [X, X, X]])],
        [t('Cas d’utilisation', 'Use cases'), [h3(t('UC1 — [Nom]', 'UC1 — [Name]')), fields([[t('Acteur', 'Actor'), X], [t('Préconditions', 'Preconditions'), X], [t('Scénario nominal', 'Main flow'), X], [t('Alternatives', 'Alternatives'), X]], { borders: 'all' })]],
        [t('Règles de gestion', 'Business rules'), table([[t('Réf.', 'Ref.'), t('Règle', 'Rule')], ['RG1', X], ['RG2', X]], { widths: [0.6, 5] })],
        [t('Glossaire', 'Glossary'), ul([t('**[Terme]** : [définition]', '**[Term]**: [definition]')])],
      ],
    })
  ),
  D('reports', 'meeting-report-monthly', ['Rapport mensuel', 'Monthly report'], ['Chiffres du mois, faits marquants et priorités.', 'The month’s figures, highlights and priorities.'], (t) =>
    doc({ look: 'report', footer: { right: '{page} / {pages}' } }, [
      h1(t('Rapport mensuel — [mois année]', 'Monthly report — [month year]')),
      h2(t('En un coup d’œil', 'At a glance')),
      kpis(t, [[X, X, X, X], [X, X, X, X], [X, X, X, X]]),
      h2(t('Faits marquants', 'Highlights')),
      ul([X, X]),
      h2(t('Points d’attention', 'Watch points')),
      ul([X]),
      h2(t('Priorités du mois prochain', 'Priorities for next month')),
      ol([X, X, X]),
    ])
  ),
];

// ---- Education ----

const EDUCATION = [
  D('education', 'lesson-plan', ['Fiche de préparation de séance', 'Lesson plan'], ['Objectifs, déroulement minuté, matériel et évaluation.', 'Objectives, timed activities, materials and assessment.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Séance : [titre]', 'Lesson: [title]')),
      fields([[t('Niveau / classe', 'Level / class'), X], [t('Durée', 'Length'), t('[55 min]', '[55 min]')], [t('Séquence', 'Unit'), X]], { borders: 'horizontal' }),
      h2(t('Objectifs', 'Learning objectives')),
      p(t('À la fin de la séance, l’élève sera capable de :', 'By the end of the lesson, students will be able to:')),
      ul([X, X]),
      h2(t('Déroulement', 'Activities')),
      table([[t('Temps', 'Time'), t('Phase', 'Stage'), t('Activité de l’enseignant', 'Teacher'), t('Activité des élèves', 'Students'), t('Support', 'Resources')], ['5 min', t('Rappel', 'Warm-up'), X, X, X], ['15 min', t('Découverte', 'Discovery'), X, X, X], ['20 min', t('Entraînement', 'Practice'), X, X, X], ['10 min', t('Synthèse', 'Summary'), X, X, X], ['5 min', t('Évaluation', 'Check'), X, X, X]], { widths: [0.7, 1, 2, 2, 1.2] }),
      h2(t('Différenciation', 'Differentiation')),
      p(X),
      h2(t('Bilan de la séance', 'Reflection')),
      p(X),
    ])
  ),
  D('education', 'course-notes', ['Fiche de cours', 'Course notes'], ['Notions clés, définitions, exemples et à retenir.', 'Key ideas, definitions, examples and takeaways.'], (t) =>
    doc({ look: 'academic' }, [
      h1(t('[Matière] — [Chapitre]', '[Subject] — [Chapter]')),
      p(t('[Date] · [Enseignant]', '[Date] · [Teacher]'), { italic: true }),
      h2(t('Notions clés', 'Key concepts')),
      ul([t('**[Notion]** : [définition]', '**[Concept]**: [definition]'), t('**[Notion]** : [définition]', '**[Concept]**: [definition]')]),
      h2(t('Le cours', 'Notes')),
      h3('I. […]'),
      p(X),
      h3('II. […]'),
      p(X),
      h2(t('Exemple', 'Example')),
      quote(X),
      h2(t('À retenir', 'Remember')),
      table([[{ text: t('[La phrase ou la formule essentielle du chapitre]', '[The one sentence or formula to remember]'), bg: '#fff7d6' }]], { header: false, borders: 'outer' }),
    ])
  ),
  D('education', 'exercise-sheet', ['Fiche d’exercices', 'Worksheet'], ['Consignes, exercices numérotés et barème.', 'Instructions, numbered exercises and marks.'], (t) =>
    doc({ look: 'clean' }, [
      table([[t('Nom : ………………………', 'Name: ………………………'), t('Classe : ………', 'Class: ………'), t('Date : ………', 'Date: ………')]], { header: false, borders: 'none' }),
      h1(t('Exercices — [thème]', 'Worksheet — [topic]'), { align: 'center' }),
      p(t('*Consigne générale : [lisez attentivement, justifiez vos réponses…]*', '*Instructions: [read carefully, show your working…]*')),
      h2(t('Exercice 1 (4 points)', 'Exercise 1 (4 marks)')),
      p(X),
      p('……………………………………………………………………………………………'),
      h2(t('Exercice 2 (6 points)', 'Exercise 2 (6 marks)')),
      ol([X, X, X]),
      h2(t('Exercice 3 (10 points)', 'Exercise 3 (10 marks)')),
      p(X),
    ])
  ),
  D('education', 'revision-sheet', ['Fiche de révision', 'Revision sheet'], ['L’essentiel d’un chapitre sur une page.', 'A chapter’s essentials on one page.'], (t) =>
    doc({ look: 'modern', margins: 1.5 }, [
      h1(t('Révision — [Chapitre]', 'Revision — [Chapter]')),
      cols(2, [
        strong(t('Définitions', 'Definitions'), { color: '#0f766e' }),
        ul([X, X, X]),
        strong(t('Formules / dates clés', 'Key formulas / dates'), { color: '#0f766e' }),
        ul([X, X]),
        strong(t('Méthode', 'Method'), { color: '#0f766e' }),
        ol([X, X, X]),
        strong(t('Pièges à éviter', 'Common mistakes'), { color: '#0f766e' }),
        ul([X, X]),
        strong(t('Je m’entraîne', 'Practice'), { color: '#0f766e' }),
        tasks([X, X]),
      ]),
    ])
  ),
  D('education', 'thesis', ['Mémoire ou thèse', 'Dissertation or thesis'], ['Page de titre, sommaire, chapitres, bibliographie.', 'Title page, contents, chapters and bibliography.'], (t) =>
    doc({ look: 'academic', margins: { top: 2.5, right: 2.5, bottom: 2.5, left: 3 }, footer: { center: '{page}' } }, [
      sp(),
      p(t('[Université] — [UFR / école doctorale]', '[University] — [Faculty / department]'), { align: 'center' }),
      sp(),
      sp(),
      h1(t('[Titre du mémoire]', '[Thesis title]'), { align: 'center' }),
      p(t('[Sous-titre]', '[Subtitle]'), { align: 'center', size: 14 }),
      sp(),
      p(t('Mémoire présenté par [Prénom Nom]\nen vue de l’obtention du [diplôme]', 'A thesis submitted by [First Last]\nfor the degree of [degree]'), { align: 'center' }),
      sp(),
      p(t('Sous la direction de [Nom]\nSoutenu le [date]', 'Supervisor: [Name]\nDefended on [date]'), { align: 'center' }),
      pageBreak(),
      h2(t('Résumé', 'Abstract')),
      p(t('[300 mots maximum.] **Mots-clés :** [..., ..., ...]', '[300 words maximum.] **Keywords:** [..., ..., ...]'), { align: 'justify' }),
      pageBreak(),
      toc(3),
      pageBreak(),
      h1(t('Introduction', 'Introduction')),
      p(t('[Problématique, état de l’art, hypothèses, plan.]', '[Research question, literature, hypotheses, outline.]'), { align: 'justify' }),
      h1(t('Chapitre 1 — [Titre]', 'Chapter 1 — [Title]')),
      h2('1.1 […]'),
      p(X),
      h1(t('Chapitre 2 — [Titre]', 'Chapter 2 — [Title]')),
      h2('2.1 […]'),
      p(X),
      h1(t('Conclusion', 'Conclusion')),
      p(X),
      h1(t('Bibliographie', 'Bibliography')),
      p(t('[Nom, Prénom] ([année]). *[Titre]*. [Éditeur].', '[Surname, First name] ([year]). *[Title]*. [Publisher].')),
    ])
  ),
  D('education', 'essay-plan', ['Plan de dissertation', 'Essay plan'], ['Problématique, plan détaillé et arguments.', 'Question, detailed outline and arguments.'], (t) =>
    doc({ look: 'classic' }, [
      h1(t('Dissertation : « [sujet] »', 'Essay: “[question]”')),
      h2(t('Analyse du sujet', 'Understanding the question')),
      ul([t('**Termes clés :** […]', '**Key terms:** […]'), t('**Problématique :** […] ?', '**Central question:** […]?')]),
      h2(t('Introduction', 'Introduction')),
      ul([t('Accroche', 'Hook'), t('Présentation du sujet', 'Context'), t('Problématique', 'Question'), t('Annonce du plan', 'Outline')]),
      h2(t('I. [Première partie]', 'I. [First part]')),
      ul([[t('A. [Argument]', 'A. [Argument]'), [t('[Exemple]', '[Example]')]], [t('B. [Argument]', 'B. [Argument]'), [t('[Exemple]', '[Example]')]]]),
      h2(t('II. [Deuxième partie]', 'II. [Second part]')),
      ul([[t('A. [Argument]', 'A. [Argument]'), [t('[Exemple]', '[Example]')]], [t('B. [Argument]', 'B. [Argument]'), [t('[Exemple]', '[Example]')]]]),
      h2(t('III. [Troisième partie]', 'III. [Third part]')),
      ul([[t('A. [Argument]', 'A. [Argument]'), [t('[Exemple]', '[Example]')]], [t('B. [Argument]', 'B. [Argument]'), [t('[Exemple]', '[Example]')]]]),
      h2(t('Conclusion', 'Conclusion')),
      ul([t('Réponse à la problématique', 'Answer to the question'), t('Ouverture', 'Wider perspective')]),
    ])
  ),
  D('education', 'book-report', ['Fiche de lecture', 'Book report'], ['Auteur, résumé, personnages, thèmes et avis.', 'Author, summary, characters, themes and opinion.'], (t) =>
    doc({ look: 'elegant' }, [
      h1(t('Fiche de lecture', 'Book report')),
      fields([[t('Titre', 'Title'), X], [t('Auteur', 'Author'), X], [t('Année / éditeur', 'Year / publisher'), X], [t('Genre', 'Genre'), X]], { borders: 'horizontal' }),
      h2(t('L’auteur', 'About the author')),
      p(X),
      h2(t('Résumé', 'Summary')),
      p(X, { align: 'justify' }),
      h2(t('Personnages principaux', 'Main characters')),
      table([[t('Personnage', 'Character'), t('Description', 'Description')], [X, X], [X, X]], { widths: [1, 3] }),
      h2(t('Thèmes', 'Themes')),
      ul([X, X]),
      h2(t('Citation marquante', 'Memorable quote')),
      quote(t('« […] » (p. …)', '“[…]” (p. …)')),
      h2(t('Mon avis', 'My opinion')),
      p(X),
    ])
  ),
  D('education', 'lab-report', ['Compte rendu de TP', 'Lab report'], ['But, protocole, résultats, analyse et conclusion.', 'Aim, method, results, analysis and conclusion.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('TP n° [n] — [Titre]', 'Lab [n] — [Title]')),
      fields([[t('Binôme', 'Partners'), X], [t('Date', 'Date'), X]], { borders: 'horizontal' }),
      h2(t('But', 'Aim')),
      p(X),
      h2(t('Matériel', 'Equipment')),
      ul([X, X]),
      h2(t('Protocole', 'Method')),
      ol([X, X, X]),
      h2(t('Résultats', 'Results')),
      table([[t('Mesure', 'Trial'), t('Grandeur 1 (unité)', 'Quantity 1 (unit)'), t('Grandeur 2 (unité)', 'Quantity 2 (unit)')], ['1', '', ''], ['2', '', ''], ['3', '', '']]),
      h2(t('Analyse', 'Analysis')),
      p(t('[Interprétation, incertitudes, comparaison à la théorie.]', '[Interpretation, uncertainty, comparison with theory.]')),
      h2(t('Conclusion', 'Conclusion')),
      p(X),
    ])
  ),
  D('education', 'presentation-talk', ['Notes pour un exposé', 'Talk notes'], ['Plan minuté et notes de l’orateur.', 'Timed outline and speaker notes.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Exposé : [sujet]', 'Talk: [topic]')),
      fields([[t('Durée', 'Length'), t('[10 minutes]', '[10 minutes]')], [t('Public', 'Audience'), X]], { borders: 'horizontal' }),
      table([[t('Minute', 'Minute'), t('Partie', 'Section'), t('Ce que je dis', 'What I say'), t('Support', 'Slide')], ['0–1', t('Accroche', 'Hook'), X, '1'], ['1–4', t('Partie 1', 'Part 1'), X, '2–3'], ['4–7', t('Partie 2', 'Part 2'), X, '4–5'], ['7–9', t('Partie 3', 'Part 3'), X, '6'], ['9–10', t('Conclusion et questions', 'Conclusion and questions'), X, '7']], { widths: [0.7, 1.4, 4, 0.7] }),
      h2(t('Questions possibles', 'Likely questions')),
      ul([X, X]),
    ])
  ),
  D('education', 'bibliography', ['Bibliographie', 'Bibliography'], ['Références classées par type, format auteur-date.', 'References grouped by type, author-date style.'], (t) =>
    doc({ look: 'academic' }, [
      h1(t('Bibliographie', 'Bibliography')),
      h2(t('Ouvrages', 'Books')),
      p(t('[Nom, Prénom] ([année]). *[Titre]*. [Ville] : [Éditeur].', '[Surname, First name] ([year]). *[Title]*. [City]: [Publisher].'), { indent: 0.6 }),
      h2(t('Articles', 'Articles')),
      p(t('[Nom, P.] ([année]). [Titre de l’article]. *[Revue]*, [vol.]([n°]), [pages]. [DOI]', '[Surname, F.] ([year]). [Article title]. *[Journal]*, [vol.]([no.]), [pages]. [DOI]'), { indent: 0.6 }),
      h2(t('Sites web', 'Websites')),
      p(t('[Auteur ou organisme] ([année]). *[Titre de la page]*. [URL] (consulté le [date]).', '[Author or organisation] ([year]). *[Page title]*. [URL] (accessed [date]).'), { indent: 0.6 }),
    ])
  ),
];

// ---- Personal ----

const PERSONAL = [
  D('personal', 'recipe', ['Recette de cuisine', 'Recipe'], ['Ingrédients, étapes et astuces.', 'Ingredients, steps and tips.'], (t) =>
    doc({ look: 'elegant' }, [
      h1(t('[Nom de la recette]', '[Recipe name]')),
      table([[t('Pour [4] personnes', 'Serves [4]'), t('Préparation : [20] min', 'Prep: [20] min'), t('Cuisson : [30] min', 'Cook: [30] min'), t('Difficulté : ★☆☆', 'Difficulty: ★☆☆')]], { header: false, borders: 'horizontal' }),
      cols(2, [
        strong(t('Ingrédients', 'Ingredients'), { color: '#7a2e3a' }),
        tasks([t('[200 g de …]', '[200 g …]'), t('[2 …]', '[2 …]'), t('[1 c. à soupe de …]', '[1 tbsp …]'), t('[sel, poivre]', '[salt, pepper]')]),
        strong(t('Préparation', 'Method'), { color: '#7a2e3a' }),
        ol([t('[Préchauffer le four à 180 °C.]', '[Preheat the oven to 180 °C.]'), X, X, X]),
      ]),
      h2(t('Astuces', 'Tips')),
      p(X),
    ])
  ),
  D('personal', 'birth-announcement', ['Faire-part de naissance', 'Birth announcement'], ['Annoncer l’arrivée d’un bébé.', 'Announcing a new baby.'], (t) =>
    doc({ look: 'elegant', size: 'A5', margins: 1.5 }, [
      sp(),
      p(t('Nous avons la joie de vous annoncer la naissance de', 'We are delighted to announce the birth of'), { align: 'center', italic: true, size: 13 }),
      h1(t('[Prénom]', '[Name]'), { align: 'center', size: 36 }),
      p(t('le [date] à [heure]\n[poids] · [taille]', 'on [date] at [time]\n[weight] · [length]'), { align: 'center', size: 13 }),
      sp(),
      p('✦', { align: 'center', color: '#c08497', size: 18 }),
      sp(),
      p(t('[Prénoms des parents] et [frère / sœur]', '[Parents’ names] and [big brother / sister]'), { align: 'center' }),
      p(t('[Adresse ou e-mail]', '[Address or email]'), { align: 'center', size: 9.5, color: '#777777' }),
    ])
  ),
  D('personal', 'party-invitation', ['Invitation à une fête', 'Party invitation'], ['Anniversaire, crémaillère ou soirée.', 'Birthday, housewarming or get-together.'], (t) =>
    doc({ look: 'friendly', size: 'A5', margins: 1.5 }, [
      sp(),
      p(t('Vous êtes invités à', 'You’re invited to'), { align: 'center', size: 14, color: '#c2410c' }),
      h1(t('[Les 30 ans de Prénom]', '[Name’s 30th birthday]'), { align: 'center', size: 30 }),
      sp(),
      table([[{ text: t('📅 [Samedi 14 mars]\n🕖 [à partir de 19 h]\n📍 [Adresse]', '📅 [Saturday 14 March]\n🕖 [from 7 pm]\n📍 [Address]'), align: 'center' }]], { header: false, borders: 'none' }),
      sp(),
      p(t('[Thème, dress code, ce qu’il faut apporter]', '[Theme, dress code, what to bring]'), { align: 'center', italic: true }),
      p(t('Réponse souhaitée avant le [date] : [téléphone]', 'Please reply by [date]: [phone]'), { align: 'center', size: 10 }),
    ])
  ),
  D('personal', 'menu', ['Menu de repas', 'Dinner menu'], ['Menu de fête ou de restaurant.', 'A celebration or restaurant menu.'], (t) =>
    doc({ look: 'elegant', size: 'A5', margins: 1.8 }, [
      h1(t('Menu', 'Menu'), { align: 'center', size: 34 }),
      p(t('[Occasion, date]', '[Occasion, date]'), { align: 'center', italic: true }),
      hr(),
      strong(t('Entrée', 'Starter'), { align: 'center', color: '#7a2e3a' }),
      p(X, { align: 'center' }),
      strong(t('Plat', 'Main course'), { align: 'center', color: '#7a2e3a' }),
      p(X, { align: 'center' }),
      strong(t('Fromage', 'Cheese'), { align: 'center', color: '#7a2e3a' }),
      p(X, { align: 'center' }),
      strong(t('Dessert', 'Dessert'), { align: 'center', color: '#7a2e3a' }),
      p(X, { align: 'center' }),
      hr(),
      p(t('[Vins et boissons]', '[Wines and drinks]'), { align: 'center', italic: true, size: 10 }),
    ])
  ),
  D('personal', 'speech', ['Discours', 'Speech'], ['Mariage, départ en retraite, anniversaire : structure et repères.', 'Wedding, retirement or birthday: structure and cues.'], (t) =>
    doc({ look: 'classic', fontSize: 14 }, [
      h1(t('Discours — [occasion]', 'Speech — [occasion]')),
      p(t('*Durée visée : [3 à 5 minutes]. Les passages entre crochets sont des repères.*', '*Target length: [3 to 5 minutes]. Bracketed text is a cue.*'), { size: 10 }),
      h2(t('Ouverture', 'Opening')),
      p(t('[Remercier tout le monde d’être là. Se présenter en une phrase.]', '[Thank everyone for coming. Introduce yourself in one sentence.]')),
      h2(t('Une anecdote', 'A story')),
      p(t('[Un souvenir précis, drôle ou touchant, qui dit qui est la personne.]', '[A specific memory, funny or moving, that shows who the person is.]')),
      h2(t('Ce que je veux dire', 'The message')),
      p(t('[Ses qualités, ce qu’elle représente pour vous ou pour le groupe.]', '[Their qualities and what they mean to you or the group.]')),
      h2(t('Conclusion', 'Closing')),
      p(t('[Un vœu, puis inviter à lever son verre : « À [Prénom] ! »]', '[A wish, then a toast: “To [Name]!”]')),
    ])
  ),
  D('personal', 'classified-ad', ['Petite annonce', 'Classified ad'], ['Vendre, louer ou donner un objet.', 'Selling, renting or giving away an item.'], (t) =>
    doc({ look: 'clean', size: 'A5', margins: 1.2 }, [
      h1(t('À VENDRE : [objet]', 'FOR SALE: [item]'), { align: 'center', size: 26 }),
      p(t('[Prix] € — [à débattre]', '[Price] — [or nearest offer]'), { align: 'center', size: 18, bold: true, color: '#c2410c' }),
      ul([t('[Marque, modèle, année]', '[Brand, model, year]'), t('[État : très bon état, peu servi…]', '[Condition: very good, hardly used…]'), t('[Dimensions]', '[Size]'), t('[Raison de la vente]', '[Reason for sale]')]),
      p(t('À retirer à [ville].', 'Collection from [town].')),
      sp(),
      table([Array.from({ length: 6 }, () => ({ text: t('[Prénom]\n[06 00 00 00 00]', '[Name]\n[Phone]'), align: 'center', size: 8 }))], { header: false, borders: 'all' }),
    ])
  ),
  D('personal', 'travel-journal', ['Carnet de voyage', 'Travel journal'], ['Itinéraire, réservations, journal jour par jour.', 'Itinerary, bookings and a day-by-day journal.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Carnet de voyage — [Destination]', 'Travel journal — [Destination]')),
      p(t('Du [date] au [date] · avec [compagnons de route]', '[date] to [date] · with [travel companions]'), { italic: true }),
      h2(t('Réservations', 'Bookings')),
      table([[t('Quoi', 'What'), t('Date', 'Date'), t('Référence', 'Reference'), t('Contact', 'Contact')], [t('Vol aller', 'Outbound flight'), X, X, X], [t('Hébergement', 'Accommodation'), X, X, X], [t('Vol retour', 'Return flight'), X, X, X]]),
      h2(t('Itinéraire', 'Itinerary')),
      table([[t('Jour', 'Day'), t('Étape', 'Where'), t('À voir', 'To see')], ['1', X, X], ['2', X, X], ['3', X, X]], { widths: [0.5, 1.5, 4] }),
      h2(t('Journal', 'Journal')),
      h3(t('Jour 1 — [lieu]', 'Day 1 — [place]')),
      p(t('[Ce que nous avons vu, mangé, ressenti.]', '[What we saw, ate and felt.]')),
      h3(t('Jour 2 — [lieu]', 'Day 2 — [place]')),
      p(X),
    ])
  ),
  D('personal', 'wish-list', ['Liste de souhaits', 'Wish list'], ['Idées cadeaux avec liens et prix.', 'Gift ideas with links and prices.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Ma liste de souhaits', 'My wish list')),
      p(t('Pour [anniversaire, Noël, naissance…]', 'For [birthday, holidays, new baby…]'), { italic: true }),
      table([[t('Idée', 'Idea'), t('Où le trouver', 'Where'), t('Prix', 'Price'), t('Réservé par', 'Reserved by')], [X, X, X, ''], [X, X, X, ''], [X, X, X, ''], [X, X, X, '']], { widths: [2.5, 2, 0.8, 1.2] }),
    ])
  ),
  D('personal', 'emergency-sheet', ['Fiche de contacts d’urgence', 'Emergency contact sheet'], ['Numéros utiles et informations médicales à afficher.', 'Useful numbers and medical details to keep at hand.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('En cas d’urgence', 'In an emergency')),
      table([[t('Service', 'Service'), t('Numéro', 'Number')], [t('Urgences (Europe)', 'Emergency (Europe)'), '112'], [t('SAMU', 'Ambulance'), t('15', '[…]')], [t('Pompiers', 'Fire'), t('18', '[…]')], [t('Police', 'Police'), t('17', '[…]')], [t('Centre antipoison', 'Poison centre'), X]], { widths: [3, 2], headBg: '#fee2e2' }),
      h2(t('Personnes à prévenir', 'People to call')),
      table([[t('Nom', 'Name'), t('Lien', 'Relationship'), t('Téléphone', 'Phone')], [X, X, X], [X, X, X]]),
      h2(t('Informations médicales', 'Medical information')),
      fields([[t('Groupe sanguin', 'Blood group'), X], [t('Allergies', 'Allergies'), X], [t('Traitements', 'Medication'), X], [t('Médecin traitant', 'Doctor'), X]], { borders: 'horizontal' }),
      h2(t('La maison', 'The house')),
      fields([[t('Compteur d’eau', 'Water stopcock'), X], [t('Disjoncteur', 'Fuse box'), X], [t('Gaz', 'Gas'), X]], { borders: 'horizontal' }),
    ])
  ),
  D('personal', 'journal', ['Journal personnel', 'Personal journal'], ['Une page par jour : humeur, gratitude, objectifs.', 'One page a day: mood, gratitude, goals.'], (t) =>
    doc({ look: 'elegant' }, [
      h1(t('[Date]', '[Date]')),
      p(t('Humeur : ☀️ 🌤 ☁️ 🌧', 'Mood: ☀️ 🌤 ☁️ 🌧')),
      h2(t('Trois choses pour lesquelles je suis reconnaissant(e)', 'Three things I am grateful for')),
      ol(['', '', '']),
      h2(t('Mes priorités du jour', 'Today’s priorities')),
      tasks(['', '', '']),
      h2(t('Notes', 'Notes')),
      p(''),
    ])
  ),
];

// ---- Marketing and communication ----

const MARKETING = [
  D('marketing', 'press-release', ['Communiqué de presse', 'Press release'], ['Titre, chapeau, corps, citation et contact presse.', 'Headline, lead, body, quote and press contact.'], (t) =>
    doc({ look: 'report' }, [
      p(t('**COMMUNIQUÉ DE PRESSE** — [Ville], le [date]', '**PRESS RELEASE** — [City], [date]'), { color: '#1d4e89' }),
      p(t('Pour diffusion immédiate', 'For immediate release'), { size: 9, color: '#777777' }),
      h1(t('[Titre informatif et accrocheur]', '[Clear, catchy headline]')),
      p(t('**[Chapeau : qui, quoi, quand, où, pourquoi — en deux ou trois phrases.]**', '**[Lead: who, what, when, where, why — in two or three sentences.]**'), { align: 'justify' }),
      p(t('[Développement : détails, chiffres, contexte.]', '[Body: details, figures and context.]'), { align: 'justify' }),
      quote(t('« [Citation d’un responsable] », déclare [Prénom Nom], [fonction].', '“[Quote from a spokesperson],” said [First Last], [title].')),
      p(t('[Informations pratiques : dates, lieu, prix, lien.]', '[Practical details: dates, place, price, link.]')),
      hr(),
      strong(t('À propos de [Organisation]', 'About [Organisation]'), { size: 11 }),
      p(t('[Présentation en trois lignes.]', '[Three-line description.]'), { size: 10 }),
      strong(t('Contact presse', 'Press contact'), { size: 11 }),
      p(t('[Nom] · [téléphone] · [e-mail]', '[Name] · [phone] · [email]'), { size: 10 }),
    ])
  ),
  D('marketing', 'newsletter', ['Lettre d’information', 'Newsletter'], ['Édito, actualités, agenda et appel à l’action.', 'Editorial, news, events and call to action.'], (t) =>
    doc({ look: 'modern', margins: 1.6 }, [
      table([[{ blocks: [strong(t('[Nom de la lettre] · n° [n]', '[Newsletter name] · no. [n]'), { color: '#ffffff', size: 22, before: 0 }), p(t('[Mois année]', '[Month year]'), { color: '#ccfbf1' })], bg: '#0f766e' }]], { header: false, borders: 'none' }),
      h2(t('Édito', 'Editorial')),
      p(t('[Quelques lignes personnelles sur le mois écoulé.]', '[A few personal lines on the past month.]')),
      cols(2, [strong(t('[Actualité 1]', '[News 1]')), p(X), strong(t('[Actualité 2]', '[News 2]')), p(X), strong(t('[Actualité 3]', '[News 3]')), p(X)]),
      h2(t('Agenda', 'Coming up')),
      table([[t('Date', 'Date'), t('Événement', 'Event'), t('Lieu', 'Place')], [X, X, X], [X, X, X]]),
      table([[{ text: t('👉 [Appel à l’action : s’inscrire, participer, faire un don…]', '👉 [Call to action: sign up, join, donate…]'), bold: true, align: 'center', bg: '#ccfbf1' }]], { header: false, borders: 'none' }),
    ])
  ),
  D('marketing', 'blog-post', ['Article de blog', 'Blog post'], ['Titre, introduction, intertitres et conclusion.', 'Title, intro, subheadings and conclusion.'], (t) =>
    doc({ look: 'clean', fontSize: 11.5 }, [
      h1(t('[Titre qui promet un bénéfice clair]', '[Title promising a clear benefit]')),
      p(t('*[Temps de lecture : 5 min] · [Auteur] · [Date]*', '*[5-minute read] · [Author] · [Date]*'), { color: '#777777' }),
      p(t('[Introduction : le problème du lecteur, et ce qu’il saura à la fin.]', '[Intro: the reader’s problem and what they will know by the end.]')),
      h2(t('[Intertitre 1]', '[Subheading 1]')),
      p(X),
      h2(t('[Intertitre 2]', '[Subheading 2]')),
      p(X),
      ul([X, X, X]),
      h2(t('[Intertitre 3]', '[Subheading 3]')),
      p(X),
      h2(t('En résumé', 'In short')),
      p(t('[Les points clés et un appel à l’action.]', '[Key points and a call to action.]')),
    ])
  ),
  D('marketing', 'product-sheet', ['Fiche produit', 'Product sheet'], ['Bénéfices, caractéristiques et prix d’un produit.', 'A product’s benefits, specifications and price.'], (t) =>
    doc({ look: 'modern' }, [
      h1(t('[Nom du produit]', '[Product name]')),
      p(t('[Promesse en une phrase.]', '[One-sentence promise.]'), { size: 14, color: '#0f766e' }),
      h2(t('Pourquoi vous allez l’aimer', 'Why you will love it')),
      ul([t('**[Bénéfice 1]** — [explication]', '**[Benefit 1]** — [explanation]'), t('**[Bénéfice 2]** — [explication]', '**[Benefit 2]** — [explanation]'), t('**[Bénéfice 3]** — [explication]', '**[Benefit 3]** — [explanation]')]),
      h2(t('Caractéristiques', 'Specifications')),
      table([[t('Caractéristique', 'Feature'), t('Valeur', 'Value')], [t('Dimensions', 'Dimensions'), X], [t('Poids', 'Weight'), X], [t('Matériaux', 'Materials'), X], [t('Garantie', 'Warranty'), X]], { widths: [1, 2] }),
      h2(t('Prix', 'Price')),
      p(t('**[Prix] € TTC** — [disponibilité, livraison]', '**[Price]** — [availability, delivery]'), { size: 13 }),
    ])
  ),
  D('marketing', 'flyer', ['Flyer d’événement', 'Event flyer'], ['Une page A5 pour annoncer un événement.', 'One A5 page announcing an event.'], (t) =>
    doc({ look: 'friendly', size: 'A5', margins: 1.2 }, [
      table([[{ blocks: [strong(t('[NOM DE L’ÉVÉNEMENT]', '[EVENT NAME]'), { color: '#ffffff', size: 28, align: 'center', before: 10 }), p(t('[Accroche en une ligne]', '[One-line tagline]'), { align: 'center', color: '#ffedd5', size: 13, after: 10 })], bg: '#c2410c' }]], { header: false, borders: 'none' }),
      sp(),
      p(t('**[Samedi 12 avril] · [14 h – 18 h]**', '**[Saturday 12 April] · [2–6 pm]**'), { align: 'center', size: 15 }),
      p(t('[Lieu, adresse]', '[Venue, address]'), { align: 'center' }),
      sp(),
      ul([t('[Activité 1]', '[Activity 1]'), t('[Activité 2]', '[Activity 2]'), t('[Activité 3]', '[Activity 3]')]),
      sp(),
      p(t('Entrée [libre / x €] · Infos : [site ou téléphone]', 'Entry [free / price] · Info: [website or phone]'), { align: 'center', bold: true }),
    ])
  ),
  D('marketing', 'poster', ['Affiche', 'Poster'], ['Grand titre, visuel et informations pratiques.', 'Big headline, image area and practical details.'], (t) =>
    doc({ look: 'modern', size: 'A3', margins: 2 }, [
      h1(t('[TITRE DE L’AFFICHE]', '[POSTER HEADLINE]'), { align: 'center', size: 54 }),
      p(t('[Sous-titre]', '[Subheading]'), { align: 'center', size: 24, color: '#0f766e' }),
      table([[{ text: t('[Insérez ici une image : menu Insertion › Image]', '[Insert a picture here: Insert › Image]'), align: 'center', color: '#777777', bg: '#f1f5f9' }]], { header: false, borders: 'outer' }),
      sp(),
      p(t('**[Date] · [Heure] · [Lieu]**', '**[Date] · [Time] · [Place]**'), { align: 'center', size: 26 }),
      p(t('[Organisateur] · [site web]', '[Organiser] · [website]'), { align: 'center', size: 16 }),
    ])
  ),
  D('marketing', 'bio', ['Biographie professionnelle', 'Professional bio'], ['Trois longueurs : courte, moyenne et longue.', 'Three lengths: short, medium and long.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Biographie — [Prénom Nom]', 'Bio — [First Last]')),
      h2(t('Version courte (1 phrase)', 'Short (1 sentence)')),
      p(t('[Prénom Nom] est [fonction] chez [organisation], spécialiste de [domaine].', '[First Last] is [role] at [organisation] and an expert in [field].')),
      h2(t('Version moyenne (≈ 80 mots)', 'Medium (≈ 80 words)')),
      p(t('[Fonction actuelle, expertise, une réalisation marquante, une touche personnelle.]', '[Current role, expertise, one notable achievement, a personal touch.]')),
      h2(t('Version longue (≈ 200 mots)', 'Long (≈ 200 words)')),
      p(t('[Parcours, réalisations, engagements, publications, ce qui vous anime.]', '[Background, achievements, affiliations, publications, what drives you.]')),
    ])
  ),
];

export default [...REPORTS, ...EDUCATION, ...PERSONAL, ...MARKETING];
