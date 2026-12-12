/** Text templates (1/3): CVs, letters, notes and memos. */
import { def } from '../define';
import { doc, fields, h1, h2, h3, hr, p, sp, strong, table, ul } from '../build/doc';
import { letter } from './docKit';

const D = (cat, id, title, desc, build) => def('doc', cat, id, title, desc, build);

// ---- CVs ----

const job = (title, place, dates, items) => [p(`**${title}** — ${place}`, { after: 0 }), p(dates, { italic: true, color: '#6b6b6b', after: 2 }), ul(items)];

function cvContent(t) {
  return {
    name: t('[Prénom NOM]', '[First LAST]'),
    role: t('[Intitulé du poste recherché]', '[Job title you are applying for]'),
    contact: t('[Ville] · [06 00 00 00 00] · [prenom.nom@exemple.fr] · [lien vers votre profil]', '[City] · [Phone] · [first.last@example.com] · [link to your profile]'),
    profile: t(
      '[En trois ou quatre lignes : ce que vous savez faire, pour qui, et ce que vous cherchez. Exemple : « Chef de projet avec 6 ans d’expérience dans la logistique, habitué à coordonner des équipes de 10 personnes et à tenir des budgets serrés. Je cherche un poste où piloter des projets d’amélioration continue. »]',
      '[Three or four lines: what you do well, for whom, and what you are looking for. Example: “Project manager with 6 years in logistics, used to leading teams of 10 and keeping tight budgets. Looking for a role driving continuous improvement projects.”]'
    ),
    jobs: [
      job(t('[Poste]', '[Job title]'), t('[Entreprise], [Ville]', '[Company], [City]'), t('[mois année] – aujourd’hui', '[Month year] – present'), [
        t('[Réalisation chiffrée : « Réduit les délais de livraison de 15 % en 6 mois »]', '[Measurable result: “Cut delivery times by 15% in 6 months”]'),
        t('[Responsabilité principale]', '[Main responsibility]'),
        t('[Outil, méthode ou projet marquant]', '[Notable tool, method or project]'),
      ]),
      job(t('[Poste]', '[Job title]'), t('[Entreprise], [Ville]', '[Company], [City]'), t('[mois année] – [mois année]', '[Month year] – [Month year]'), [
        t('[Réalisation chiffrée]', '[Measurable result]'),
        t('[Responsabilité principale]', '[Main responsibility]'),
      ]),
    ],
    education: [
      p(`**${t('[Diplôme]', '[Degree]')}** — ${t('[Établissement], [Ville]', '[School], [City]')}`, { after: 0 }),
      p(t('[année] · [Mention, spécialité ou projet de fin d’études]', '[Year] · [Honours, major or final project]'), { italic: true, color: '#6b6b6b' }),
    ],
    skills: [t('[Compétence métier]', '[Job skill]'), t('[Logiciel ou outil]', '[Software or tool]'), t('[Méthode]', '[Method]'), t('[Savoir-être illustré]', '[Soft skill with an example]')],
    languages: [t('Français — langue maternelle', 'English — native'), t('Anglais — courant (C1)', 'French — fluent (C1)'), t('[Langue] — [niveau]', '[Language] — [level]')],
    interests: t('[Deux ou trois centres d’intérêt qui disent quelque chose de vous : bénévolat, sport, projets personnels.]', '[Two or three interests that say something about you: volunteering, sport, side projects.]'),
  };
}

function cvTwoColumns(t, look, accent, soft) {
  const c = cvContent(t);
  const side = [
    strong(t('Contact', 'Contact'), { color: accent, size: 12, before: 0 }),
    p(c.contact.split(' · ').join('\n'), { size: 9.5 }),
    strong(t('Compétences', 'Skills'), { color: accent, size: 12 }),
    ul(c.skills),
    strong(t('Langues', 'Languages'), { color: accent, size: 12 }),
    ul(c.languages),
    strong(t('Centres d’intérêt', 'Interests'), { color: accent, size: 12 }),
    p(c.interests, { size: 9.5 }),
  ];
  const sec = (x) => strong(x, { color: accent, size: 14, before: 12 });
  const main = [strong(c.name, { size: 24, before: 0, color: '#111111' }), p(c.role, { size: 13, color: accent, after: 10 }), sec(t('Profil', 'Profile')), p(c.profile), sec(t('Expérience', 'Experience')), c.jobs, sec(t('Formation', 'Education')), c.education];
  return doc({ look, accent, margins: 1.4 }, [table([[{ blocks: side, bg: soft }, { blocks: main }]], { header: false, borders: 'none', widths: [1, 2.3] })]);
}

const CVS = [
  D('cv', 'cv-classic', ['CV classique', 'Classic CV'], ['Sobre et lisible, sections dans l’ordre attendu par les recruteurs.', 'Plain and readable, with sections in the order recruiters expect.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'classic', margins: 1.8 }, [
      h1(c.name, { align: 'center' }),
      p(c.role, { align: 'center', size: 13, after: 2 }),
      p(c.contact, { align: 'center', size: 9.5, color: '#555555' }),
      hr(),
      h2(t('Profil', 'Profile')),
      p(c.profile, { align: 'justify' }),
      h2(t('Expérience professionnelle', 'Work experience')),
      c.jobs,
      h2(t('Formation', 'Education')),
      c.education,
      h2(t('Compétences', 'Skills')),
      ul(c.skills),
      h2(t('Langues', 'Languages')),
      ul(c.languages),
      h2(t('Centres d’intérêt', 'Interests')),
      p(c.interests),
    ]);
  }),
  D('cv', 'cv-modern', ['CV moderne', 'Modern CV'], ['Bandeau de couleur, titres affirmés, idéal pour les métiers créatifs ou du numérique.', 'Colour band and bold headings, suited to creative and digital jobs.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'modern', accent: '#0f766e', margins: 1.6 }, [
      table([[{ blocks: [strong(c.name, { color: '#ffffff', size: 26 }), p(c.role, { color: '#ccfbf1', size: 13 }), p(c.contact, { color: '#ffffff', size: 9.5 })], bg: '#0f766e' }]], { header: false, borders: 'none' }),
      sp(),
      h2(t('Profil', 'Profile')),
      p(c.profile),
      h2(t('Expérience', 'Experience')),
      c.jobs,
      h2(t('Formation', 'Education')),
      c.education,
      h2(t('Compétences et langues', 'Skills and languages')),
      table([[{ blocks: [ul(c.skills)] }, { blocks: [ul(c.languages)] }]], { header: false, borders: 'none' }),
    ]);
  }),
  D('cv', 'cv-two-columns', ['CV deux colonnes', 'Two-column CV'], ['Colonne latérale pour le contact, les compétences et les langues.', 'Side column for contact details, skills and languages.'], (t) => cvTwoColumns(t, 'clean', '#1d4ed8', '#eef2ff')),
  D('cv', 'cv-minimal', ['CV minimaliste', 'Minimal CV'], ['Beaucoup de blanc, une seule couleur : l’essentiel tient sur une page.', 'Lots of white space and one colour: the essentials on one page.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'clean', accent: '#111111', margins: 2.2 }, [
      h1(c.name),
      p(`${c.role}  ·  ${c.contact}`, { size: 9.5, color: '#555555', after: 14 }),
      h3(t('PROFIL', 'PROFILE')),
      p(c.profile),
      h3(t('EXPÉRIENCE', 'EXPERIENCE')),
      c.jobs,
      h3(t('FORMATION', 'EDUCATION')),
      c.education,
      h3(t('COMPÉTENCES', 'SKILLS')),
      p(c.skills.join('  ·  ')),
    ]);
  }),
  D('cv', 'cv-student', ['CV étudiant ou premier emploi', 'Student or first-job CV'], ['La formation et les projets passent en premier, puis stages et jobs.', 'Education and projects first, then internships and part-time jobs.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'friendly', margins: 1.8 }, [
      h1(c.name),
      p(t('[Étudiant(e) en … — recherche un stage de [durée] à partir de [date]]', '[Student in … — looking for a [length] internship from [date]]'), { size: 13, color: '#c2410c' }),
      p(c.contact, { size: 9.5 }),
      h2(t('Formation', 'Education')),
      c.education,
      p(`**${t('[Baccalauréat / diplôme précédent]', '[Previous qualification]')}** — ${t('[Lycée ou école], [année]', '[School], [year]')}`),
      h2(t('Projets', 'Projects')),
      ul([t('**[Nom du projet]** — [ce que vous avez fait, avec qui, le résultat]', '**[Project name]** — [what you did, with whom, the result]'), t('**[Projet associatif ou personnel]** — [votre rôle]', '**[Club or personal project]** — [your role]')]),
      h2(t('Stages et emplois', 'Internships and jobs')),
      job(t('[Stagiaire / job d’été]', '[Intern / summer job]'), t('[Organisation], [Ville]', '[Organisation], [City]'), t('[mois – mois année]', '[Month – month year]'), [t('[Ce que vous avez appris ou réalisé]', '[What you learned or achieved]')]),
      h2(t('Compétences', 'Skills')),
      ul(c.skills),
      h2(t('Langues', 'Languages')),
      ul(c.languages),
      h2(t('Engagements et loisirs', 'Activities and interests')),
      p(c.interests),
    ]);
  }),
  D('cv', 'cv-executive', ['CV cadre dirigeant', 'Executive CV'], ['Réalisations clés mises en avant, ton sobre et élégant.', 'Key achievements up front, in a sober, elegant style.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'elegant', margins: 2 }, [
      h1(c.name),
      p(t('[Directeur / Directrice …] · [secteur] · [nombre] ans d’expérience', '[Director of …] · [industry] · [number] years of experience'), { size: 13, italic: true }),
      p(c.contact, { size: 9.5 }),
      hr(),
      h2(t('Synthèse', 'Summary')),
      p(c.profile, { align: 'justify' }),
      h2(t('Réalisations clés', 'Key achievements')),
      ul([t('[Croissance : « Chiffre d’affaires porté de 12 à 30 M€ en 4 ans »]', '[Growth: “Revenue grown from $12M to $30M in 4 years”]'), t('[Transformation : « Réorganisation de 3 sites, 250 personnes »]', '[Transformation: “Reorganised 3 sites, 250 people”]'), t('[Résultat financier ou humain marquant]', '[Notable financial or people result]')]),
      h2(t('Parcours', 'Career')),
      c.jobs,
      h2(t('Formation', 'Education')),
      c.education,
      h2(t('Mandats et engagements', 'Board roles and affiliations')),
      ul([t('[Conseil d’administration, association professionnelle…]', '[Board seat, professional body…]')]),
    ]);
  }),
  D('cv', 'cv-career-change', ['CV de reconversion', 'Career-change CV'], ['Met en avant les compétences transférables et la nouvelle formation.', 'Highlights transferable skills and new training.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'modern', accent: '#7c3aed', margins: 1.8 }, [
      h1(c.name),
      p(t('[Nouveau métier visé] — en reconversion après [nombre] ans en [ancien domaine]', '[Target job] — moving on after [number] years in [previous field]'), { size: 13, color: '#7c3aed' }),
      p(c.contact, { size: 9.5 }),
      h2(t('Mon projet', 'My goal')),
      p(t('[Pourquoi ce changement, ce que vous apportez de votre parcours, ce que vous cherchez.]', '[Why this change, what you bring from your past experience, and what you are looking for.]')),
      h2(t('Compétences transférables', 'Transferable skills')),
      table(
        [
          [t('Compétence', 'Skill'), t('Où je l’ai exercée', 'Where I used it')],
          [t('[Gestion de projet]', '[Project management]'), t('[Exemple concret dans l’ancien métier]', '[Concrete example from previous job]')],
          [t('[Relation client]', '[Customer relations]'), t('[Exemple]', '[Example]')],
          [t('[Analyse, rigueur…]', '[Analysis, accuracy…]'), t('[Exemple]', '[Example]')],
        ],
        { widths: [1, 2], headBg: '#ede9fe' }
      ),
      h2(t('Nouvelle formation', 'New training')),
      c.education,
      h2(t('Expérience', 'Experience')),
      c.jobs,
      h2(t('Langues', 'Languages')),
      ul(c.languages),
    ]);
  }),
  D('cv', 'cv-academic', ['CV universitaire', 'Academic CV'], ['Publications, enseignement, financements et communications.', 'Publications, teaching, grants and talks.'], (t) => {
    const c = cvContent(t);
    return doc({ look: 'academic', margins: 2.2, footer: { right: '{page}' } }, [
      h1(c.name),
      p(t('[Maître de conférences / doctorant(e)] · [Laboratoire], [Université]', '[Lecturer / PhD candidate] · [Lab], [University]'), { size: 12 }),
      p(c.contact, { size: 9.5 }),
      h2(t('Thèmes de recherche', 'Research interests')),
      p(t('[Deux ou trois lignes sur vos sujets de recherche.]', '[Two or three lines on your research topics.]')),
      h2(t('Formation', 'Education')),
      c.education,
      h2(t('Postes', 'Appointments')),
      ul([t('[Poste], [établissement], [années]', '[Position], [institution], [years]')]),
      h2(t('Publications', 'Publications')),
      ul([t('[Nom, I.] ([année]). [Titre de l’article]. *[Revue]*, [vol.]([n°]), [pages].', '[Surname, I.] ([year]). [Article title]. *[Journal]*, [vol.]([no.]), [pages].'), t('[Nom, I.] & [Nom, I.] ([année]). [Titre]. In *[Actes du colloque]*.', '[Surname, I.] & [Surname, I.] ([year]). [Title]. In *[Conference proceedings]*.')]),
      h2(t('Enseignement', 'Teaching')),
      table([[t('Cours', 'Course'), t('Niveau', 'Level'), t('Heures', 'Hours'), t('Années', 'Years')], ['[…]', '[…]', '[…]', '[…]']], { widths: [3, 1, 1, 1] }),
      h2(t('Financements et distinctions', 'Grants and awards')),
      ul([t('[Nom du financement], [montant], [année]', '[Grant name], [amount], [year]')]),
      h2(t('Communications', 'Talks')),
      ul([t('[Titre], [conférence], [ville], [année]', '[Title], [conference], [city], [year]')]),
    ]);
  }),
];

// ---- Letters ----

const L = (id, title, desc, o) => D('letters', id, title, desc, (t) => letter(t, typeof o === 'function' ? o(t) : o));

const LETTERS = [
  L('letter-cover', ['Lettre de motivation (offre d’emploi)', 'Cover letter (job advert)'], ['En réponse à une annonce : vous, eux, nous.', 'Replying to a job advert: you, them, us.'], (t) => ({
    subject: t('Candidature au poste de [intitulé] — réf. [référence de l’annonce]', 'Application for the position of [job title] — ref. [advert reference]'),
    body: [
      t('Votre annonce pour le poste de [intitulé], parue sur [site ou journal] le [date], a retenu toute mon attention : [ce qui vous attire dans l’entreprise ou la mission].', 'I was very interested to see your advert for the [job title] position on [website or newspaper] on [date]: [what attracts you to the company or role].'),
      t('Fort(e) de [nombre] ans d’expérience en [domaine], j’ai notamment [réalisation concrète et chiffrée]. Cette expérience m’a permis de développer [deux ou trois compétences utiles pour le poste].', 'With [number] years of experience in [field], I have [concrete, measurable achievement]. This has given me [two or three skills useful for the role].'),
      t('Rejoindre [nom de l’entreprise] me permettrait de [ce que vous apporteriez et ce que vous y trouveriez]. Je serais heureux(se) de vous exposer plus en détail mes motivations lors d’un entretien.', 'Joining [company name] would allow me to [what you would bring and gain]. I would welcome the chance to discuss my application with you in an interview.'),
    ],
    enclosures: t('CV', 'CV'),
  })),
  L('letter-spontaneous', ['Candidature spontanée', 'Speculative application'], ['Proposer ses services sans offre publiée.', 'Offering your skills when no job is advertised.'], (t) => ({
    subject: t('Candidature spontanée — [type de poste]', 'Speculative application — [type of role]'),
    body: [
      t('Je suis depuis longtemps les activités de [entreprise], en particulier [projet, produit ou valeur qui vous parle]. C’est pourquoi je souhaite vous proposer ma candidature pour un poste de [type de poste].', 'I have followed [company]’s work for some time, especially [project, product or value that speaks to you], and would like to offer my services as a [type of role].'),
      t('Actuellement [situation], j’ai acquis [compétences] en [contexte]. Je pense pouvoir contribuer rapidement à [besoin probable de l’entreprise].', 'I am currently [situation] and have built [skills] through [context]. I believe I could quickly contribute to [likely need of the company].'),
      t('Je me tiens à votre disposition pour un échange, même informel, afin de voir comment mon profil pourrait répondre à vos besoins.', 'I would be glad to talk, even informally, about how my background could meet your needs.'),
    ],
    enclosures: t('CV', 'CV'),
  })),
  L('letter-internship', ['Demande de stage ou d’alternance', 'Internship or apprenticeship request'], ['Pour étudiants : dates, école, objectifs.', 'For students: dates, school and goals.'], (t) => ({
    subject: t('Demande de stage de [durée] à partir du [date]', 'Request for a [length] internship from [date]'),
    body: [
      t('Étudiant(e) en [année et formation] à [établissement], je dois effectuer un stage de [durée] à partir du [date]. Votre structure, reconnue pour [domaine], correspond exactement à ce que je souhaite découvrir.', 'I am a [year] student in [course] at [school] and need to complete a [length] internship from [date]. Your organisation, known for [field], is exactly where I would like to learn.'),
      t('Au cours de ma formation, j’ai [projet ou expérience utile]. Curieux(se) et rigoureux(se), je souhaite mettre ces acquis au service de vos équipes tout en apprenant à vos côtés.', 'During my studies I have [useful project or experience]. I am curious and careful, and keen to put this to use in your team while learning from you.'),
      t('Une convention de stage sera établie avec mon école. Je reste disponible pour un entretien à votre convenance.', 'My school will provide an internship agreement. I am available for an interview at your convenience.'),
    ],
    enclosures: t('CV, calendrier de la formation', 'CV, course calendar'),
  })),
  L('letter-thanks-interview', ['Remerciement après entretien', 'Thank-you after an interview'], ['Courte lettre envoyée dans les 48 heures.', 'Short letter sent within 48 hours.'], (t) => ({
    subject: t('Entretien du [date] — poste de [intitulé]', 'Interview on [date] — [job title] position'),
    salutation: t('Madame [Nom], / Monsieur [Nom],', 'Dear [Name],'),
    body: [
      t('Je vous remercie pour le temps que vous m’avez accordé le [date] lors de notre entretien pour le poste de [intitulé].', 'Thank you for taking the time to meet me on [date] to discuss the [job title] position.'),
      t('Notre échange sur [sujet abordé] a renforcé ma motivation. Je suis convaincu(e) que [compétence ou expérience] me permettrait de contribuer rapidement à [objectif de l’équipe].', 'Our conversation about [topic] strengthened my interest. I am confident that my [skill or experience] would help me contribute quickly to [team goal].'),
      t('Je reste à votre disposition pour toute information complémentaire.', 'Please let me know if you need any further information.'),
    ],
    closing: t('Avec mes remerciements renouvelés, je vous prie d’agréer mes salutations distinguées.', 'With thanks again,\nYours sincerely,'),
  })),
  L('letter-resignation', ['Lettre de démission', 'Resignation letter'], ['Annonce claire, préavis et remerciements.', 'Clear notice, notice period and thanks.'], (t) => ({
    subject: t('Démission du poste de [intitulé]', 'Resignation from the position of [job title]'),
    registered: true,
    body: [
      t('Je vous informe par la présente de ma décision de démissionner de mon poste de [intitulé], que j’occupe depuis le [date d’embauche].', 'Please accept this letter as formal notice of my resignation from my position as [job title], which I have held since [start date].'),
      t('Conformément à [mon contrat / la convention collective], mon préavis d’une durée de [durée] débutera à la réception de ce courrier ; mon dernier jour de travail sera donc le [date].', 'In line with [my contract], my notice period of [length] starts on receipt of this letter; my last working day will therefore be [date].'),
      t('Je m’engage à faciliter la transmission de mes dossiers. Je vous remercie pour la confiance accordée et les années passées au sein de l’équipe.', 'I will do everything I can to hand over my work smoothly. Thank you for your trust and for the time I have spent with the team.'),
      t('Je vous serais reconnaissant(e) de me remettre, à la fin de mon contrat, mon certificat de travail, le reçu pour solde de tout compte et l’attestation destinée à France Travail.', 'I would be grateful if you could provide my final payslip and any employment certificate at the end of my contract.'),
    ],
  })),
  L('letter-leave-request', ['Demande de congés', 'Leave request'], ['Demander des jours de congé à son responsable.', 'Asking your manager for time off.'], (t) => ({
    subject: t('Demande de congés du [date] au [date]', 'Leave request from [date] to [date]'),
    salutation: t('Madame, Monsieur,', 'Dear [Name],'),
    body: [
      t('Je souhaite poser [nombre] jours de congés payés du [date] au [date] inclus, avec une reprise le [date].', 'I would like to request [number] days of annual leave from [date] to [date] inclusive, returning on [date].'),
      t('J’ai pris soin d’organiser mon absence : [collègue] assurera le suivi de [dossiers en cours], et mes dossiers urgents seront clos avant mon départ.', 'I have arranged cover: [colleague] will look after [ongoing work], and urgent items will be closed before I leave.'),
      t('Je vous remercie de bien vouloir me confirmer votre accord.', 'I would be grateful if you could confirm your approval.'),
    ],
    closing: t('Je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.', 'Kind regards,'),
  })),
  L('letter-raise', ['Demande d’augmentation', 'Pay rise request'], ['Argumenter à partir des résultats obtenus.', 'Making the case from results achieved.'], (t) => ({
    subject: t('Demande d’entretien au sujet de ma rémunération', 'Request for a meeting about my salary'),
    body: [
      t('Depuis mon arrivée le [date], mes responsabilités ont évolué : [nouvelles missions]. Au cours de l’année écoulée, j’ai notamment [résultats chiffrés].', 'Since I joined on [date], my responsibilities have grown: [new duties]. Over the past year I have [measurable results].'),
      t('Au regard de ces éléments et des rémunérations constatées pour des postes comparables, je souhaiterais que nous puissions échanger sur une revalorisation de mon salaire.', 'In view of this, and of pay for comparable roles, I would like to discuss a review of my salary.'),
      t('Je reste disponible pour un entretien à la date qui vous conviendra.', 'I am available to meet whenever suits you.'),
    ],
  })),
  L('letter-complaint', ['Réclamation', 'Complaint'], ['Signaler un problème et demander une solution précise.', 'Report a problem and ask for a specific remedy.'], (t) => ({
    subject: t('Réclamation — commande n° [numéro] du [date]', 'Complaint — order no. [number] of [date]'),
    ref: t('Client n° [numéro]', 'Customer no. [number]'),
    body: [
      t('Le [date], j’ai [acheté / commandé / souscrit] [produit ou service] pour un montant de [montant]. Or, [description précise du problème constaté le [date]].', 'On [date] I [bought / ordered / subscribed to] [product or service] for [amount]. However, [precise description of the problem noticed on [date]].'),
      t('Malgré [mes démarches précédentes : appel du [date], courriel du [date]], le problème n’est toujours pas résolu.', 'Despite [previous steps: phone call on [date], email on [date]], the problem has not been resolved.'),
      t('Je vous demande donc de [remplacer le produit / me rembourser / intervenir] dans un délai de [nombre] jours à compter de la réception de ce courrier.', 'I therefore ask you to [replace the product / refund me / send someone] within [number] days of receiving this letter.'),
    ],
    enclosures: t('copie de la facture, photos', 'copy of invoice, photos'),
  })),
  L('letter-cancellation', ['Résiliation d’abonnement', 'Subscription cancellation'], ['Mettre fin à un contrat (téléphone, salle de sport, assurance…).', 'Ending a contract (phone, gym, insurance…).'], (t) => ({
    subject: t('Résiliation du contrat n° [numéro]', 'Cancellation of contract no. [number]'),
    registered: true,
    body: [
      t('Titulaire du contrat n° [numéro] souscrit le [date], je vous informe de ma décision de le résilier à compter du [date], conformément à [l’article … des conditions générales / la loi applicable].', 'I hold contract no. [number], taken out on [date]. I hereby give notice that I wish to cancel it from [date], in accordance with [clause … of the terms and conditions].'),
      t('Je vous remercie de cesser tout prélèvement à partir de cette date et de m’adresser une confirmation écrite de la résiliation.', 'Please stop all direct debits from that date and send me written confirmation of the cancellation.'),
      t('Le cas échéant, je vous retournerai [le matériel] selon les modalités que vous m’indiquerez.', 'Where applicable, I will return [the equipment] as you instruct.'),
    ],
  })),
  L('letter-notice-tenant', ['Congé du locataire', 'Tenant’s notice to leave'], ['Prévenir son propriétaire de son départ.', 'Telling your landlord you are moving out.'], (t) => ({
    subject: t('Congé du logement situé [adresse]', 'Notice to vacate [address]'),
    registered: true,
    body: [
      t('Locataire du logement situé [adresse] depuis le [date], je vous informe de mon intention de quitter les lieux. Le préavis de [un / trois] mois débute à la réception de cette lettre ; je libérerai donc le logement au plus tard le [date].', 'I have rented the property at [address] since [date] and am writing to give notice that I will leave. My [one / three]-month notice period starts on receipt of this letter, so I will leave by [date] at the latest.'),
      t('Je vous propose de convenir ensemble d’une date pour l’état des lieux de sortie et la remise des clés.', 'I suggest we agree on a date for the check-out inspection and return of the keys.'),
      t('Je vous remercie de me restituer le dépôt de garantie dans les délais prévus, à l’adresse suivante : [nouvelle adresse].', 'Please return my deposit within the legal time limit to my new address: [new address].'),
    ],
  })),
  L('letter-payment-reminder', ['Relance de facture impayée', 'Unpaid invoice reminder'], ['Rappel courtois puis ferme d’un paiement en retard.', 'A polite but firm reminder of a late payment.'], (t) => ({
    subject: t('Relance — facture n° [numéro] du [date]', 'Reminder — invoice no. [number] of [date]'),
    body: [
      t('Sauf erreur de notre part, la facture n° [numéro] d’un montant de [montant] TTC, arrivée à échéance le [date], reste à ce jour impayée.', 'According to our records, invoice no. [number] for [amount], due on [date], remains unpaid.'),
      t('Il s’agit peut-être d’un simple oubli : nous vous remercions de bien vouloir procéder au règlement sous huit jours, par [virement sur le compte indiqué sur la facture].', 'This may simply be an oversight; please arrange payment within eight days by [bank transfer to the account shown on the invoice].'),
      t('Si votre paiement a été effectué entre-temps, merci de ne pas tenir compte de ce courrier.', 'If you have already paid, please disregard this letter.'),
    ],
    enclosures: t('copie de la facture', 'copy of invoice'),
  })),
  L('letter-formal-notice', ['Mise en demeure', 'Letter before action'], ['Dernière étape amiable avant une action en justice.', 'The last friendly step before legal action.'], (t) => ({
    subject: t('Mise en demeure', 'Formal notice before action'),
    registered: true,
    body: [
      t('Par [contrat / commande / facture] du [date], vous vous êtes engagé(e) à [obligation]. Malgré mes relances du [dates], cette obligation n’a pas été exécutée.', 'Under [contract / order / invoice] of [date], you agreed to [obligation]. Despite my reminders of [dates], this has not been done.'),
      t('Je vous mets donc en demeure de [payer la somme de … / exécuter …] dans un délai de [nombre] jours à compter de la réception de la présente.', 'I therefore formally require you to [pay … / carry out …] within [number] days of receiving this letter.'),
      t('À défaut, je me réserve le droit de saisir la juridiction compétente, sans autre avis.', 'Failing this, I reserve the right to take legal action without further notice.'),
    ],
  })),
  L('letter-refund', ['Demande de remboursement', 'Refund request'], ['Obtenir le remboursement d’un achat ou d’un trop-perçu.', 'Getting money back for a purchase or overpayment.'], (t) => ({
    subject: t('Demande de remboursement — [référence]', 'Refund request — [reference]'),
    body: [
      t('Le [date], j’ai réglé la somme de [montant] pour [objet]. [Le produit a été retourné le … / la prestation a été annulée le … / un double prélèvement a eu lieu le …].', 'On [date] I paid [amount] for [item]. [The product was returned on … / the service was cancelled on … / I was charged twice on …].'),
      t('Je vous remercie de bien vouloir me rembourser cette somme sur le compte suivant : [IBAN ou moyen de paiement initial].', 'Please refund this amount to [the original payment method / my account].'),
    ],
    enclosures: t('justificatif de paiement', 'proof of payment'),
  })),
  L('letter-address-change', ['Changement d’adresse', 'Change of address'], ['Informer une banque, un fournisseur ou une administration.', 'Telling a bank, supplier or public office.'], (t) => ({
    subject: t('Changement d’adresse — dossier n° [numéro]', 'Change of address — account no. [number]'),
    body: [
      t('Je vous informe qu’à compter du [date], ma nouvelle adresse est la suivante : [nouvelle adresse].', 'Please note that from [date] my new address will be: [new address].'),
      t('Je vous remercie de mettre à jour mon dossier et d’y adresser désormais tous vos courriers.', 'Please update your records and send all future correspondence there.'),
    ],
    closing: t('Je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.', 'Yours faithfully,'),
  })),
  L('letter-recommendation', ['Lettre de recommandation', 'Reference letter'], ['Recommander un ancien collaborateur, stagiaire ou élève.', 'Recommending a former employee, intern or student.'], (t) => ({
    subject: t('Recommandation en faveur de [Prénom Nom]', 'Reference for [First Last]'),
    salutation: t('Madame, Monsieur,', 'To whom it may concern,'),
    body: [
      t('J’ai eu le plaisir de travailler avec [Prénom Nom] du [date] au [date], en tant que [poste] au sein de [service / entreprise], où j’étais son/sa [lien hiérarchique].', 'I worked with [First Last] from [date] to [date], when they were [role] in [department / company] and I was their [relationship].'),
      t('[Prénom] s’est distingué(e) par [qualités], notamment lors de [exemple concret]. Son travail a permis de [résultat].', '[First name] stood out for [qualities], especially when [concrete example]. Their work led to [result].'),
      t('Je recommande [Prénom] sans réserve et reste à votre disposition pour tout renseignement : [téléphone, e-mail].', 'I recommend [First name] without reservation and am happy to answer any questions: [phone, email].'),
    ],
    closing: t('Veuillez agréer, Madame, Monsieur, l’expression de mes salutations distinguées.', 'Yours faithfully,'),
    sign: t('[Prénom Nom]\n[Fonction, entreprise]', '[First Last]\n[Role, company]'),
  })),
  L('letter-welcome-employee', ['Lettre de bienvenue (nouvel arrivant)', 'Welcome letter (new hire)'], ['Accueillir un nouveau collègue : premier jour, contacts.', 'Welcoming a new colleague: first day, contacts.'], (t) => ({
    subject: t('Bienvenue chez [entreprise] !', 'Welcome to [company]!'),
    salutation: t('Bonjour [Prénom],', 'Dear [First name],'),
    body: [
      t('Toute l’équipe se réjouit de vous accueillir le [date] en tant que [poste].', 'The whole team is delighted that you are joining us on [date] as [job title].'),
      table(
        [
          [t('Votre premier jour', 'Your first day'), ''],
          [t('Heure et lieu', 'Time and place'), t('[9 h 00], [accueil, adresse]', '[9:00 am], [reception, address]')],
          [t('Qui vous accueille', 'Who will meet you'), t('[Nom, fonction, téléphone]', '[Name, role, phone]')],
          [t('À apporter', 'Please bring'), t('[pièce d’identité, RIB, …]', '[ID, bank details, …]')],
          [t('Au programme', 'Programme'), t('[visite, rencontre de l’équipe, déjeuner, installation du poste]', '[tour, meet the team, lunch, IT set-up]')],
        ],
        { widths: [1, 2] }
      ),
      t('N’hésitez pas à me contacter d’ici là si vous avez la moindre question.', 'Do get in touch before then if you have any questions.'),
    ],
    closing: t('À très bientôt,', 'See you soon,'),
  })),
  L('letter-invitation', ['Lettre d’invitation', 'Invitation letter'], ['Inviter à un événement professionnel ou associatif.', 'Inviting someone to a business or club event.'], (t) => ({
    subject: t('Invitation — [nom de l’événement], le [date]', 'Invitation — [event name] on [date]'),
    body: [
      t('Nous avons le plaisir de vous inviter à [événement], qui se tiendra le [date] à [heure], à [lieu].', 'We are pleased to invite you to [event] on [date] at [time], at [place].'),
      t('Au programme : [temps forts]. La rencontre sera suivie de [cocktail, déjeuner…].', 'The programme includes [highlights], followed by [drinks, lunch…].'),
      t('Merci de confirmer votre présence avant le [date] auprès de [contact].', 'Please reply by [date] to [contact].'),
    ],
    closing: t('Dans l’attente du plaisir de vous accueillir, nous vous prions d’agréer nos salutations distinguées.', 'We look forward to welcoming you.\nKind regards,'),
  })),
  L('letter-client-info', ['Lettre d’information aux clients', 'Customer announcement'], ['Annoncer un changement : tarifs, horaires, déménagement.', 'Announcing a change: prices, hours, new premises.'], (t) => ({
    subject: t('[Changement à annoncer] à partir du [date]', '[Change being announced] from [date]'),
    salutation: t('Chère cliente, cher client,', 'Dear customer,'),
    body: [
      t('Nous souhaitons vous informer qu’à compter du [date], [nature du changement].', 'We would like to let you know that from [date], [what is changing].'),
      t('Ce changement nous permettra de [bénéfice pour le client]. Concrètement, pour vous : [ce qui change et ce qui ne change pas].', 'This will allow us to [benefit to the customer]. In practice: [what changes and what stays the same].'),
      t('Notre équipe reste à votre écoute au [téléphone] ou à [e-mail].', 'Our team is here to help on [phone] or at [email].'),
    ],
    closing: t('Merci de votre confiance,', 'Thank you for your loyalty,'),
  })),
  L('letter-sworn-statement', ['Attestation sur l’honneur', 'Statutory declaration'], ['Déclarer un fait sous sa responsabilité.', 'Declaring a fact on your own responsibility.'], (t) => ({
    subject: t('Attestation sur l’honneur', 'Declaration on honour'),
    to: '',
    salutation: '',
    body: [
      t('Je soussigné(e) [Prénom Nom], né(e) le [date] à [lieu], demeurant [adresse],', 'I, the undersigned, [First Last], born on [date] in [place], residing at [address],'),
      t('atteste sur l’honneur que [fait déclaré, de façon précise et datée].', 'declare on my honour that [statement of fact, precise and dated].'),
      t('Fait pour servir et valoir ce que de droit.', 'Made for all legal purposes.'),
    ],
    closing: t('Fait à [ville], le [date].', 'Signed at [place] on [date].'),
  })),
  L('letter-accommodation', ['Attestation d’hébergement', 'Proof of accommodation letter'], ['Attester qu’une personne est hébergée chez soi.', 'Confirming that someone lives at your home.'], (t) => ({
    subject: t('Attestation d’hébergement', 'Letter confirming accommodation'),
    to: '',
    salutation: '',
    body: [
      t('Je soussigné(e) [Prénom Nom], né(e) le [date] à [lieu], demeurant [adresse],', 'I, [First Last], born on [date] in [place], of [address],'),
      t('atteste héberger à mon domicile, depuis le [date], [Prénom Nom], né(e) le [date] à [lieu].', 'confirm that [First Last], born on [date] in [place], has lived at my home since [date].'),
      t('Je joins à la présente une copie de ma pièce d’identité et un justificatif de domicile de moins de trois mois.', 'I enclose a copy of my ID and a proof of address dated within the last three months.'),
    ],
    closing: t('Fait à [ville], le [date], pour servir et valoir ce que de droit.', 'Signed at [place] on [date].'),
  })),
  L('letter-proxy', ['Procuration', 'Letter of authority'], ['Autoriser quelqu’un à agir à sa place pour une démarche.', 'Authorising someone to act on your behalf.'], (t) => ({
    subject: t('Procuration', 'Letter of authority'),
    to: '',
    salutation: '',
    body: [
      t('Je soussigné(e) [Prénom Nom], né(e) le [date], demeurant [adresse], donne procuration à [Prénom Nom], né(e) le [date], demeurant [adresse],', 'I, [First Last], born on [date], of [address], authorise [First Last], born on [date], of [address],'),
      t('pour effectuer en mon nom la démarche suivante : [retrait d’un colis, d’un document, signature…], le [date] ou jusqu’au [date].', 'to act on my behalf for: [collecting a parcel or document, signing…], on [date] or until [date].'),
      t('Le mandataire présentera sa pièce d’identité ainsi qu’une copie de la mienne.', 'The authorised person will show their ID and a copy of mine.'),
    ],
    closing: t('Fait à [ville], le [date].', 'Signed at [place] on [date].'),
    sign: t('Signature du mandant :\n\n\nSignature du mandataire :', 'Signature of the person giving authority:\n\n\nSignature of the authorised person:'),
  })),
  L('letter-dispute-fine', ['Contestation', 'Appeal letter'], ['Contester une décision, une facture ou une amende.', 'Challenging a decision, bill or fine.'], (t) => ({
    subject: t('Contestation — [référence de la décision ou de l’avis]', 'Appeal — [reference of the decision or notice]'),
    registered: true,
    body: [
      t('J’ai reçu le [date] [l’avis / la facture / la décision] référencé(e) [numéro], portant sur [objet].', 'On [date] I received [the notice / bill / decision] ref. [number] concerning [subject].'),
      t('Je conteste [cette décision / ce montant] pour les raisons suivantes : [motifs précis, avec dates et faits].', 'I wish to challenge [this decision / amount] for the following reasons: [precise grounds, with dates and facts].'),
      t('Je vous demande en conséquence de [annuler / revoir / rectifier] et vous transmets les justificatifs correspondants.', 'I therefore ask you to [cancel / review / correct] it and enclose supporting documents.'),
    ],
    enclosures: t('[liste des justificatifs]', '[list of documents]'),
  })),
  L('letter-school-absence', ['Mot d’absence pour l’école', 'School absence note'], ['Justifier l’absence d’un enfant.', 'Explaining a child’s absence.'], (t) => ({
    subject: t('Absence de [Prénom Nom], classe de [classe]', 'Absence of [First Last], class [class]'),
    to: t('[Nom de l’enseignant(e)]\n[Établissement]', '[Teacher’s name]\n[School]'),
    salutation: t('Madame, Monsieur,', 'Dear [Teacher’s name],'),
    body: [
      t('Je vous informe que mon enfant [Prénom] [a été / sera] absent(e) le [date / du … au …] en raison de [motif].', 'Please excuse my child [First name], who [was / will be] absent on [date / from … to …] because of [reason].'),
      t('Je vous remercie de bien vouloir lui indiquer le travail à rattraper.', 'I would be grateful if you could let them know what work to catch up on.'),
    ],
    closing: t('Avec mes remerciements,', 'Many thanks,'),
    sign: t('[Prénom Nom], [père / mère / responsable légal]', '[First Last], [parent / guardian]'),
  })),
  L('letter-condolences', ['Lettre de condoléances', 'Condolence letter'], ['Quelques mots simples et sincères.', 'A few simple, sincere words.'], (t) => ({
    subject: '',
    to: '',
    salutation: t('Chère [Prénom], / Cher [Prénom],', 'Dear [First name],'),
    body: [
      t('C’est avec une grande tristesse que j’ai appris le décès de [nom]. Je tenais à vous dire combien je pense à vous et à vos proches.', 'I was so sorry to hear of the death of [name]. I wanted to let you know that I am thinking of you and your family.'),
      t('Je garderai le souvenir de [souvenir ou qualité de la personne].', 'I will always remember [memory or quality of the person].'),
      t('Si je peux vous être utile, de quelque manière que ce soit, n’hésitez pas.', 'If there is anything at all I can do, please do let me know.'),
    ],
    closing: t('Avec toute mon amitié,', 'With deepest sympathy,'),
    sign: t('[Prénom]', '[First name]'),
  })),
  L('letter-business-proposal', ['Courrier de prospection', 'Sales prospecting letter'], ['Présenter une offre à un prospect.', 'Introducing an offer to a prospect.'], (t) => ({
    subject: t('[Bénéfice principal] pour [entreprise du prospect]', '[Main benefit] for [prospect’s company]'),
    salutation: t('Madame [Nom], / Monsieur [Nom],', 'Dear [Name],'),
    body: [
      t('Les [type d’entreprises] comme la vôtre font souvent face à [problème précis]. Chez [votre entreprise], nous aidons nos clients à [résultat].', 'Businesses like yours often face [specific problem]. At [your company] we help our clients [result].'),
      t('Par exemple, [client de référence] a obtenu [résultat chiffré] en [durée].', 'For example, [reference client] achieved [measurable result] in [time].'),
      t('Je vous propose un échange de 20 minutes la semaine du [date] pour voir si nous pouvons vous être utiles. Je me permettrai de vous appeler le [date].', 'Could we have a 20-minute call in the week of [date] to see whether we could help? I will give you a ring on [date].'),
    ],
    closing: t('Bien cordialement,', 'Kind regards,'),
    sign: t('[Prénom Nom]\n[Fonction] · [téléphone]', '[First Last]\n[Role] · [phone]'),
  })),
];

// ---- Notes and memos ----

const memoHead = (t, kind, o = {}) => [
  h1(kind, { color: o.color }),
  fields(
    [
      [t('De', 'From'), t('[Nom, fonction]', '[Name, role]')],
      [t('À', 'To'), o.to || t('[Destinataires]', '[Recipients]')],
      [t('Date', 'Date'), t('[jj/mm/aaaa]', '[dd/mm/yyyy]')],
      [t('Objet', 'Subject'), o.subject || t('[Objet]', '[Subject]')],
    ],
    { borders: 'horizontal', widths: [1, 5] }
  ),
  sp(),
];

const NOTES = [
  D('notes', 'memo-service', ['Note de service', 'Staff notice'], ['Annoncer une consigne ou une décision à toute une équipe.', 'Announcing an instruction or decision to a whole team.'], (t) =>
    doc({ look: 'report' }, [
      memoHead(t, t('Note de service', 'Staff notice'), { to: t('Ensemble du personnel', 'All staff') }),
      p(t('À compter du [date], [nouvelle règle ou décision].', 'From [date], [new rule or decision].'), { align: 'justify' }),
      h2(t('Ce qui change', 'What changes')),
      ul([t('[Point 1]', '[Point 1]'), t('[Point 2]', '[Point 2]'), t('[Point 3]', '[Point 3]')]),
      h2(t('Pourquoi', 'Why')),
      p(t('[Raison de la décision, en deux ou trois phrases.]', '[Reason for the decision, in two or three sentences.]')),
      h2(t('Contact', 'Contact')),
      p(t('Pour toute question : [nom, téléphone, e-mail].', 'Questions: [name, phone, email].')),
      sp(),
      p(t('[Signature, fonction]', '[Signature, role]'), { align: 'right' }),
    ])
  ),
  D('notes', 'memo-internal', ['Mémo interne', 'Internal memo'], ['Message court entre services.', 'A short message between departments.'], (t) =>
    doc({ look: 'clean' }, [
      memoHead(t, t('Mémo', 'Memo')),
      p(t('[Contexte en une phrase.]', '[Context in one sentence.]')),
      p(t('[Information ou demande principale.]', '[Main information or request.]')),
      p(t('**Action attendue :** [qui fait quoi, pour quand].', '**Action needed:** [who does what, by when].')),
    ])
  ),
  D('notes', 'memo-synthesis', ['Note de synthèse', 'Briefing note'], ['Résumer un dossier pour une décision rapide.', 'Summing up a matter for a quick decision.'], (t) =>
    doc({ look: 'report', footer: { center: '{page} / {pages}' } }, [
      memoHead(t, t('Note de synthèse', 'Briefing note')),
      h2(t('En bref', 'Key points')),
      ul([t('[L’essentiel en une ligne]', '[The essentials in one line]'), t('[Enjeu principal]', '[Main issue]'), t('[Recommandation]', '[Recommendation]')]),
      h2(t('1. Contexte', '1. Background')),
      p(t('[Faits et chiffres clés.]', '[Key facts and figures.]'), { align: 'justify' }),
      h2(t('2. Analyse', '2. Analysis')),
      p(t('[Points forts, points faibles, risques.]', '[Strengths, weaknesses, risks.]'), { align: 'justify' }),
      h2(t('3. Options', '3. Options')),
      table(
        [
          [t('Option', 'Option'), t('Avantages', 'Pros'), t('Inconvénients', 'Cons'), t('Coût', 'Cost')],
          ['A', '[…]', '[…]', '[…]'],
          ['B', '[…]', '[…]', '[…]'],
          ['C', '[…]', '[…]', '[…]'],
        ],
        { widths: [0.8, 2, 2, 1] }
      ),
      h2(t('4. Recommandation', '4. Recommendation')),
      p(t('[Option retenue et prochaines étapes.]', '[Preferred option and next steps.]')),
    ])
  ),
  D('notes', 'memo-information', ['Note d’information', 'Information note'], ['Informer sans demander de décision.', 'Sharing information, no decision required.'], (t) =>
    doc({ look: 'clean' }, [
      memoHead(t, t('Note d’information', 'Information note')),
      p(t('[Ce que les lecteurs doivent savoir, en commençant par le plus important.]', '[What readers need to know, most important first.]')),
      h2(t('Détails', 'Details')),
      ul([t('[Date, lieu, chiffres]', '[Dates, places, figures]'), t('[Personnes concernées]', '[Who is affected]')]),
      h2(t('Pour en savoir plus', 'Find out more')),
      p(t('[Lien, document ou contact.]', '[Link, document or contact.]')),
    ])
  ),
  D('notes', 'memo-decision', ['Note de décision', 'Decision memo'], ['Soumettre une décision à valider.', 'Putting a decision up for approval.'], (t) =>
    doc({ look: 'report' }, [
      memoHead(t, t('Note de décision', 'Decision memo')),
      h2(t('Décision demandée', 'Decision requested')),
      p(t('[Formulez la décision en une phrase, avec la date limite.]', '[State the decision in one sentence, with the deadline.]')),
      h2(t('Éléments', 'Background')),
      ul([t('[Fait 1]', '[Fact 1]'), t('[Fait 2]', '[Fact 2]'), t('[Impact budgétaire : …]', '[Budget impact: …]')]),
      h2(t('Avis', 'Opinions')),
      table([[t('Service', 'Team'), t('Avis', 'Opinion'), t('Commentaire', 'Comment')], ['[…]', t('Favorable', 'For'), '[…]'], ['[…]', t('Réservé', 'With reservations'), '[…]']], { widths: [1.5, 1, 3] }),
      h2(t('Validation', 'Approval')),
      table([[t('☐ Accordé', '☐ Approved'), t('☐ Refusé', '☐ Rejected'), t('☐ À revoir', '☐ To be revised')], [t('Nom :', 'Name:'), t('Date :', 'Date:'), t('Signature :', 'Signature:')]], { header: false }),
    ])
  ),
  D('notes', 'memo-brief', ['Note de cadrage', 'Project brief'], ['Poser les objectifs, le périmètre et les contraintes d’un projet.', 'Setting out a project’s goals, scope and constraints.'], (t) =>
    doc({ look: 'modern', footer: { center: '{page} / {pages}' } }, [
      h1(t('Note de cadrage — [Nom du projet]', 'Project brief — [Project name]')),
      fields([[t('Commanditaire', 'Sponsor'), '[…]'], [t('Chef de projet', 'Project manager'), '[…]'], [t('Version', 'Version'), t('[1.0 du jj/mm/aaaa]', '[1.0, dd/mm/yyyy]')]], { borders: 'horizontal' }),
      h2(t('Contexte et enjeux', 'Context and stakes')),
      p(t('[Pourquoi ce projet, maintenant.]', '[Why this project, and why now.]')),
      h2(t('Objectifs', 'Goals')),
      ul([t('[Objectif mesurable 1]', '[Measurable goal 1]'), t('[Objectif mesurable 2]', '[Measurable goal 2]')]),
      h2(t('Périmètre', 'Scope')),
      table([[t('Inclus', 'In scope'), t('Exclu', 'Out of scope')], ['[…]', '[…]'], ['[…]', '[…]']]),
      h2(t('Livrables et jalons', 'Deliverables and milestones')),
      table([[t('Jalon', 'Milestone'), t('Livrable', 'Deliverable'), t('Date', 'Date')], ['[…]', '[…]', '[…]'], ['[…]', '[…]', '[…]']], { widths: [1.5, 3, 1] }),
      h2(t('Ressources et budget', 'Resources and budget')),
      p('[…]'),
      h2(t('Risques', 'Risks')),
      table([[t('Risque', 'Risk'), t('Probabilité', 'Likelihood'), t('Impact', 'Impact'), t('Parade', 'Mitigation')], ['[…]', t('Moyenne', 'Medium'), t('Fort', 'High'), '[…]']], { widths: [2, 1, 1, 2] }),
      h2(t('Gouvernance', 'Governance')),
      p(t('[Comité de pilotage, fréquence des points, qui décide.]', '[Steering committee, meeting frequency, who decides.]')),
    ])
  ),
  D('notes', 'memo-handover', ['Note de passation', 'Handover note'], ['Transmettre ses dossiers avant un départ ou des congés.', 'Handing over work before leaving or a holiday.'], (t) =>
    doc({ look: 'clean' }, [
      h1(t('Note de passation', 'Handover note')),
      fields([[t('De', 'From'), '[…]'], [t('À', 'To'), '[…]'], [t('Période', 'Period'), t('du [date] au [date]', 'from [date] to [date]')]], { borders: 'horizontal' }),
      h2(t('Dossiers en cours', 'Ongoing work')),
      table([[t('Dossier', 'Item'), t('État', 'Status'), t('Prochaine étape', 'Next step'), t('Échéance', 'Due')], ['[…]', '[…]', '[…]', '[…]'], ['[…]', '[…]', '[…]', '[…]'], ['[…]', '[…]', '[…]', '[…]']], { widths: [2, 1.4, 2, 1] }),
      h2(t('Contacts utiles', 'Useful contacts')),
      table([[t('Nom', 'Name'), t('Rôle', 'Role'), t('Coordonnées', 'Contact')], ['[…]', '[…]', '[…]']]),
      h2(t('Accès et documents', 'Access and documents')),
      ul([t('[Où trouver les fichiers]', '[Where the files are]'), t('[Outils et comptes à utiliser]', '[Tools and accounts to use]')]),
      h2(t('Points de vigilance', 'Watch out for')),
      ul(['[…]']),
    ])
  ),
  D('notes', 'memo-meeting-request', ['Demande de réunion', 'Meeting request'], ['Proposer une réunion : but, participants, créneaux.', 'Proposing a meeting: purpose, people and slots.'], (t) =>
    doc({ look: 'clean' }, [
      memoHead(t, t('Demande de réunion', 'Meeting request')),
      h2(t('Objectif', 'Purpose')),
      p(t('[Ce que la réunion doit permettre de décider ou de produire.]', '[What the meeting should decide or produce.]')),
      h2(t('Participants proposés', 'Suggested attendees')),
      ul(['[…]', '[…]']),
      h2(t('Créneaux possibles', 'Possible times')),
      table([[t('Date', 'Date'), t('Horaire', 'Time'), t('Lieu', 'Place')], ['[…]', '[…]', '[…]'], ['[…]', '[…]', '[…]']]),
      h2(t('À préparer', 'Preparation')),
      ul(['[…]']),
    ])
  ),
];

export default [...CVS, ...LETTERS, ...NOTES];
