/** Shared pieces of text templates: letters, minutes, forms, legal notice. */
import { doc, fields, h1, h2, p, sp, table, ul } from '../build/doc';

/** Sender, recipient, place and date blocks of a letter. */
export function letterHead(t, o = {}) {
  const sender = o.from ?? t('[Prénom Nom]\n[Adresse]\n[Code postal] [Ville]\n[Téléphone] · [E-mail]', '[First and last name]\n[Street address]\n[City], [Postcode]\n[Phone] · [Email]');
  const recipient = o.to ?? t('[Nom du destinataire]\n[Société ou service]\n[Adresse]\n[Code postal] [Ville]', '[Recipient name]\n[Company or department]\n[Street address]\n[City], [Postcode]');
  return [
    p(sender, { after: 18 }),
    recipient ? p(recipient, { indent: 9, after: 18 }) : null,
    p(o.date ?? t('[Ville], le [date]', '[Date]'), { indent: 9, after: 18 }),
    ...(o.ref ? [p(o.ref, { after: 4 })] : []),
    ...(o.registered ? [p(t('**Lettre recommandée avec accusé de réception**', '**Sent by recorded delivery**'), { after: 4 })] : []),
    o.subject ? p(`**${t('Objet :', 'Subject:')}** ${o.subject}`, { after: 18 }) : null,
  ];
}

/**
 * A letter. o: { look, subject, salutation, body: [paragraphs], closing, sign, ps, enclosures, registered, from, to, ref }
 */
export function letter(t, o) {
  return doc({ look: o.look || 'classic', margins: { top: 2, right: 2.2, bottom: 2, left: 2.2 } }, [
    letterHead(t, o),
    o.salutation === '' ? null : p(o.salutation ?? t('Madame, Monsieur,', 'Dear Sir or Madam,'), { after: 12 }),
    o.body.map((x) => (typeof x === 'string' ? p(x, { align: 'justify', after: 10 }) : x)),
    p(o.closing ?? t("Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.", 'Yours faithfully,'), { align: 'justify', before: 6, after: 30 }),
    p(o.sign ?? t('[Prénom Nom]\n[Signature]', '[First and last name]\n[Signature]'), { indent: 9 }),
    o.ps ? [sp(), p(`${t('P.-S. :', 'P.S.')} ${o.ps}`)] : null,
    o.enclosures ? [sp(), p(`**${t('Pièces jointes :', 'Enclosures:')}** ${o.enclosures}`)] : null,
  ]);
}

/** Minutes of a meeting: header table, attendees, agenda items with decisions, actions. */
export function minutes(t, o) {
  return doc({ look: o.look || 'report', footer: { center: '{page} / {pages}' } }, [
    h1(o.title),
    fields(
      [
        [t('Date', 'Date'), t('[jj/mm/aaaa], [hh:mm] – [hh:mm]', '[dd/mm/yyyy], [hh:mm] – [hh:mm]')],
        [t('Lieu', 'Place'), t('[Salle, adresse ou lien de visioconférence]', '[Room, address or video link]')],
        [t('Animation', 'Chair'), t('[Nom]', '[Name]')],
        [t('Rédaction', 'Minutes taken by'), t('[Nom]', '[Name]')],
        ...(o.extraFields || []),
      ],
      { borders: 'horizontal' }
    ),
    h2(t('Participants', 'Attendees')),
    table(
      [
        [t('Nom', 'Name'), t('Fonction / organisme', 'Role / organisation'), t('Présence', 'Attendance')],
        ...(o.people || [
          [t('[Nom]', '[Name]'), t('[Fonction]', '[Role]'), t('Présent', 'Present')],
          [t('[Nom]', '[Name]'), t('[Fonction]', '[Role]'), t('Présent', 'Present')],
          [t('[Nom]', '[Name]'), t('[Fonction]', '[Role]'), t('Excusé', 'Apologies')],
        ]),
      ],
      { widths: [2, 3, 1.4] }
    ),
    h2(t('Ordre du jour', 'Agenda')),
    ul(o.agenda),
    o.agenda.map((item, i) => [h2(`${i + 1}. ${item}`), p(t('**Échanges :** [Résumé des points de vue et informations partagées.]', '**Discussion:** [Summary of the views and information shared.]')), p(t('**Décision :** [Ce qui a été décidé, ou « pas de décision ».]', '**Decision:** [What was decided, or “no decision”.]'))]),
    h2(t('Actions', 'Action items')),
    table(
      [
        [t('Action', 'Action'), t('Responsable', 'Owner'), t('Échéance', 'Due'), t('Statut', 'Status')],
        ...(o.actions || [1, 2, 3].map(() => [t('[Action à mener]', '[What needs to be done]'), t('[Nom]', '[Name]'), t('[Date]', '[Date]'), t('À faire', 'To do')])),
      ],
      { widths: [4, 1.6, 1.2, 1.2] }
    ),
    h2(t('Prochaine réunion', 'Next meeting')),
    p(t('[Date, heure et lieu de la prochaine réunion.]', '[Date, time and place of the next meeting.]')),
  ]);
}

/** Notice placed at the top of legal templates. */
export const legalNotice = (t) =>
  p(
    t(
      '*Modèle indicatif à adapter à votre situation. Il ne remplace pas le conseil d’un professionnel du droit ; vérifiez les règles applicables dans votre pays.*',
      '*Sample wording to adapt to your situation. It is not legal advice; check the rules that apply where you live.*'
    ),
    { size: 9, color: '#6b6b6b', after: 12 }
  );
