/** Text templates (2/3): minutes and agendas, procedures, contracts and policies. */
import { def } from '../define';
import { doc, fields, h1, h2, h3, hr, ol, p, signatures, table, tasks, toc, ul } from '../build/doc';
import { legalNotice, minutes } from './docKit';

const D = (cat, id, title, desc, build) => def('doc', cat, id, title, desc, build);
const X = '[…]';

// ---- Minutes and agendas ----

const M = (id, title, desc, o) => D('minutes', id, title, desc, (t) => minutes(t, o(t)));

const MINUTES = [
  M('minutes-meeting', ['Compte rendu de réunion', 'Meeting minutes'], ['Participants, points abordés, décisions et actions.', 'Attendees, topics, decisions and actions.'], (t) => ({
    title: t('Compte rendu — [Objet de la réunion]', 'Minutes — [Meeting subject]'),
    agenda: [t('[Point 1]', '[Item 1]'), t('[Point 2]', '[Item 2]'), t('[Point 3]', '[Item 3]'), t('Questions diverses', 'Any other business')],
  })),
  M('minutes-team-weekly', ['Réunion d’équipe hebdomadaire', 'Weekly team meeting'], ['Tour de table, priorités, blocages.', 'Round table, priorities and blockers.'], (t) => ({
    title: t('Réunion d’équipe — semaine [n°]', 'Team meeting — week [no.]'),
    agenda: [t('Tour de table : avancées de la semaine', 'Round table: progress this week'), t('Priorités de la semaine à venir', 'Priorities for next week'), t('Blocages et besoins d’aide', 'Blockers and help needed'), t('Informations générales', 'General information')],
  })),
  M('minutes-steering', ['Comité de pilotage', 'Steering committee'], ['Avancement, budget, risques et arbitrages d’un projet.', 'A project’s progress, budget, risks and decisions.'], (t) => ({
    title: t('Comité de pilotage n° [n] — [Projet]', 'Steering committee no. [n] — [Project]'),
    extraFields: [[t('Météo du projet', 'Project status'), t('☐ Vert  ☐ Orange  ☐ Rouge', '☐ Green  ☐ Amber  ☐ Red')]],
    agenda: [t('Avancement depuis le dernier comité', 'Progress since the last meeting'), t('Planning et jalons', 'Schedule and milestones'), t('Budget consommé / restant', 'Budget spent / remaining'), t('Risques et points d’attention', 'Risks and issues'), t('Arbitrages demandés', 'Decisions needed')],
  })),
  M('minutes-board', ['Conseil d’administration', 'Board meeting minutes'], ['Quorum, délibérations et votes.', 'Quorum, resolutions and votes.'], (t) => ({
    title: t('Procès-verbal du conseil d’administration du [date]', 'Minutes of the board meeting of [date]'),
    extraFields: [[t('Quorum', 'Quorum'), t('[n] administrateurs présents ou représentés sur [n] — le quorum est atteint.', '[n] of [n] directors present or represented — quorum reached.')]],
    agenda: [t('Approbation du procès-verbal précédent', 'Approval of the previous minutes'), t('[Délibération 1] — vote : [pour / contre / abstention]', '[Resolution 1] — vote: [for / against / abstain]'), t('[Délibération 2] — vote : [pour / contre / abstention]', '[Resolution 2] — vote: [for / against / abstain]'), t('Questions diverses', 'Any other business')],
  })),
  M('minutes-general-assembly', ['Assemblée générale d’association', 'Annual general meeting'], ['Rapports moral et financier, votes, élections.', 'Reports, accounts, votes and elections.'], (t) => ({
    title: t('Assemblée générale ordinaire du [date] — [Association]', 'Annual general meeting of [date] — [Organisation]'),
    extraFields: [[t('Membres présents ou représentés', 'Members present or represented'), t('[n] sur [n] inscrits', '[n] of [n] members')]],
    agenda: [t('Rapport moral du président', 'Chair’s report'), t('Rapport financier et approbation des comptes', 'Treasurer’s report and approval of accounts'), t('Vote du budget prévisionnel', 'Vote on next year’s budget'), t('Fixation de la cotisation', 'Membership fee'), t('Élection des membres du bureau', 'Election of officers'), t('Questions diverses', 'Any other business')],
  })),
  M('minutes-site', ['Compte rendu de chantier', 'Site meeting report'], ['Visite de chantier : avancement par lot, réserves, sécurité.', 'Site visit: progress by trade, snags and safety.'], (t) => ({
    title: t('Compte rendu de chantier n° [n] — [Opération]', 'Site meeting report no. [n] — [Project]'),
    extraFields: [[t('Météo', 'Weather'), '[…]'], [t('Effectifs sur site', 'Workers on site'), '[…]']],
    people: [[t('[Maître d’ouvrage]', '[Client]'), '[…]', t('Présent', 'Present')], [t('[Maître d’œuvre]', '[Architect / engineer]'), '[…]', t('Présent', 'Present')], [t('[Entreprise lot 01]', '[Contractor, package 01]'), '[…]', t('Présent', 'Present')]],
    agenda: [t('Avancement par lot', 'Progress by package'), t('Planning', 'Schedule'), t('Réserves et non-conformités', 'Snags and non-conformities'), t('Hygiène et sécurité', 'Health and safety'), t('Prochaine visite', 'Next visit')],
  })),
  M('minutes-client-visit', ['Compte rendu de visite client', 'Client visit report'], ['Besoins exprimés, opportunités et suites à donner.', 'Needs expressed, opportunities and follow-up.'], (t) => ({
    title: t('Visite client — [Entreprise], [date]', 'Client visit — [Company], [date]'),
    extraFields: [[t('Interlocuteurs', 'Contacts'), '[…]'], [t('Commercial', 'Account manager'), '[…]']],
    agenda: [t('Contexte et actualité du client', 'Client background and news'), t('Besoins exprimés', 'Needs expressed'), t('Offre présentée', 'Offer presented'), t('Objections et réponses', 'Objections and answers'), t('Opportunités', 'Opportunities')],
  })),
  M('minutes-retrospective', ['Rétrospective d’équipe', 'Team retrospective'], ['Ce qui a marché, ce qui coince, ce qu’on change.', 'What went well, what didn’t, what we change.'], (t) => ({
    title: t('Rétrospective — [sprint ou période]', 'Retrospective — [sprint or period]'),
    agenda: [t('Ce qui a bien fonctionné', 'What went well'), t('Ce qui a moins bien fonctionné', 'What could have gone better'), t('Idées et expériences à tenter', 'Ideas to try'), t('Engagements pour la prochaine période', 'Commitments for next period')],
  })),
  M('minutes-call', ['Compte rendu d’appel', 'Call notes'], ['Notes rapides d’un appel téléphonique ou visio.', 'Quick notes from a phone or video call.'], (t) => ({
    title: t('Appel avec [Nom] — [date]', 'Call with [Name] — [date]'),
    people: [[t('[Nom]', '[Name]'), '[…]', t('Présent', 'Present')], [t('[Nom]', '[Name]'), '[…]', t('Présent', 'Present')]],
    agenda: [t('Objet de l’appel', 'Purpose of the call'), t('Points clés', 'Key points'), t('Suites à donner', 'Next steps')],
  })),
  M('minutes-workshop', ['Compte rendu d’atelier', 'Workshop report'], ['Restitution d’un atelier collaboratif.', 'Write-up of a collaborative workshop.'], (t) => ({
    title: t('Atelier « [thème] » — restitution', 'Workshop “[topic]” — report'),
    agenda: [t('Objectif de l’atelier', 'Workshop goal'), t('Idées produites', 'Ideas generated'), t('Idées retenues après vote', 'Ideas selected after voting'), t('Prochaines étapes', 'Next steps')],
  })),
];

const agendaDoc = (t, o) =>
  doc({ look: o.look || 'modern' }, [
    h1(o.title),
    fields(o.fields, { borders: 'horizontal' }),
    o.intro ? p(o.intro, { before: 10 }) : null,
    h2(o.headTitle || t('Programme', 'Programme')),
    table([[t('Horaire', 'Time'), t('Sujet', 'Topic'), t('Intervenant', 'Speaker'), t('Objectif', 'Goal')], ...o.rows], { widths: [1.1, 3, 1.5, 1.6], zebra: '#f5f7fa' }),
    o.after || null,
  ]);

const AGENDAS = [
  D('minutes', 'agenda-meeting', ['Ordre du jour de réunion', 'Meeting agenda'], ['Points, durées, responsables et objectif de chaque point.', 'Items, timings, owners and goal of each item.'], (t) =>
    agendaDoc(t, {
      title: t('Ordre du jour — [Réunion]', 'Agenda — [Meeting]'),
      fields: [[t('Date et heure', 'Date and time'), '[…]'], [t('Lieu / lien', 'Place / link'), '[…]'], [t('Participants', 'Attendees'), '[…]']],
      rows: [
        ['9:00', t('Accueil et objectifs', 'Welcome and goals'), '[…]', t('Information', 'Inform')],
        ['9:10', t('[Point 1]', '[Item 1]'), '[…]', t('Décision', 'Decide')],
        ['9:30', t('[Point 2]', '[Item 2]'), '[…]', t('Échange', 'Discuss')],
        ['9:50', t('Récapitulatif des actions', 'Action summary'), '[…]', t('Décision', 'Decide')],
      ],
      after: [h2(t('À préparer avant la réunion', 'Please prepare')), ul(['[…]'])],
    })
  ),
  D('minutes', 'agenda-convocation-ag', ['Convocation à l’assemblée générale', 'AGM notice'], ['Convoquer les membres d’une association.', 'Calling members of a club or association.'], (t) =>
    doc({ look: 'classic' }, [
      h1(t('Convocation à l’assemblée générale ordinaire', 'Notice of annual general meeting')),
      p(t('Madame, Monsieur, cher(e) adhérent(e),', 'Dear member,')),
      p(t('Vous êtes convié(e) à l’assemblée générale ordinaire de [Association], qui se tiendra le **[date] à [heure]**, à **[lieu]**.', 'You are invited to the annual general meeting of [Organisation] on **[date] at [time]** at **[place]**.')),
      h2(t('Ordre du jour', 'Agenda')),
      ol([t('Rapport moral', 'Chair’s report'), t('Rapport financier', 'Accounts'), t('Vote du budget', 'Budget vote'), t('Élection du bureau', 'Election of officers'), t('Questions diverses', 'Any other business')]),
      p(t('Les membres souhaitant se présenter au bureau sont invités à se faire connaître avant le [date]. Si vous ne pouvez être présent(e), vous pouvez donner pouvoir à un autre membre à l’aide du coupon ci-dessous.', 'Members wishing to stand for office should say so by [date]. If you cannot attend, you may appoint another member as your proxy using the form below.')),
      p(t('[Prénom Nom], président(e)', '[First Last], Chair'), { align: 'right', before: 12 }),
      hr(),
      h3(t('Pouvoir', 'Proxy form')),
      p(t('Je soussigné(e) ……………………… donne pouvoir à ……………………… pour me représenter et voter en mon nom à l’assemblée générale du [date].', 'I, ……………………… , appoint ……………………… to represent me and vote on my behalf at the general meeting of [date].')),
      p(t('Date et signature :', 'Date and signature:')),
    ])
  ),
  D('minutes', 'agenda-seminar', ['Programme de séminaire', 'Seminar programme'], ['Journée ou demi-journée d’équipe hors les murs.', 'A team day or half-day away from the office.'], (t) =>
    agendaDoc(t, {
      title: t('Séminaire [Équipe] — [date]', '[Team] away day — [date]'),
      fields: [[t('Lieu', 'Venue'), '[…]'], [t('Accès', 'Getting there'), '[…]'], [t('Tenue', 'Dress code'), t('[décontractée]', '[casual]')]],
      intro: t('Objectif de la journée : [faire le point sur l’année, construire la feuille de route, mieux se connaître].', 'Goal of the day: [review the year, build the roadmap, get to know each other].'),
      rows: [
        ['9:00', t('Accueil café', 'Coffee and welcome'), '—', '—'],
        ['9:30', t('Bilan de l’année', 'Year in review'), '[…]', t('Partager', 'Share')],
        ['11:00', t('Ateliers en sous-groupes', 'Breakout workshops'), '[…]', t('Produire', 'Create')],
        ['12:30', t('Déjeuner', 'Lunch'), '—', '—'],
        ['14:00', t('Restitution et priorités', 'Report-back and priorities'), '[…]', t('Décider', 'Decide')],
        ['16:00', t('Activité d’équipe', 'Team activity'), '[…]', t('Se retrouver', 'Connect')],
      ],
    })
  ),
  D('minutes', 'agenda-workshop', ['Déroulé d’atelier', 'Workshop plan'], ['Séquences, méthodes d’animation et matériel.', 'Sequences, facilitation methods and materials.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Atelier « [thème] » — déroulé', 'Workshop “[topic]” — plan')),
      fields([[t('Durée', 'Length'), t('[2 h]', '[2 hours]')], [t('Participants', 'Participants'), t('[8 à 12 personnes]', '[8 to 12 people]')], [t('Animation', 'Facilitator'), '[…]']], { borders: 'horizontal' }),
      h2(t('Objectif', 'Goal')),
      p(t('À la fin de l’atelier, les participants auront [résultat concret].', 'By the end, participants will have [concrete outcome].')),
      h2(t('Séquences', 'Sequences')),
      table(
        [
          [t('Durée', 'Time'), t('Séquence', 'Sequence'), t('Méthode', 'Method'), t('Matériel', 'Materials')],
          ['10 min', t('Inclusion', 'Check-in'), t('Tour de table « météo »', '“Weather” round'), '—'],
          ['30 min', t('Idéation', 'Ideas'), t('Post-it en silence puis regroupement', 'Silent sticky notes, then clustering'), t('Post-it, feutres', 'Sticky notes, pens')],
          ['20 min', t('Vote', 'Vote'), t('3 gommettes par personne', '3 dots per person'), t('Gommettes', 'Dot stickers')],
          ['40 min', t('Approfondissement', 'Deep dive'), t('Sous-groupes de 3', 'Groups of 3'), t('Paperboard', 'Flip chart')],
          ['20 min', t('Restitution et clôture', 'Report-back and close'), t('Une phrase chacun', 'One sentence each'), '—'],
        ],
        { widths: [0.8, 1.6, 2.4, 1.4] }
      ),
      h2(t('Liste du matériel', 'Materials checklist')),
      tasks([t('Salle réservée', 'Room booked'), t('Paperboard et feutres', 'Flip chart and pens'), t('Post-it', 'Sticky notes'), t('Minuteur', 'Timer')]),
    ])
  ),
  D('minutes', 'agenda-interview', ['Grille d’entretien de recrutement', 'Job interview guide'], ['Questions, critères et appréciation du candidat.', 'Questions, criteria and assessment of a candidate.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Entretien de recrutement', 'Job interview')),
      fields([[t('Poste', 'Position'), X], [t('Candidat(e)', 'Candidate'), X], [t('Date', 'Date'), X], [t('Recruteur', 'Interviewer'), X]], { borders: 'horizontal' }),
      h2(t('Déroulé (45 min)', 'Structure (45 min)')),
      ol([t('Présentation de l’entreprise et du poste (5 min)', 'Company and role (5 min)'), t('Parcours du candidat (10 min)', 'Candidate’s background (10 min)'), t('Questions de mise en situation (20 min)', 'Situational questions (20 min)'), t('Questions du candidat (5 min)', 'Candidate’s questions (5 min)'), t('Suite du processus (5 min)', 'Next steps (5 min)')]),
      h2(t('Questions', 'Questions')),
      table(
        [
          [t('Question', 'Question'), t('Ce qu’on cherche', 'What we look for'), t('Notes', 'Notes')],
          [t('Racontez une situation où vous avez dû gérer une priorité urgente.', 'Tell me about a time you had to handle an urgent priority.'), t('Organisation, calme', 'Organisation, composure'), ''],
          [t('Qu’avez-vous appris de votre dernier échec ?', 'What did you learn from your last setback?'), t('Recul, honnêteté', 'Self-awareness, honesty'), ''],
          [t('[Question technique]', '[Technical question]'), '[…]', ''],
        ],
        { widths: [3, 1.5, 2] }
      ),
      h2(t('Appréciation', 'Assessment')),
      table([[t('Critère', 'Criterion'), '1', '2', '3', '4', t('Commentaire', 'Comment')], [t('Compétences techniques', 'Technical skills'), '', '', '', '', ''], [t('Communication', 'Communication'), '', '', '', '', ''], [t('Motivation', 'Motivation'), '', '', '', '', ''], [t('Adéquation à l’équipe', 'Team fit'), '', '', '', '', '']], { widths: [2, 0.4, 0.4, 0.4, 0.4, 2.4] }),
      p(t('**Avis global :** ☐ À poursuivre  ☐ Réserve  ☐ Non retenu', '**Overall:** ☐ Proceed  ☐ Unsure  ☐ Reject'), { before: 10 }),
    ])
  ),
];

// ---- Procedures ----

const procedure = (t, o) =>
  doc({ look: o.look || 'report', header: { left: o.title, right: t('Réf. [PRO-000] · v[1.0]', 'Ref. [PRO-000] · v[1.0]') }, footer: { center: '{page} / {pages}' } }, [
    h1(o.title),
    fields([[t('Objet', 'Purpose'), o.purpose], [t('Domaine d’application', 'Scope'), o.scope || X], [t('Responsable', 'Owner'), X], [t('Date d’application', 'Effective date'), X]], { borders: 'horizontal', widths: [1.4, 4] }),
    o.body,
    h2(t('Historique des versions', 'Version history')),
    table([[t('Version', 'Version'), t('Date', 'Date'), t('Auteur', 'Author'), t('Modifications', 'Changes')], ['1.0', X, X, t('Création', 'First issue')]], { widths: [0.8, 1, 1.2, 3] }),
  ]);

const steps = (t, items) => table([[t('Étape', 'Step'), t('Qui', 'Who'), t('Action', 'Action'), t('Outil / document', 'Tool / document')], ...items.map((x, i) => [String(i + 1), ...x])], { widths: [0.5, 1.2, 3.5, 1.5] });

const PROCEDURES = [
  D('procedures', 'procedure-generic', ['Procédure', 'Procedure'], ['Qui fait quoi, dans quel ordre, avec quels documents.', 'Who does what, in which order, with which documents.'], (t) =>
    procedure(t, {
      title: t('Procédure — [Nom du processus]', 'Procedure — [Process name]'),
      purpose: t('[Décrire le résultat attendu de la procédure.]', '[Describe what the procedure achieves.]'),
      body: [
        h2(t('Définitions', 'Definitions')),
        ul([t('**[Terme]** : [définition]', '**[Term]**: [definition]')]),
        h2(t('Déroulé', 'Steps')),
        steps(t, [[X, t('[Déclenchement]', '[Trigger]'), X], [X, X, X], [X, X, X], [X, t('[Clôture et archivage]', '[Close and file]'), X]]),
        h2(t('Points de contrôle', 'Checks')),
        ul([X]),
      ],
    })
  ),
  D('procedures', 'procedure-operating', ['Mode opératoire', 'Work instruction'], ['Instructions pas à pas pour une tâche précise.', 'Step-by-step instructions for one task.'], (t) =>
    procedure(t, {
      title: t('Mode opératoire — [Tâche]', 'Work instruction — [Task]'),
      purpose: t('[Réaliser … en toute sécurité et de façon identique.]', '[Carry out … safely and consistently.]'),
      body: [
        h2(t('Matériel nécessaire', 'Equipment needed')),
        tasks([X, X, t('[Équipements de protection]', '[Protective equipment]')]),
        h2(t('Instructions', 'Instructions')),
        ol([t('[Préparer …]', '[Prepare …]'), t('[Vérifier que …]', '[Check that …]'), t('[Réaliser …]', '[Carry out …]'), t('[Contrôler le résultat : …]', '[Check the result: …]'), t('[Ranger et nettoyer]', '[Tidy and clean]')]),
        h2(t('En cas de problème', 'If something goes wrong')),
        table([[t('Symptôme', 'Symptom'), t('Cause probable', 'Likely cause'), t('Que faire', 'What to do')], [X, X, X], [X, X, X]]),
      ],
    })
  ),
  D('procedures', 'checklist-safety', ['Check-list sécurité', 'Safety checklist'], ['Contrôles avant une intervention ou une ouverture au public.', 'Checks before a job or opening to the public.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Check-list sécurité — [Lieu ou activité]', 'Safety checklist — [Place or activity]')),
      fields([[t('Contrôlé par', 'Checked by'), X], [t('Date', 'Date'), X]], { borders: 'horizontal' }),
      h2(t('Accès et évacuation', 'Access and evacuation')),
      tasks([t('Issues de secours dégagées et signalées', 'Emergency exits clear and signed'), t('Plan d’évacuation affiché', 'Evacuation plan displayed'), t('Point de rassemblement connu de tous', 'Assembly point known to all')]),
      h2(t('Incendie', 'Fire')),
      tasks([t('Extincteurs présents et vérifiés (date : ……)', 'Extinguishers present and checked (date: ……)'), t('Alarme testée', 'Alarm tested'), t('Pas de stockage près des sources de chaleur', 'Nothing stored near heat sources')]),
      h2(t('Premiers secours', 'First aid')),
      tasks([t('Trousse complète', 'First-aid kit complete'), t('Numéros d’urgence affichés (112, 15, 18)', 'Emergency numbers displayed'), t('Sauveteur secouriste présent', 'First aider on site')]),
      h2(t('Équipements', 'Equipment')),
      tasks([t('Équipements de protection disponibles', 'Protective equipment available'), t('Matériel électrique en bon état', 'Electrical equipment in good condition')]),
      h2(t('Observations', 'Notes')),
      p(X),
    ])
  ),
  D('procedures', 'onboarding', ['Parcours d’intégration', 'Onboarding plan'], ['Les étapes du premier jour au premier trimestre.', 'Steps from day one to the end of the first quarter.'], (t) =>
    doc({ look: 'modern' }, [
      h1(t('Parcours d’intégration — [Prénom Nom]', 'Onboarding plan — [First Last]')),
      fields([[t('Poste', 'Role'), X], [t('Arrivée', 'Start date'), X], [t('Manager', 'Manager'), X], [t('Parrain / marraine', 'Buddy'), X]], { borders: 'horizontal' }),
      h2(t('Avant l’arrivée', 'Before day one')),
      tasks([t('Contrat signé et dossier administratif complet', 'Contract signed, paperwork complete'), t('Poste de travail, badge et comptes préparés', 'Desk, badge and accounts ready'), t('Message de bienvenue envoyé', 'Welcome message sent')]),
      h2(t('Premier jour', 'Day one')),
      tasks([t('Accueil par le manager', 'Welcome by manager'), t('Visite des locaux', 'Office tour'), t('Présentation à l’équipe', 'Meet the team'), t('Déjeuner avec le parrain', 'Lunch with buddy')]),
      h2(t('Première semaine', 'First week')),
      tasks([t('Rencontres avec les services clés', 'Meet key teams'), t('Formation aux outils', 'Tools training'), t('Premiers objectifs fixés', 'First goals set')]),
      h2(t('Premier mois et premier trimestre', 'First month and first quarter')),
      table([[t('Échéance', 'When'), t('Objectif', 'Goal'), t('Point de suivi', 'Check-in')], [t('Fin du 1er mois', 'End of month 1'), X, t('Entretien rapport d’étonnement', '“Fresh eyes” feedback meeting')], [t('Fin du 3e mois', 'End of month 3'), X, t('Bilan de période d’essai', 'Probation review')]], { widths: [1.2, 3, 2] }),
    ])
  ),
  D('procedures', 'offboarding', ['Départ d’un collaborateur', 'Employee offboarding'], ['Tout ce qu’il faut faire quand quelqu’un quitte l’équipe.', 'Everything to do when someone leaves the team.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Check-list de départ — [Prénom Nom]', 'Leaver checklist — [First Last]')),
      fields([[t('Dernier jour', 'Last day'), X], [t('Manager', 'Manager'), X]], { borders: 'horizontal' }),
      h2(t('Transmission', 'Handover')),
      tasks([t('Note de passation rédigée', 'Handover note written'), t('Dossiers réaffectés', 'Work reassigned'), t('Clients et partenaires prévenus', 'Clients and partners told')]),
      h2(t('Matériel et accès', 'Equipment and access')),
      tasks([t('Ordinateur, téléphone et badge restitués', 'Laptop, phone and badge returned'), t('Comptes désactivés le dernier jour', 'Accounts disabled on last day'), t('Renvoi de la messagerie configuré', 'Email forwarding set up')]),
      h2(t('Administratif', 'Admin')),
      tasks([t('Solde de tout compte', 'Final pay'), t('Certificat de travail', 'Employment certificate'), t('Entretien de départ', 'Exit interview')]),
      h2(t('Au revoir', 'Farewell')),
      tasks([t('Message à l’équipe', 'Message to the team'), t('Pot de départ', 'Leaving drinks')]),
    ])
  ),
  D('procedures', 'backup-plan', ['Procédure de sauvegarde', 'Backup procedure'], ['Quoi sauvegarder, où, quand, et comment restaurer.', 'What to back up, where, when, and how to restore.'], (t) =>
    procedure(t, {
      title: t('Procédure de sauvegarde des données', 'Data backup procedure'),
      purpose: t('Garantir qu’aucune donnée importante ne puisse être perdue.', 'Make sure no important data can be lost.'),
      body: [
        h2(t('Règle 3-2-1', 'The 3-2-1 rule')),
        p(t('Trois copies des données, sur deux supports différents, dont une hors des locaux.', 'Three copies of the data, on two different media, one of them off-site.')),
        h2(t('Inventaire', 'Inventory')),
        table([[t('Données', 'Data'), t('Emplacement', 'Location'), t('Fréquence', 'Frequency'), t('Support', 'Media'), t('Conservation', 'Retention')], [t('[Comptabilité]', '[Accounts]'), X, t('Quotidienne', 'Daily'), X, t('[10 ans]', '[10 years]')], [t('[Documents partagés]', '[Shared documents]'), X, t('Quotidienne', 'Daily'), X, X], [t('[Messagerie]', '[Email]'), X, t('Hebdomadaire', 'Weekly'), X, X]]),
        h2(t('Test de restauration', 'Restore test')),
        steps(t, [[X, t('Choisir un fichier au hasard dans la sauvegarde', 'Pick a random file from the backup'), X], [X, t('Le restaurer à un autre emplacement', 'Restore it elsewhere'), X], [X, t('Vérifier qu’il s’ouvre et noter le résultat', 'Check it opens and log the result'), t('Registre des tests', 'Test log')]]),
      ],
    })
  ),
  D('procedures', 'incident-management', ['Gestion des incidents', 'Incident management'], ['Détecter, qualifier, résoudre et tirer les leçons.', 'Detect, assess, resolve and learn.'], (t) =>
    procedure(t, {
      title: t('Procédure de gestion des incidents', 'Incident management procedure'),
      purpose: t('Rétablir le service au plus vite et éviter que l’incident se reproduise.', 'Restore service fast and stop the incident happening again.'),
      body: [
        h2(t('Niveaux de gravité', 'Severity levels')),
        table([[t('Niveau', 'Level'), t('Définition', 'Definition'), t('Délai de prise en charge', 'Response time')], ['P1', t('Service totalement indisponible', 'Service fully down'), t('15 minutes', '15 minutes')], ['P2', t('Fonction majeure dégradée', 'Major feature degraded'), t('1 heure', '1 hour')], ['P3', t('Gêne limitée, contournement possible', 'Minor issue, workaround exists'), t('1 jour ouvré', '1 working day')]], { widths: [0.6, 3, 1.4] }),
        h2(t('Déroulé', 'Steps')),
        steps(t, [[t('Quiconque', 'Anyone'), t('Signaler l’incident', 'Report the incident'), t('[Outil de tickets]', '[Ticket tool]')], [t('Astreinte', 'On-call'), t('Qualifier la gravité et prévenir', 'Assess severity and alert'), X], [t('Équipe', 'Team'), t('Rétablir le service', 'Restore service'), X], [t('Responsable', 'Owner'), t('Informer les utilisateurs', 'Update users'), X], [t('Équipe', 'Team'), t('Analyse post-incident sous 5 jours', 'Post-incident review within 5 days'), t('Modèle de post-mortem', 'Post-mortem template')]]),
      ],
    })
  ),
  D('procedures', 'continuity-plan', ['Plan de continuité d’activité', 'Business continuity plan'], ['Continuer à travailler malgré une panne, un sinistre ou une absence.', 'Keep working through an outage, disaster or absence.'], (t) =>
    doc({ look: 'report', footer: { center: '{page} / {pages}' } }, [
      h1(t('Plan de continuité d’activité', 'Business continuity plan')),
      toc(2),
      h2(t('1. Activités essentielles', '1. Critical activities')),
      table([[t('Activité', 'Activity'), t('Interruption maximale tolérable', 'Maximum tolerable downtime'), t('Responsable', 'Owner')], [X, t('[4 heures]', '[4 hours]'), X], [X, t('[2 jours]', '[2 days]'), X]]),
      h2(t('2. Scénarios', '2. Scenarios')),
      table([[t('Scénario', 'Scenario'), t('Conséquence', 'Impact'), t('Solution de repli', 'Fallback')], [t('Panne informatique', 'IT outage'), X, X], [t('Locaux inaccessibles', 'Premises unavailable'), X, t('[Télétravail, site de secours]', '[Remote work, backup site]')], [t('Absence d’une personne clé', 'Key person absent'), X, t('[Binôme formé]', '[Trained deputy]')], [t('Fournisseur défaillant', 'Supplier failure'), X, X]]),
      h2(t('3. Cellule de crise', '3. Crisis team')),
      table([[t('Rôle', 'Role'), t('Titulaire', 'Primary'), t('Suppléant', 'Deputy'), t('Téléphone', 'Phone')], [t('Pilote', 'Lead'), X, X, X], [t('Communication', 'Communications'), X, X, X], [t('Informatique', 'IT'), X, X, X]]),
      h2(t('4. Exercices', '4. Exercises')),
      p(t('Le plan est testé au moins une fois par an. Dernier exercice : [date].', 'The plan is tested at least once a year. Last exercise: [date].')),
    ])
  ),
  D('procedures', 'faq', ['Foire aux questions', 'FAQ'], ['Questions fréquentes, rangées par thème.', 'Frequently asked questions, grouped by topic.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Foire aux questions — [Sujet]', 'Frequently asked questions — [Topic]')),
      p(t('Vous ne trouvez pas votre réponse ? Écrivez-nous à [e-mail].', 'Can’t find your answer? Write to us at [email].')),
      h2(t('[Thème 1]', '[Topic 1]')),
      h3(t('[Question fréquente ?]', '[Common question?]')),
      p(t('[Réponse courte et directe, puis un détail ou un lien si besoin.]', '[Short, direct answer, then a detail or link if needed.]')),
      h3(t('[Question fréquente ?]', '[Common question?]')),
      p(X),
      h2(t('[Thème 2]', '[Topic 2]')),
      h3(t('[Question fréquente ?]', '[Common question?]')),
      p(X),
    ])
  ),
  D('procedures', 'user-guide', ['Guide utilisateur', 'User guide'], ['Prise en main d’un outil ou d’un service, avec sommaire.', 'Getting started with a tool or service, with contents.'], (t) =>
    doc({ look: 'report', header: { right: t('Guide utilisateur — [Produit]', 'User guide — [Product]') }, footer: { center: '{page} / {pages}' } }, [
      h1(t('Guide utilisateur — [Produit]', 'User guide — [Product]')),
      toc(2),
      h2(t('1. Avant de commencer', '1. Before you start')),
      ul([t('[Prérequis]', '[Requirements]'), t('[Ce dont vous avez besoin]', '[What you need]')]),
      h2(t('2. Premiers pas', '2. Getting started')),
      ol([t('[Ouvrir …]', '[Open …]'), t('[Créer …]', '[Create …]'), t('[Enregistrer …]', '[Save …]')]),
      h2(t('3. Fonctions principales', '3. Main features')),
      h3('[…]'),
      p(X),
      h2(t('4. Dépannage', '4. Troubleshooting')),
      table([[t('Problème', 'Problem'), t('Solution', 'Solution')], [X, X], [X, X]]),
      h2(t('5. Contact', '5. Contact')),
      p(t('[Support : e-mail, horaires]', '[Support: email, hours]')),
    ])
  ),
];

// ---- Contracts and policies ----

const clauses = (items) => items.flatMap(([title, text], i) => [h3(`${i + 1}. ${title}`), ...(Array.isArray(text) ? text : [text]).map((x) => (typeof x === 'string' ? p(x, { align: 'justify' }) : x))]);
const contract = (t, title, parties, items, o = {}) =>
  doc({ look: o.look || 'formal', margins: 2.2, footer: { left: t('Paraphes : ____  ____', 'Initials: ____  ____'), right: '{page} / {pages}' } }, [
    legalNotice(t),
    h1(title, { align: 'center' }),
    h2(t('Entre les soussignés', 'Between')),
    ...parties.map((x) => p(x, { align: 'justify' })),
    p(t('Il a été convenu ce qui suit :', 'It is agreed as follows:'), { before: 8 }),
    clauses(items),
    p(t('Fait à [ville], le [date], en deux exemplaires originaux.', 'Signed at [place] on [date], in two originals.'), { before: 14 }),
    signatures(o.signers || [t('[Partie 1]\nLu et approuvé', '[Party 1]'), t('[Partie 2]\nLu et approuvé', '[Party 2]')]),
  ]);

const partyCo = (t, role) => t(`**[Raison sociale]**, [forme], au capital de [montant], immatriculée sous le n° [SIREN] au RCS de [ville], dont le siège est [adresse], représentée par [Nom], [fonction], ci-après « ${role[0]} » ;`, `**[Company name]**, a [company type] registered under no. [number], whose registered office is at [address], represented by [Name], [title], hereinafter “${role[1]}”;`);
const partyPerson = (t, role) => t(`**[Prénom Nom]**, né(e) le [date] à [lieu], demeurant [adresse], ci-après « ${role[0]} » ;`, `**[First Last]**, born on [date] in [place], of [address], hereinafter “${role[1]}”;`);

const CONTRACTS = [
  D('contracts', 'contract-services', ['Contrat de prestation de services', 'Service agreement'], ['Mission, prix, délais, responsabilités entre un client et un prestataire.', 'Scope, price, timing and liability between client and supplier.'], (t) =>
    contract(t, t('Contrat de prestation de services', 'Service agreement'), [partyCo(t, ['le Client', 'the Client']), partyCo(t, ['le Prestataire', 'the Supplier'])], [
      [t('Objet', 'Purpose'), t('Le Prestataire s’engage à réaliser pour le Client la prestation suivante : [description précise des services et livrables].', 'The Supplier will provide the Client with the following services: [precise description of services and deliverables].')],
      [t('Durée', 'Term'), t('Le contrat prend effet le [date] pour une durée de [durée]. [Il pourra être renouvelé par accord écrit des parties.]', 'This agreement starts on [date] for [length]. [It may be renewed by written agreement.]')],
      [t('Prix et paiement', 'Fees and payment'), t('La prestation est facturée [montant] HT [forfaitairement / par jour]. Les factures sont payables à [30] jours à compter de leur date d’émission. Tout retard entraîne des pénalités au taux de [taux] et une indemnité forfaitaire de 40 € pour frais de recouvrement.', 'The fee is [amount] excluding tax [fixed / per day]. Invoices are payable within [30] days of issue. Late payment bears interest at [rate].')],
      [t('Obligations du Prestataire', 'Supplier’s obligations'), t('Le Prestataire exécute la prestation avec diligence et selon les règles de l’art. Il tient le Client informé de l’avancement.', 'The Supplier will perform the services with due care and skill and keep the Client informed of progress.')],
      [t('Obligations du Client', 'Client’s obligations'), t('Le Client fournit en temps utile les informations et accès nécessaires.', 'The Client will provide the information and access needed in good time.')],
      [t('Propriété intellectuelle', 'Intellectual property'), t('Les livrables deviennent la propriété du Client après paiement intégral. [Le Prestataire conserve ses outils et savoir-faire préexistants.]', 'Deliverables become the Client’s property once paid in full. [The Supplier keeps its pre-existing tools and know-how.]')],
      [t('Confidentialité', 'Confidentiality'), t('Chaque partie garde confidentielles les informations de l’autre partie pendant le contrat et [3] ans après.', 'Each party keeps the other’s information confidential during the agreement and for [3] years after.')],
      [t('Responsabilité', 'Liability'), t('La responsabilité du Prestataire est limitée au montant des sommes perçues au titre du contrat, sauf faute lourde.', 'The Supplier’s liability is limited to the fees received under this agreement, except for gross negligence.')],
      [t('Résiliation', 'Termination'), t('En cas de manquement grave, le contrat peut être résilié par lettre recommandée, [30] jours après une mise en demeure restée sans effet.', 'Either party may terminate for material breach by written notice, [30] days after a formal notice that has not been remedied.')],
      [t('Droit applicable et litiges', 'Governing law and disputes'), t('Le contrat est soumis au droit [français]. Les parties recherchent d’abord une solution amiable ; à défaut, le tribunal de [ville] est compétent.', 'This agreement is governed by the law of [country]. The parties will first seek an amicable settlement; failing that, the courts of [city] have jurisdiction.')],
    ])
  ),
  D('contracts', 'nda', ['Accord de confidentialité', 'Non-disclosure agreement'], ['Protéger les informations échangées avant un partenariat.', 'Protecting information shared before a partnership.'], (t) =>
    contract(t, t('Accord de confidentialité', 'Mutual non-disclosure agreement'), [partyCo(t, ['la Partie A', 'Party A']), partyCo(t, ['la Partie B', 'Party B'])], [
      [t('Objet', 'Purpose'), t('Les parties envisagent [projet] et doivent pour cela échanger des informations confidentielles. Le présent accord fixe les conditions de cet échange.', 'The parties are discussing [project] and need to share confidential information. This agreement sets the terms.')],
      [t('Informations confidentielles', 'Confidential information'), t('Toute information, quel qu’en soit le support, communiquée par une partie et identifiée comme confidentielle ou dont le caractère confidentiel est évident.', 'Any information, in any form, disclosed by one party and marked confidential or obviously confidential.')],
      [t('Engagements', 'Obligations'), [t('La partie qui reçoit l’information s’engage à :', 'The receiving party will:'), ul([t('ne l’utiliser que pour le projet ;', 'use it only for the project;'), t('ne la communiquer qu’aux personnes qui en ont besoin, tenues à la même obligation ;', 'share it only with people who need it and are bound by the same duty;'), t('la protéger avec le même soin que ses propres informations.', 'protect it as carefully as its own information.')])]],
      [t('Exceptions', 'Exceptions'), t('Ne sont pas confidentielles les informations déjà publiques, déjà connues, ou dont la communication est exigée par la loi.', 'This does not cover information that is public, already known, or that must be disclosed by law.')],
      [t('Durée', 'Term'), t('L’accord s’applique pendant [2] ans à compter de sa signature, et les obligations survivent [5] ans.', 'This agreement lasts [2] years from signature; obligations survive for [5] years.')],
      [t('Restitution', 'Return of information'), t('À la demande de l’autre partie, chaque partie restitue ou détruit les informations reçues.', 'On request, each party returns or destroys the information received.')],
    ])
  ),
  D('contracts', 'terms-of-sale', ['Conditions générales de vente', 'Terms and conditions of sale'], ['Commandes, prix, livraison, rétractation, garanties.', 'Orders, prices, delivery, cancellation and warranties.'], (t) =>
    doc({ look: 'clean', fontSize: 9.5, footer: { right: '{page} / {pages}' } }, [
      legalNotice(t),
      h1(t('Conditions générales de vente', 'Terms and conditions of sale')),
      p(t('En vigueur au [date] — [Raison sociale], [adresse], [SIREN], [e-mail].', 'Effective [date] — [Company], [address], [company number], [email].')),
      clauses([
        [t('Champ d’application', 'Scope'), t('Les présentes conditions s’appliquent à toutes les ventes conclues par [Société] auprès de ses clients.', 'These terms apply to all sales made by [Company] to its customers.')],
        [t('Commandes', 'Orders'), t('La commande est ferme après [validation du devis signé / paiement].', 'An order is firm once [the signed quote is returned / payment is made].')],
        [t('Prix', 'Prices'), t('Les prix sont indiqués en euros [TTC / HT]. [Société] peut modifier ses prix à tout moment ; le prix applicable est celui en vigueur à la date de la commande.', 'Prices are in [currency], [including / excluding] tax. Prices may change; the price that applies is the one in force on the order date.')],
        [t('Paiement', 'Payment'), t('[Moyens de paiement acceptés, délais, pénalités de retard.]', '[Accepted payment methods, terms, late fees.]')],
        [t('Livraison', 'Delivery'), t('[Zones, délais, frais, transfert des risques.]', '[Areas, times, charges, passing of risk.]')],
        [t('Droit de rétractation', 'Right to cancel'), t('Le client consommateur dispose de 14 jours à compter de la réception pour se rétracter, sans avoir à se justifier.', 'Consumers may cancel within 14 days of receipt without giving a reason.')],
        [t('Garanties', 'Warranties'), t('Les produits bénéficient de la garantie légale de conformité et de la garantie des vices cachés.', 'Products are covered by statutory warranties.')],
        [t('Données personnelles', 'Personal data'), t('Les données collectées servent à traiter les commandes. Voir notre politique de confidentialité.', 'Data collected is used to process orders. See our privacy policy.')],
        [t('Litiges', 'Disputes'), t('En cas de litige, le client peut recourir gratuitement au médiateur [nom et coordonnées].', 'Consumers may refer disputes free of charge to [mediation body].')],
      ]),
    ])
  ),
  D('contracts', 'loan-agreement', ['Reconnaissance de dette', 'Personal loan agreement'], ['Prêt d’argent entre particuliers : montant et remboursement.', 'A loan between individuals: amount and repayment.'], (t) =>
    contract(t, t('Reconnaissance de dette', 'Loan agreement'), [partyPerson(t, ['le Prêteur', 'the Lender']), partyPerson(t, ['l’Emprunteur', 'the Borrower'])], [
      [t('Montant', 'Amount'), t('L’Emprunteur reconnaît avoir reçu du Prêteur la somme de [montant en chiffres] ([montant en lettres]) le [date], par [virement / chèque].', 'The Borrower acknowledges receiving [amount in figures] ([amount in words]) from the Lender on [date] by [transfer / cheque].')],
      [t('Remboursement', 'Repayment'), t('La somme sera remboursée [en une fois le … / en … mensualités de … à partir du …].', 'The sum will be repaid [in full on … / in … monthly instalments of … from …].')],
      [t('Intérêts', 'Interest'), t('Le prêt est consenti [sans intérêts / au taux annuel de … %].', 'The loan is [interest-free / at …% a year].')],
      [t('Remboursement anticipé', 'Early repayment'), t('L’Emprunteur peut rembourser tout ou partie de la somme par anticipation, sans frais.', 'The Borrower may repay early, in whole or in part, at no cost.')],
    ], { signers: [t('Le Prêteur', 'The Lender'), t('L’Emprunteur\n« Bon pour reconnaissance de dette de [montant en lettres] »', 'The Borrower')] })
  ),
  D('contracts', 'image-rights', ['Autorisation de droit à l’image', 'Photo release form'], ['Autoriser l’usage de photos ou vidéos d’une personne.', 'Consent to use photos or videos of a person.'], (t) =>
    doc({ look: 'clean' }, [
      legalNotice(t),
      h1(t('Autorisation d’utilisation de l’image', 'Photo and video release')),
      p(t('Je soussigné(e) [Prénom Nom], demeurant [adresse], [agissant pour moi-même / en qualité de représentant légal de [Prénom Nom de l’enfant]],', 'I, [First Last], of [address], [for myself / as parent or guardian of [child’s name]],')),
      p(t('autorise [Organisation] à photographier, filmer et diffuser mon image [ou celle de mon enfant] prise lors de [événement] le [date],', 'authorise [Organisation] to photograph, film and publish my image [or my child’s] taken at [event] on [date],')),
      h2(t('Supports concernés', 'Where it may be used')),
      tasks([t('Site internet', 'Website'), t('Réseaux sociaux', 'Social media'), t('Documents imprimés', 'Printed material'), t('Presse', 'Press')]),
      p(t('Cette autorisation est donnée à titre gratuit, pour une durée de [durée], et peut être retirée à tout moment par écrit. Aucune image ne sera utilisée d’une manière qui porte atteinte à la dignité ou à la réputation.', 'This consent is given free of charge for [period] and may be withdrawn in writing at any time. No image will be used in a way that harms dignity or reputation.')),
      p(t('Fait à [ville], le [date].', 'Signed at [place] on [date].')),
      p(t('Signature :', 'Signature:'), { before: 20 }),
    ])
  ),
  D('contracts', 'parental-consent', ['Autorisation parentale', 'Parental consent form'], ['Sortie, voyage ou activité d’un mineur.', 'A trip, travel or activity for a minor.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Autorisation parentale', 'Parental consent form')),
      fields([[t('Enfant', 'Child'), t('[Prénom Nom], né(e) le [date]', '[First Last], born [date]')], [t('Activité', 'Activity'), X], [t('Dates et lieu', 'Dates and place'), X], [t('Encadrement', 'Supervised by'), X]], { borders: 'all' }),
      p(t('Je soussigné(e) [Prénom Nom], [père / mère / représentant légal], autorise mon enfant à participer à l’activité ci-dessus.', 'I, [First Last], [parent / guardian], give permission for my child to take part in the activity above.'), { before: 10 }),
      p(t('J’autorise les responsables à prendre, en cas d’urgence, toute mesure médicale nécessaire.', 'In an emergency, I authorise the organisers to arrange any necessary medical treatment.')),
      h2(t('Informations utiles', 'Useful information')),
      fields([[t('Téléphone en cas d’urgence', 'Emergency phone'), X], [t('Allergies / traitements', 'Allergies / medication'), X], [t('Médecin traitant', 'Family doctor'), X]], { borders: 'horizontal' }),
      p(t('Fait à [ville], le [date].   Signature :', 'Date: [date]   Signature:'), { before: 16 }),
    ])
  ),
  D('contracts', 'privacy-policy', ['Politique de confidentialité', 'Privacy policy'], ['Informer sur les données personnelles collectées (RGPD).', 'Explaining what personal data you collect (GDPR).'], (t) =>
    doc({ look: 'clean', footer: { right: '{page} / {pages}' } }, [
      legalNotice(t),
      h1(t('Politique de confidentialité', 'Privacy policy')),
      p(t('Dernière mise à jour : [date]', 'Last updated: [date]'), { italic: true }),
      clauses([
        [t('Qui sommes-nous ?', 'Who we are'), t('[Organisation], [adresse], est responsable du traitement des données décrites ici. Contact : [e-mail].', '[Organisation], [address], is the controller of the data described here. Contact: [email].')],
        [t('Données collectées', 'Data we collect'), table([[t('Données', 'Data'), t('Finalité', 'Purpose'), t('Base légale', 'Legal basis'), t('Durée', 'Retention')], [t('Nom, e-mail', 'Name, email'), t('Répondre à vos demandes', 'Answer your requests'), t('Intérêt légitime', 'Legitimate interest'), t('3 ans', '3 years')], [t('Adresse, commande', 'Address, order'), t('Livraison et facturation', 'Delivery and invoicing'), t('Contrat', 'Contract'), t('10 ans', '10 years')]])],
        [t('Destinataires', 'Who receives it'), t('[Services internes, prestataires techniques : hébergeur, transporteur…]. Vos données ne sont jamais vendues.', '[Internal teams, service providers: host, carrier…]. Your data is never sold.')],
        [t('Vos droits', 'Your rights'), t('Vous pouvez accéder à vos données, les rectifier, les effacer, vous opposer à leur traitement ou demander leur portabilité en écrivant à [e-mail]. Vous pouvez aussi saisir l’autorité de protection des données (en France : la CNIL).', 'You may access, correct, erase or port your data, or object to its use, by writing to [email]. You may also complain to your data protection authority.')],
        [t('Cookies', 'Cookies'), t('[Indiquez les cookies utilisés, ou qu’aucun cookie de mesure ou de publicité n’est déposé.]', '[List the cookies used, or state that no tracking or advertising cookies are set.]')],
      ]),
    ])
  ),
  D('contracts', 'legal-notice', ['Mentions légales de site web', 'Website legal notice'], ['Éditeur, hébergeur, propriété intellectuelle.', 'Publisher, host and intellectual property.'], (t) =>
    doc({ look: 'clean' }, [
      legalNotice(t),
      h1(t('Mentions légales', 'Legal notice')),
      h2(t('Éditeur du site', 'Publisher')),
      fields([[t('Nom ou raison sociale', 'Name'), X], [t('Adresse', 'Address'), X], [t('Contact', 'Contact'), X], [t('SIREN / RCS', 'Company number'), X], [t('Directeur de la publication', 'Editor'), X]], { borders: 'horizontal' }),
      h2(t('Hébergeur', 'Host')),
      fields([[t('Nom', 'Name'), X], [t('Adresse', 'Address'), X], [t('Téléphone', 'Phone'), X]], { borders: 'horizontal' }),
      h2(t('Propriété intellectuelle', 'Intellectual property')),
      p(t('Les contenus de ce site (textes, images, logos) sont protégés. Toute reproduction sans autorisation est interdite, sauf mention contraire.', 'The content of this site (text, images, logos) is protected. It may not be reproduced without permission unless stated otherwise.')),
      h2(t('Données personnelles', 'Personal data')),
      p(t('Voir notre politique de confidentialité.', 'See our privacy policy.')),
    ])
  ),
  D('contracts', 'it-charter', ['Charte informatique', 'IT acceptable use policy'], ['Règles d’usage des outils numériques au travail.', 'Rules for using digital tools at work.'], (t) =>
    doc({ look: 'report', footer: { right: '{page} / {pages}' } }, [
      h1(t('Charte d’utilisation des outils numériques', 'Acceptable use policy for IT')),
      p(t('Cette charte s’applique à toute personne utilisant le matériel, les comptes et les réseaux de [Organisation].', 'This policy applies to anyone using [Organisation]’s equipment, accounts and networks.')),
      clauses([
        [t('Mots de passe et comptes', 'Passwords and accounts'), ul([t('Un mot de passe long et unique par service, stocké dans un gestionnaire de mots de passe.', 'A long, unique password per service, kept in a password manager.'), t('Double authentification activée quand elle est proposée.', 'Two-factor authentication on wherever offered.'), t('Ne jamais prêter ses identifiants.', 'Never share your login.')])],
        [t('Messagerie', 'Email'), ul([t('Méfiez-vous des pièces jointes et liens inattendus ; en cas de doute, signalez-les.', 'Be wary of unexpected attachments and links; report anything suspicious.'), t('Pas d’envoi de données sensibles sans chiffrement.', 'No sensitive data sent unencrypted.')])],
        [t('Matériel', 'Equipment'), ul([t('Verrouiller sa session en quittant son poste.', 'Lock your screen when you leave your desk.'), t('Mises à jour installées sans délai.', 'Install updates promptly.'), t('Pas de logiciel installé sans accord.', 'No software installed without approval.')])],
        [t('Usage personnel', 'Personal use'), t('Un usage personnel raisonnable est toléré s’il ne gêne pas l’activité.', 'Reasonable personal use is allowed if it does not interfere with work.')],
        [t('Incidents', 'Incidents'), t('Toute perte de matériel ou suspicion de piratage est signalée immédiatement à [contact].', 'Report any lost device or suspected breach immediately to [contact].')],
      ]),
      p(t('Je déclare avoir pris connaissance de la charte. Nom, date, signature :', 'I have read this policy. Name, date, signature:'), { before: 14 }),
    ])
  ),
  D('contracts', 'rental-agreement-object', ['Contrat de location de matériel', 'Equipment hire agreement'], ['Louer un objet, un véhicule ou du matériel entre particuliers ou pros.', 'Hiring out an item, vehicle or equipment.'], (t) =>
    contract(t, t('Contrat de location de matériel', 'Equipment hire agreement'), [partyPerson(t, ['le Loueur', 'the Owner']), partyPerson(t, ['le Locataire', 'the Hirer'])], [
      [t('Matériel loué', 'Equipment'), table([[t('Désignation', 'Item'), t('N° de série', 'Serial no.'), t('État au départ', 'Condition at start'), t('Valeur', 'Value')], [X, X, X, X]])],
      [t('Durée', 'Period'), t('Du [date, heure] au [date, heure].', 'From [date, time] to [date, time].')],
      [t('Prix et dépôt de garantie', 'Price and deposit'), t('Loyer de [montant] payé le [date]. Dépôt de garantie de [montant], restitué au retour du matériel en bon état.', 'Hire fee of [amount] paid on [date]. Deposit of [amount], returned when the item comes back in good condition.')],
      [t('Utilisation', 'Use'), t('Le Locataire utilise le matériel conformément à sa destination et ne peut le sous-louer.', 'The Hirer uses the equipment for its intended purpose and may not sub-let it.')],
      [t('Restitution', 'Return'), t('Le matériel est rendu propre, à [lieu]. Un état des lieux contradictoire est réalisé.', 'The equipment is returned clean to [place] and inspected together.')],
    ])
  ),
  D('contracts', 'partnership-agreement', ['Convention de partenariat', 'Partnership agreement'], ['Engagements réciproques de deux structures pour un projet.', 'Mutual commitments of two organisations for a project.'], (t) =>
    contract(t, t('Convention de partenariat', 'Partnership agreement'), [partyCo(t, ['le Partenaire 1', 'Partner 1']), partyCo(t, ['le Partenaire 2', 'Partner 2'])], [
      [t('Objet', 'Purpose'), t('La présente convention définit les modalités de la collaboration entre les partenaires pour [projet ou événement].', 'This agreement sets out how the partners will work together on [project or event].')],
      [t('Engagements du Partenaire 1', 'Partner 1 commits to'), ul([X, X])],
      [t('Engagements du Partenaire 2', 'Partner 2 commits to'), ul([X, X])],
      [t('Communication', 'Publicity'), t('Chaque partenaire peut mentionner le partenariat et utiliser le logo de l’autre pour ce projet, après validation.', 'Each partner may mention the partnership and use the other’s logo for this project once approved.')],
      [t('Aspects financiers', 'Financial terms'), t('[Contreparties, apports en nature, versements.]', '[Contributions in kind, payments.]')],
      [t('Durée et fin', 'Term and termination'), t('La convention court du [date] au [date]. Elle peut être dénoncée avec un préavis de [durée].', 'The agreement runs from [date] to [date] and may be ended with [length] notice.')],
    ])
  ),
  D('contracts', 'volunteer-agreement', ['Charte du bénévole', 'Volunteer agreement'], ['Rôle, engagements réciproques et assurance.', 'Role, mutual commitments and insurance.'], (t) =>
    doc({ look: 'friendly' }, [
      h1(t('Charte du bénévole — [Association]', 'Volunteer agreement — [Organisation]')),
      p(t('Merci de rejoindre [Association] ! Cette charte précise ce que nous attendons les uns des autres.', 'Thank you for joining [Organisation]! This agreement sets out what we can expect from each other.')),
      h2(t('Votre mission', 'Your role')),
      fields([[t('Mission', 'Role'), X], [t('Disponibilités', 'Availability'), X], [t('Référent', 'Contact person'), X]], { borders: 'horizontal' }),
      h2(t('L’association s’engage à', 'We will')),
      ul([t('vous accueillir, vous former et vous accompagner ;', 'welcome, train and support you;'), t('vous assurer pendant vos missions ;', 'insure you during your activities;'), t('rembourser vos frais sur justificatifs, selon les règles en vigueur.', 'reimburse agreed expenses on receipts.')]),
      h2(t('Le bénévole s’engage à', 'You will')),
      ul([t('respecter les valeurs et le fonctionnement de l’association ;', 'respect our values and ways of working;'), t('prévenir en cas d’absence ;', 'let us know if you cannot come;'), t('respecter la confidentialité des personnes accompagnées.', 'respect the confidentiality of the people we help.')]),
      p(t('Le bénévole peut mettre fin à son engagement à tout moment, en prévenant si possible.', 'You may stop volunteering at any time, ideally with some notice.')),
      signatures([t('Le bénévole', 'Volunteer'), t('Pour l’association', 'For the organisation')]),
    ])
  ),
];

export default [...MINUTES, ...AGENDAS, ...PROCEDURES, ...CONTRACTS];

