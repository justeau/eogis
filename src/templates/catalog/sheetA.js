/** Spreadsheet templates (1/2): budgets, sales documents, planning. */
import { def } from '../define';
import { A, RANGE, SheetBuilder, STYLE, budget, cur, day, invoiceDoc, monthlyBudget, one, tracker } from './sheetKit';

const S = (cat, id, title, desc, build) => def('sheet', cat, id, title, desc, build);

// ---- Budgets ----

const B = (id, title, desc, o) => S('budgets', id, title, desc, (t) => budget(t, o(t)));

const BUDGETS = [
  B('budget-personal', ['Budget personnel mensuel', 'Monthly personal budget'], ['Revenus, dépenses par poste, écarts et graphique.', 'Income, expenses by category, variances and chart.'], (t) => ({
    title: t('Budget personnel — [mois]', 'Personal budget — [month]'),
    income: [[t('Revenus', 'Income'), [[t('Salaire net', 'Net salary'), 2200], [t('Autres revenus', 'Other income'), 0]]]],
    expenses: [
      [t('Logement', 'Housing'), [[t('Loyer ou crédit', 'Rent or mortgage'), 750], [t('Charges', 'Utilities'), 90], [t('Énergie', 'Energy'), 70], [t('Internet et téléphone', 'Internet and phone'), 40]]],
      [t('Vie courante', 'Daily life'), [[t('Courses', 'Groceries'), 350], [t('Santé', 'Health'), 30], [t('Habillement', 'Clothing'), 50]]],
      [t('Transport', 'Transport'), [[t('Carburant ou abonnement', 'Fuel or pass'), 80], [t('Assurance auto', 'Car insurance'), 45]]],
      [t('Loisirs', 'Leisure'), [[t('Sorties', 'Going out'), 80], [t('Abonnements', 'Subscriptions'), 25], [t('Vacances (provision)', 'Holidays (saving up)'), 100]]],
      [t('Épargne', 'Savings'), [[t('Épargne de précaution', 'Emergency fund'), 150], [t('Projets', 'Projects'), 100]]],
    ],
  })),
  B('budget-family', ['Budget familial', 'Family budget'], ['Deux revenus, enfants, logement et épargne.', 'Two incomes, children, housing and savings.'], (t) => ({
    title: t('Budget de la famille — [mois]', 'Family budget — [month]'),
    income: [[t('Revenus', 'Income'), [[t('Salaire 1', 'Salary 1'), 2300], [t('Salaire 2', 'Salary 2'), 1900], [t('Allocations', 'Benefits'), 140]]]],
    expenses: [
      [t('Logement', 'Housing'), [[t('Crédit immobilier', 'Mortgage'), 1100], [t('Énergie', 'Energy'), 140], [t('Assurance habitation', 'Home insurance'), 30], [t('Impôts locaux (mensualisés)', 'Council tax'), 90]]],
      [t('Enfants', 'Children'), [[t('Garde ou cantine', 'Childcare or school meals'), 250], [t('Activités', 'Activities'), 60], [t('Fournitures et vêtements', 'Supplies and clothes'), 80]]],
      [t('Alimentation', 'Food'), [[t('Courses', 'Groceries'), 700], [t('Repas extérieurs', 'Eating out'), 80]]],
      [t('Transport', 'Transport'), [[t('Carburant', 'Fuel'), 160], [t('Crédit auto', 'Car loan'), 220], [t('Entretien', 'Maintenance'), 40]]],
      [t('Épargne et projets', 'Savings and plans'), [[t('Épargne', 'Savings'), 300], [t('Vacances', 'Holidays'), 150]]],
    ],
  })),
  B('budget-student', ['Budget étudiant', 'Student budget'], ['Bourse, job, loyer, courses et sorties.', 'Grant, job, rent, food and going out.'], (t) => ({
    title: t('Mon budget étudiant', 'My student budget'),
    income: [[t('Ressources', 'Income'), [[t('Bourse', 'Grant'), 450], [t('Aide au logement', 'Housing benefit'), 180], [t('Job étudiant', 'Part-time job'), 300], [t('Aide des parents', 'Family support'), 150]]]],
    expenses: [
      [t('Logement', 'Housing'), [[t('Loyer', 'Rent'), 480], [t('Électricité, internet', 'Power, internet'), 45]]],
      [t('Vie quotidienne', 'Daily life'), [[t('Courses', 'Groceries'), 180], [t('Restau U', 'Canteen'), 40], [t('Téléphone', 'Phone'), 10]]],
      [t('Études', 'Studies'), [[t('Livres et fournitures', 'Books and supplies'), 20], [t('Transport', 'Travel pass'), 25]]],
      [t('Loisirs', 'Fun'), [[t('Sorties', 'Going out'), 60], [t('Sport', 'Sport'), 15]]],
    ],
  })),
  B('budget-wedding', ['Budget de mariage', 'Wedding budget'], ['Lieu, traiteur, tenue, photo, musique…', 'Venue, catering, outfits, photos, music…'], (t) => ({
    title: t('Budget du mariage', 'Wedding budget'),
    sub: t('[Prénom] & [Prénom] — [date] — [nombre] invités', '[Name] & [Name] — [date] — [number] guests'),
    expenses: [
      [t('Réception', 'Reception'), [[t('Lieu', 'Venue'), 3500], [t('Traiteur', 'Catering'), 6000], [t('Boissons', 'Drinks'), 1200], [t('Gâteau', 'Cake'), 400]]],
      [t('Tenues', 'Outfits'), [[t('Robe ou costume 1', 'Outfit 1'), 1200], [t('Costume ou robe 2', 'Outfit 2'), 600], [t('Coiffure et maquillage', 'Hair and make-up'), 300], [t('Alliances', 'Rings'), 900]]],
      [t('Prestataires', 'Suppliers'), [[t('Photographe', 'Photographer'), 1800], [t('Musique / DJ', 'Music / DJ'), 900], [t('Fleurs et décoration', 'Flowers and decor'), 1000]]],
      [t('Papeterie et cadeaux', 'Stationery and gifts'), [[t('Faire-part', 'Invitations'), 250], [t('Cadeaux invités', 'Guest favours'), 300]]],
      [t('Voyage de noces', 'Honeymoon'), [[t('Transport', 'Travel'), 1200], [t('Hébergement', 'Accommodation'), 1500]]],
    ],
  })),
  B('budget-travel', ['Budget de voyage', 'Travel budget'], ['Transport, hébergement, activités et dépenses sur place.', 'Travel, lodging, activities and spending money.'], (t) => ({
    title: t('Budget voyage — [Destination]', 'Trip budget — [Destination]'),
    expenses: [
      [t('Transport', 'Getting there'), [[t('Billets', 'Tickets'), 600], [t('Transferts', 'Transfers'), 60], [t('Location de voiture', 'Car hire'), 250]]],
      [t('Hébergement', 'Accommodation'), [[t('Nuits', 'Nights'), 700]]],
      [t('Sur place', 'On the spot'), [[t('Repas', 'Meals'), 350], [t('Activités et visites', 'Activities and visits'), 200], [t('Souvenirs', 'Souvenirs'), 80]]],
      [t('Avant le départ', 'Before leaving'), [[t('Assurance voyage', 'Travel insurance'), 50], [t('Visa, vaccins', 'Visa, vaccines'), 80], [t('Équipement', 'Gear'), 70]]],
    ],
  })),
  B('budget-event', ['Budget d’événement', 'Event budget'], ['Recettes (billets, partenaires) et dépenses d’un événement.', 'An event’s income (tickets, sponsors) and costs.'], (t) => ({
    title: t('Budget — [Événement]', 'Budget — [Event]'),
    income: [[t('Recettes', 'Income'), [[t('Billetterie', 'Tickets'), 4000], [t('Partenaires', 'Sponsors'), 2500], [t('Buvette', 'Bar'), 900], [t('Subventions', 'Grants'), 1500]]]],
    expenses: [
      [t('Lieu et logistique', 'Venue and logistics'), [[t('Location de salle', 'Venue hire'), 1800], [t('Matériel son et lumière', 'Sound and lighting'), 1200], [t('Sécurité', 'Security'), 600]]],
      [t('Programme', 'Programme'), [[t('Intervenants / artistes', 'Speakers / artists'), 2500], [t('Défraiements', 'Expenses'), 400]]],
      [t('Communication', 'Publicity'), [[t('Affiches et flyers', 'Posters and flyers'), 300], [t('Publicité en ligne', 'Online ads'), 250]]],
      [t('Accueil', 'Hospitality'), [[t('Restauration', 'Catering'), 900], [t('Achats buvette', 'Bar stock'), 400]]],
    ],
  })),
  B('budget-renovation', ['Budget de travaux', 'Renovation budget'], ['Pièce par pièce : devis, réel et imprévus.', 'Room by room: quotes, actual cost and contingency.'], (t) => ({
    title: t('Budget travaux — [Adresse]', 'Renovation budget — [Address]'),
    sub: t('« Prévu » = devis retenu, « Réel » = factures payées.', '“Planned” = accepted quote, “Actual” = invoices paid.'),
    expenses: [
      [t('Cuisine', 'Kitchen'), [[t('Meubles', 'Units'), 5000], [t('Électroménager', 'Appliances'), 2200], [t('Pose', 'Fitting'), 1500]]],
      [t('Salle de bains', 'Bathroom'), [[t('Plomberie', 'Plumbing'), 2500], [t('Carrelage', 'Tiling'), 1600], [t('Sanitaires', 'Fixtures'), 1400]]],
      [t('Gros œuvre', 'Structural work'), [[t('Électricité', 'Electrics'), 3500], [t('Isolation', 'Insulation'), 4000], [t('Fenêtres', 'Windows'), 6000]]],
      [t('Finitions', 'Finishing'), [[t('Peinture', 'Painting'), 1200], [t('Sols', 'Flooring'), 2500]]],
      [t('Imprévus (10 %)', 'Contingency (10%)'), [[t('Réserve', 'Reserve'), 3000]]],
    ],
  })),
  S('budgets', 'budget-yearly', ['Budget annuel sur 12 mois', '12-month budget'], ['Revenus et dépenses mois par mois, solde cumulé.', 'Income and spending month by month, running balance.'], (t) =>
    monthlyBudget(t, {
      title: t('Budget annuel [année]', '[Year] budget'),
      income: [[t('Salaires', 'Salaries'), 3200], [t('Autres revenus', 'Other income'), 100]],
      expenses: [[t('Logement', 'Housing'), 950], [t('Alimentation', 'Food'), 500], [t('Transport', 'Transport'), 250], [t('Énergie', 'Energy'), 150], [t('Assurances', 'Insurance'), 120], [t('Loisirs', 'Leisure'), 200], [t('Épargne', 'Savings'), 400], [t('Divers', 'Other'), 150]],
    })
  ),
  S('budgets', 'budget-association', ['Budget d’association', 'Club or charity budget'], ['Cotisations, subventions, activités sur l’année.', 'Membership fees, grants and activities over the year.'], (t) =>
    monthlyBudget(t, {
      title: t('Budget de l’association [année]', '[Organisation] budget [year]'),
      accent: '#7c3aed',
      income: [[t('Cotisations', 'Membership fees'), 400], [t('Subventions', 'Grants'), 250], [t('Dons', 'Donations'), 80], [t('Manifestations', 'Events'), 150]],
      expenses: [[t('Local', 'Premises'), 300], [t('Assurance', 'Insurance'), 40], [t('Matériel', 'Equipment'), 120], [t('Activités', 'Activities'), 250], [t('Communication', 'Publicity'), 50], [t('Frais bancaires', 'Bank fees'), 10]],
    })
  ),
  B('budget-project', ['Budget de projet', 'Project budget'], ['Ressources humaines, achats, prestations et marge de risque.', 'People, purchases, contractors and risk margin.'], (t) => ({
    title: t('Budget du projet [Nom]', '[Project] budget'),
    expenses: [
      [t('Équipe interne', 'Internal team'), [[t('Chef de projet (jours × taux)', 'Project manager (days × rate)'), 12000], [t('Développement', 'Development'), 30000], [t('Tests', 'Testing'), 6000]]],
      [t('Prestataires', 'Contractors'), [[t('Conception graphique', 'Design'), 5000], [t('Conseil', 'Consulting'), 4000]]],
      [t('Achats', 'Purchases'), [[t('Licences', 'Licences'), 2000], [t('Matériel', 'Hardware'), 3500]]],
      [t('Déploiement', 'Roll-out'), [[t('Formation des utilisateurs', 'User training'), 3000], [t('Communication', 'Communications'), 1500]]],
      [t('Risques', 'Risks'), [[t('Provision (10 %)', 'Contingency (10%)'), 6700]]],
    ],
  })),
  B('budget-marketing', ['Budget marketing', 'Marketing budget'], ['Canaux, campagnes et outils.', 'Channels, campaigns and tools.'], (t) => ({
    title: t('Budget marketing [année]', '[Year] marketing budget'),
    accent: '#c2410c',
    expenses: [
      [t('Publicité en ligne', 'Online ads'), [[t('Moteurs de recherche', 'Search'), 6000], [t('Réseaux sociaux', 'Social'), 4500]]],
      [t('Contenu', 'Content'), [[t('Rédaction', 'Copywriting'), 3000], [t('Vidéo', 'Video'), 4000], [t('Photo', 'Photography'), 1500]]],
      [t('Événements', 'Events'), [[t('Salons', 'Trade shows'), 8000], [t('Webinaires', 'Webinars'), 500]]],
      [t('Outils', 'Tools'), [[t('E-mailing', 'Email platform'), 900], [t('Site web', 'Website'), 1200]]],
      [t('Relations presse', 'Press relations'), [[t('Agence', 'Agency'), 5000]]],
    ],
  })),
  B('budget-startup', ['Coûts de création d’entreprise', 'Start-up costs'], ['Investissements et frais de démarrage.', 'Investments and launch costs.'], (t) => ({
    title: t('Coûts de démarrage — [Entreprise]', 'Start-up costs — [Company]'),
    income: [[t('Financements', 'Funding'), [[t('Apport personnel', 'Own funds'), 15000], [t('Prêt bancaire', 'Bank loan'), 25000], [t('Aides et subventions', 'Grants'), 5000]]]],
    expenses: [
      [t('Frais d’établissement', 'Set-up fees'), [[t('Immatriculation, statuts', 'Registration'), 300], [t('Expert-comptable', 'Accountant'), 1200], [t('Assurances', 'Insurance'), 800]]],
      [t('Investissements', 'Investments'), [[t('Matériel', 'Equipment'), 12000], [t('Informatique', 'IT'), 3500], [t('Aménagement', 'Fit-out'), 8000]]],
      [t('Lancement', 'Launch'), [[t('Stock initial', 'Initial stock'), 7000], [t('Site et identité visuelle', 'Website and branding'), 2500], [t('Dépôt de garantie local', 'Premises deposit'), 2400]]],
      [t('Trésorerie de départ', 'Working capital'), [[t('3 mois de charges', '3 months of costs'), 6000]]],
    ],
  })),
  B('budget-moving', ['Budget de déménagement', 'Moving budget'], ['Déménageurs, cartons, frais d’agence, installation.', 'Movers, boxes, agency fees and settling in.'], (t) => ({
    title: t('Budget déménagement', 'Moving budget'),
    expenses: [
      [t('Transport', 'Moving'), [[t('Déménageurs ou location de camion', 'Movers or van hire'), 1200], [t('Cartons et emballages', 'Boxes and packing'), 120]]],
      [t('Nouveau logement', 'New home'), [[t('Dépôt de garantie', 'Deposit'), 900], [t('Frais d’agence', 'Agency fees'), 700], [t('Premier loyer', 'First rent'), 900]]],
      [t('Installation', 'Settling in'), [[t('Petits travaux', 'Small repairs'), 300], [t('Mobilier', 'Furniture'), 800], [t('Ouverture des compteurs', 'Utility connections'), 80]]],
      [t('Administratif', 'Admin'), [[t('Réexpédition du courrier', 'Mail redirection'), 50]]],
    ],
  })),
  B('budget-baby', ['Budget naissance', 'New baby budget'], ['Équipement, puériculture et premiers mois.', 'Gear, nursery and the first months.'], (t) => ({
    title: t('Budget bébé', 'Baby budget'),
    expenses: [
      [t('Équipement', 'Gear'), [[t('Poussette', 'Pushchair'), 400], [t('Siège auto', 'Car seat'), 200], [t('Lit et literie', 'Cot and bedding'), 250]]],
      [t('Chambre', 'Nursery'), [[t('Commode, rangements', 'Chest, storage'), 200], [t('Décoration', 'Decor'), 100]]],
      [t('Quotidien (par mois)', 'Day to day (per month)'), [[t('Couches', 'Nappies'), 50], [t('Lait et repas', 'Milk and food'), 60], [t('Vêtements', 'Clothes'), 40]]],
      [t('Garde (par mois)', 'Childcare (per month)'), [[t('Crèche ou assistante maternelle', 'Nursery or childminder'), 450]]],
    ],
  })),
];

// ---- Sales documents ----

const lines = (t) => [
  [t('[Prestation ou article 1]', '[Service or item 1]'), 1, 450],
  [t('[Prestation ou article 2]', '[Service or item 2]'), 3, 80],
  [t('[Prestation ou article 3]', '[Service or item 3]'), 10, 12.5],
];
const payNote = (t) => t('Paiement à 30 jours par virement : IBAN [FR76 …]. Pénalités de retard : 3 fois le taux d’intérêt légal ; indemnité forfaitaire de recouvrement : 40 €.', 'Payment within 30 days by bank transfer to [account details]. Late payments may incur interest.');

const SALES = [
  S('sales', 'invoice', ['Facture', 'Invoice'], ['Lignes, TVA par ligne, totaux HT et TTC calculés.', 'Lines, tax per line, totals calculated.'], (t) =>
    one(invoiceDoc(t, { title: t('Facture', 'Invoice'), number: 'F-2026-001', lines: lines(t), extra: [t('Échéance : [jj/mm/aaaa]', 'Due: [dd/mm/yyyy]')], notes: [payNote(t)] }))
  ),
  S('sales', 'invoice-no-vat', ['Facture sans TVA (micro-entreprise)', 'Invoice without tax'], ['Pour les entrepreneurs non assujettis à la TVA.', 'For sole traders not registered for tax.'], (t) =>
    one(invoiceDoc(t, { title: t('Facture', 'Invoice'), number: '2026-001', tax: false, lines: lines(t), notes: [t('TVA non applicable, article 293 B du CGI.', 'Not registered for VAT.'), payNote(t)] }))
  ),
  S('sales', 'quote', ['Devis', 'Quote'], ['Proposition chiffrée avec validité et bon pour accord.', 'Priced offer with validity and acceptance.'], (t) =>
    one(
      invoiceDoc(t, {
        title: t('Devis', 'Quote'),
        number: 'D-2026-001',
        accent: '#0f766e',
        lines: lines(t),
        extra: [t('Valable jusqu’au : [jj/mm/aaaa]', 'Valid until: [dd/mm/yyyy]')],
        notes: [t('Acompte de 30 % à la commande, solde à la livraison.', '30% deposit on order, balance on delivery.'), t('Bon pour accord — date et signature du client :', 'Accepted — client’s date and signature:')],
      })
    )
  ),
  S('sales', 'proforma', ['Facture pro forma', 'Pro forma invoice'], ['Document préalable à la facture définitive.', 'A preliminary invoice before the final one.'], (t) =>
    one(invoiceDoc(t, { title: t('Pro forma', 'Pro forma'), number: 'PF-2026-001', accent: '#475569', lines: lines(t), notes: [t('Document sans valeur comptable, établi avant la facture définitive.', 'Not a tax invoice; issued before the final invoice.')] }))
  ),
  S('sales', 'credit-note', ['Avoir', 'Credit note'], ['Annuler ou réduire une facture déjà émise.', 'Cancel or reduce an invoice already issued.'], (t) =>
    one(invoiceDoc(t, { title: t('Avoir', 'Credit note'), number: 'AV-2026-001', accent: '#b91c1c', lines: [[t('Remboursement : [motif]', 'Refund: [reason]'), 1, -80]], extra: [t('Sur facture : [F-2026-001]', 'Against invoice: [no.]')], notes: [t('Montant déduit de votre prochaine facture ou remboursé sous 15 jours.', 'Deducted from your next invoice or refunded within 15 days.')] }))
  ),
  S('sales', 'purchase-order', ['Bon de commande', 'Purchase order'], ['Commander auprès d’un fournisseur.', 'Ordering from a supplier.'], (t) =>
    one(invoiceDoc(t, { title: t('Bon de commande', 'Purchase order'), number: 'BC-2026-001', accent: '#1d64c8', toLabel: t('Fournisseur', 'Supplier'), lines: lines(t), extra: [t('Livraison souhaitée : [date]', 'Delivery by: [date]')], notes: [t('Adresse de livraison : [adresse]', 'Deliver to: [address]'), t('Signature et cachet :', 'Authorised signature:')] }))
  ),
  S('sales', 'delivery-note', ['Bon de livraison', 'Delivery note'], ['Articles livrés, quantités et réception.', 'Items delivered, quantities and receipt.'], (t) => {
    const s = new SheetBuilder(t('Bon de livraison', 'Delivery note'), { accent: '#334155' });
    s.widths([110, 300, 100, 100, 160]).formats([null, null, 'integer', 'integer', null]);
    s.title(t('BON DE LIVRAISON n° [BL-0001]', 'DELIVERY NOTE no. [DN-0001]'), 5, t('Date : [jj/mm/aaaa] — Commande : [n°]', 'Date: [dd/mm/yyyy] — Order: [no.]'));
    s.blank();
    s.kv(t('Livré à', 'Deliver to'), t('[Nom, adresse]', '[Name, address]'));
    s.kv(t('Transporteur', 'Carrier'), '[…]');
    s.blank();
    s.header([t('Référence', 'Ref.'), t('Désignation', 'Description'), t('Commandé', 'Ordered'), t('Livré', 'Delivered'), t('Observations', 'Notes')]);
    const { first } = s.table([['A-100', t('[Article]', '[Item]'), 10, 10, ''], ['A-200', t('[Article]', '[Item]'), 5, 4, t('1 en reliquat', '1 to follow')]]);
    const { last } = s.empty(6, 5);
    s.total(t('Total', 'Total'), [2, 3], first, last);
    s.when({ range: RANGE(3, first, 3, last), type: 'formula', a: `=AND(C${first + 1}<>"",D${first + 1}<C${first + 1})`, style: { bg: '#fef3c7' } });
    s.blank();
    s.row([t('Reçu en bon état — date, nom et signature :', 'Received in good condition — date, name and signature:')]);
    s.setPrint({ fit: 'width' });
    return one(s);
  }),
  S('sales', 'receipt', ['Reçu de paiement', 'Payment receipt'], ['Attester qu’une somme a été reçue.', 'Confirming that a payment was received.'], (t) => {
    const s = new SheetBuilder(t('Reçu', 'Receipt'), { accent: '#15803d' });
    s.widths([200, 300]).formats([null, null]);
    s.title(t('REÇU n° [0001]', 'RECEIPT no. [0001]'), 2);
    s.blank();
    s.kv(t('Date', 'Date'), day(3), { fmt: 'date-long', align: 'left' });
    s.kv(t('Reçu de', 'Received from'), t('[Nom]', '[Name]'));
    s.kv(t('Montant', 'Amount'), '250', { fmt: cur(t), bold: true, size: 14, align: 'left' });
    s.kv(t('Mode de paiement', 'Payment method'), t('[Espèces / chèque / virement]', '[Cash / cheque / transfer]'));
    s.kv(t('Pour', 'For'), t('[Objet du paiement]', '[What it is for]'));
    s.blank();
    s.kv(t('Reçu par', 'Received by'), t('[Nom, signature]', '[Name, signature]'));
    return one(s);
  }),
  S('sales', 'timesheet-invoice', ['Facture au temps passé', 'Time-based invoice'], ['Heures par date × taux horaire.', 'Hours by date × hourly rate.'], (t) =>
    one(
      invoiceDoc(t, {
        title: t('Facture', 'Invoice'),
        number: 'F-2026-014',
        priceLabel: t('Taux horaire HT', 'Hourly rate'),
        lines: [[`${t('Prestation du', 'Work on')} ${day(0)}`, 3.5, 60], [`${t('Prestation du', 'Work on')} ${day(2)}`, 6, 60], [`${t('Prestation du', 'Work on')} ${day(4)}`, 2.25, 60]],
        notes: [t('Quantités en heures.', 'Quantities are hours.'), payNote(t)],
      })
    )
  ),
  S('sales', 'sales-monthly', ['Ventes mensuelles', 'Monthly sales'], ['Ventes par mois et par produit, objectif et graphique.', 'Sales by month and product, target and chart.'], (t) => {
    const months = t('Janvier,Février,Mars,Avril,Mai,Juin,Juillet,Août,Septembre,Octobre,Novembre,Décembre', 'January,February,March,April,May,June,July,August,September,October,November,December').split(',');
    const base = [32, 28, 35, 40, 44, 47, 39, 30, 45, 50, 56, 70];
    return one(
      tracker(t, {
        sheet: t('Ventes', 'Sales'),
        title: t('Ventes [année]', '[Year] sales'),
        cols: [[t('Mois', 'Month'), 110], [t('Produit A', 'Product A'), 100, cur(t)], [t('Produit B', 'Product B'), 100, cur(t)], [t('Produit C', 'Product C'), 100, cur(t)], [t('Total', 'Total'), 110, cur(t)], [t('Objectif', 'Target'), 100, cur(t)], [t('Atteint', 'Achieved'), 90, 'percent']],
        rows: months.map((m, i) => [m, base[i] * 100, base[i] * 60, base[i] * 25, '', 12000, '']),
        formulas: { 4: (r) => `=SUM(B${r + 1}:D${r + 1})`, 6: (r) => `=IF(F${r + 1}=0,"",E${r + 1}/F${r + 1})` },
        totals: [1, 2, 3, 4, 5],
        zebra: false,
        when: (f, l) => [
          { range: RANGE(6, f, 6, l), type: 'ge', a: '1', style: { bg: '#dcfce7', color: '#166534' } },
          { range: RANGE(6, f, 6, l), type: 'lt', a: '0.9', style: { bg: '#fee2e2', color: '#991b1b' } },
        ],
        chart: { type: 'bar', title: t('Ventes par mois', 'Sales by month'), range: (f, l, h) => RANGE(0, h, 3, l), at: (f, l) => [l + 3, 0], w: 640, h: 300 },
      })
    );
  }),
  S('sales', 'sales-pipeline', ['Suivi des opportunités', 'Sales pipeline'], ['Prospects, étape, montant, probabilité et prévision pondérée.', 'Leads, stage, value, probability and weighted forecast.'], (t) => {
    const st = [t('Prospect', 'Lead'), t('Qualifié', 'Qualified'), t('Proposition', 'Proposal'), t('Négociation', 'Negotiation'), t('Gagné', 'Won'), t('Perdu', 'Lost')];
    return one(
      tracker(t, {
        sheet: t('Opportunités', 'Pipeline'),
        title: t('Pipeline commercial', 'Sales pipeline'),
        cols: [[t('Client', 'Client'), 170], [t('Opportunité', 'Opportunity'), 200], [t('Étape', 'Stage'), 110], [t('Montant', 'Value'), 100, cur(t)], [t('Probabilité', 'Probability'), 90, 'percent'], [t('Pondéré', 'Weighted'), 100, cur(t)], [t('Clôture prévue', 'Expected close'), 110, 'date'], [t('Responsable', 'Owner'), 110]],
        rows: [
          [t('[Client A]', '[Client A]'), t('[Projet]', '[Project]'), st[2], 12000, 0.5, '', day(30), '[…]'],
          [t('[Client B]', '[Client B]'), t('[Projet]', '[Project]'), st[3], 8000, 0.75, '', day(14), '[…]'],
          [t('[Client C]', '[Client C]'), t('[Projet]', '[Project]'), st[0], 20000, 0.1, '', day(75), '[…]'],
          [t('[Client D]', '[Client D]'), t('[Projet]', '[Project]'), st[4], 5000, 1, '', day(-5), '[…]'],
          [t('[Client E]', '[Client E]'), t('[Projet]', '[Project]'), st[1], 15000, 0.25, '', day(60), '[…]'],
        ],
        empty: 10,
        formulas: { 5: (r) => `=IF(D${r + 1}="","",D${r + 1}*E${r + 1})` },
        totals: [3, 5],
        when: (f, l) => [
          { range: RANGE(2, f, 2, l), type: 'eq', a: st[4], style: { bg: '#dcfce7', color: '#166534' } },
          { range: RANGE(2, f, 2, l), type: 'eq', a: st[5], style: { color: '#9ca3af' } },
        ],
        after: [
          (s, f, l) => {
            s.blank();
            s.header([t('Étape', 'Stage'), t('Montant', 'Value'), t('Nombre', 'Count')]);
            const { first, last } = s.table(st.map((x) => [x, '', '']));
            for (let r = first; r <= last; r += 1) {
              s.rows[r][2] = `=COUNTIF($C$${f + 1}:$C$${l + 1},A${r + 1})`;
              s.rows[r][1] = `=SUMIF($C$${f + 1}:$C$${l + 1},A${r + 1},$D$${f + 1}:$D$${l + 1})`;
              s.style(r, 1, { fmt: cur(t) });
            }
            s.chart('barh', RANGE(0, first - 1, 1, last), first - 1, 4, { title: t('Montant par étape', 'Value by stage'), w: 420, h: 260 });
          },
        ],
      })
    );
  }),
  S('sales', 'price-list', ['Grille tarifaire', 'Price list'], ['Prix HT, TVA et TTC calculés, remises par quantité.', 'Prices before and after tax, volume discounts.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Tarifs', 'Prices'),
        title: t('Tarifs [année]', '[Year] price list'),
        before: [(s) => {
          s.rows[1] = [t('Taux de TVA', 'Tax rate'), '', '0.2'];
          s.style(1, 2, { fmt: 'percent', bold: true, bg: '#fff7d6' });
        }],
        cols: [[t('Référence', 'Ref.'), 90], [t('Article', 'Item'), 240], [t('Prix HT', 'Price'), 100, cur(t)], [t('Prix TTC', 'Price incl. tax'), 110, cur(t)], [t('Dès 10 (−5 %)', '10+ (−5%)'), 110, cur(t)], [t('Dès 50 (−10 %)', '50+ (−10%)'), 110, cur(t)]],
        rows: [['P-001', t('[Article]', '[Item]'), 19.9], ['P-002', t('[Article]', '[Item]'), 49], ['P-003', t('[Article]', '[Item]'), 120], ['S-001', t('[Service]', '[Service]'), 75]].map((x) => [...x, '', '', '']),
        empty: 8,
        formulas: { 3: (r) => `=IF(C${r + 1}="","",C${r + 1}*(1+$C$2))`, 4: (r) => `=IF(C${r + 1}="","",D${r + 1}*0.95)`, 5: (r) => `=IF(C${r + 1}="","",D${r + 1}*0.9)` },
      })
    )
  ),
];

// ---- Planning ----

const MONTHS = (t) => t('janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre', 'January,February,March,April,May,June,July,August,September,October,November,December').split(',');
const DAYS = (t) => t('Lundi,Mardi,Mercredi,Jeudi,Vendredi,Samedi,Dimanche', 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday').split(',');
const DAYS_SHORT = (t) => t('L,M,M,J,V,S,D', 'M,T,W,T,F,S,S').split(',');

/** Gantt chart: tasks with start and end dates; one column per week coloured by formula. */
function gantt(t, o) {
  const weeks = o.weeks || 16;
  const s = new SheetBuilder(t('Planning', 'Schedule'), { accent: o.accent || '#1d64c8' });
  s.widths([230, 110, 95, 95, 60, 90, ...Array.from({ length: weeks }, () => 34)]).formats([null, null, 'date', 'date', 'integer', 'percent']);
  s.title(o.title, 6, t('Modifiez la date de début du planning en C3 et les dates des tâches : les barres se mettent à jour.', 'Change the schedule start in C3 and the task dates: the bars update.'));
  s.row([t('Début du planning', 'Schedule start'), '', day(0)]);
  s.style(2, 2, { fmt: 'date', bold: true, bg: '#fff7d6' });
  s.blank();
  const h = s.header([t('Tâche', 'Task'), t('Responsable', 'Owner'), t('Début', 'Start'), t('Fin', 'End'), t('Jours', 'Days'), t('Avancement', 'Progress'), ...Array.from({ length: weeks }, (_, i) => `=TEXT($C$3+${7 * i},"dd/mm")`)]);
  for (let i = 0; i < weeks; i += 1) s.style(h, 6 + i, { size: 7, align: 'center' });
  const rows = [];
  for (const [name, start, len, prog, phase] of o.tasks) {
    rows.push([phase ? { v: name, s: { bold: true } } : { v: name, s: { indent: 1 } }, phase ? '' : '[…]', day(start), day(start + len - 1), '', prog ?? 0, ...Array.from({ length: weeks }, () => '')]);
  }
  const { first, last } = s.table(rows);
  for (let r = first; r <= last; r += 1) s.rows[r][4] = `=NETWORKDAYS(C${r + 1},D${r + 1})`;
  const grid = RANGE(6, first, 5 + weeks, last);
  const wk = `($C$3+7*(COLUMN(G$${h + 1})-7))`; // first day of the cell's week
  s.when({ range: grid, type: 'formula', a: `=AND(${wk}+6>=$C${first + 1},${wk}<=$D${first + 1},${wk}<$C${first + 1}+($D${first + 1}-$C${first + 1}+1)*$F${first + 1})`, style: { bg: o.done || '#15803d' } });
  s.when({ range: grid, type: 'formula', a: `=AND(${wk}+6>=$C${first + 1},${wk}<=$D${first + 1})`, style: { bg: o.bar || '#93c5fd' } });
  s.when({ range: RANGE(5, first, 5, last), type: 'ge', a: '1', style: { color: '#15803d', bold: true } });
  s.freezeAt(h + 1, 1);
  s.setPrint({ orientation: 'landscape', fit: 'page' });
  return one(s);
}

/** A month calendar computed from a year and month typed at the top. */
function monthCalendar(t, o = {}) {
  const s = new SheetBuilder(t('Calendrier', 'Calendar'), { accent: o.accent || '#0f766e' });
  s.widths(Array.from({ length: 7 }, () => 130));
  s.row([{ v: '=UPPER(TEXT(DATE(B2,D2,1),"mmmm yyyy"))', s: { bold: true, size: 20, color: s.accent } }], null, 40);
  s.merge(0, 0, 0, 6);
  s.row([t('Année', 'Year'), '2026', t('Mois', 'Month'), '1']);
  s.style(1, 1, { bg: '#fff7d6', bold: true, align: 'left' }).style(1, 3, { bg: '#fff7d6', bold: true, align: 'left' });
  s.header(DAYS(t));
  const top = s.r;
  for (let w = 0; w < 6; w += 1) {
    s.row(
      Array.from({ length: 7 }, (_, d) => ({
        v: `=DATE($B$2,$D$2,1)-WEEKDAY(DATE($B$2,$D$2,1),2)+${w * 7 + d + 1}`,
        s: { fmt: o.fmt || 'date', valign: 'top', align: 'left', bt: STYLE.LINE, bl: STYLE.LINE, br: STYLE.LINE, bb: STYLE.LINE, color: '#1f2328', bold: true },
      })),
      null,
      o.height || 80
    );
  }
  const rg = RANGE(0, top, 6, top + 5);
  s.when({ range: rg, type: 'formula', a: `=MONTH(A${top + 1})<>$D$2`, style: { color: '#c0c6cf', bold: false } });
  s.when({ range: rg, type: 'formula', a: `=A${top + 1}=TODAY()`, style: { bg: '#fef3c7' } });
  for (let r = top; r < top + 6; r += 1) s.style(r, 5, { bg: '#f1f5f9' }).style(r, 6, { bg: '#f1f5f9' });
  s.setPrint({ orientation: 'landscape', fit: 'page' });
  return s;
}

/** A weekly grid: hours down, days across. */
function weekGrid(t, o) {
  const s = new SheetBuilder(o.sheet || t('Semaine', 'Week'), { accent: o.accent || '#1d64c8' });
  const days = (o.days || DAYS(t)).slice(0, o.nDays || 7);
  s.widths([70, ...days.map(() => o.w || 130)]).formats(['time']);
  s.title(o.title, days.length + 1, o.sub);
  s.blank();
  s.header(['', ...days]);
  const first = s.r;
  const [h0, h1, step] = o.hours || [8, 20, 1];
  for (let h = h0; h < h1; h += step) {
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    s.table([[`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, ...days.map((_, d) => o.fill?.(h, d) ?? '')]]);
  }
  for (let r = first; r < s.r; r += 1) s.style(r, 0, { bold: true, color: '#5b6470', bg: '#f8fafc', fmt: 'time' });
  for (const [txt, bg] of o.colors || []) s.when({ range: RANGE(1, first, days.length, s.r - 1), type: 'contains', a: txt, style: { bg } });
  s.freezeAt(first, 1);
  s.setPrint({ orientation: 'landscape', fit: 'page' });
  return s;
}

const PLANNING = [
  S('planning', 'gantt', ['Diagramme de Gantt', 'Gantt chart'], ['Tâches, dates, avancement et barres par semaine.', 'Tasks, dates, progress and weekly bars.'], (t) =>
    gantt(t, {
      title: t('Planning du projet [Nom]', '[Project] schedule'),
      tasks: [
        [t('Cadrage', 'Initiation'), 0, 10, 1, true],
        [t('Recueil des besoins', 'Gather requirements'), 0, 5, 1],
        [t('Validation du périmètre', 'Sign off scope'), 7, 3, 1],
        [t('Réalisation', 'Delivery'), 14, 45, 0.4, true],
        [t('Conception', 'Design'), 14, 12, 1],
        [t('Développement', 'Build'), 28, 25, 0.3],
        [t('Tests', 'Testing'), 49, 10, 0],
        [t('Mise en service', 'Launch'), 63, 21, 0, true],
        [t('Formation', 'Training'), 63, 7, 0],
        [t('Déploiement', 'Roll-out'), 70, 10, 0],
        [t('Bilan', 'Review'), 84, 3, 0],
      ],
    })
  ),
  S('planning', 'month-calendar', ['Calendrier mensuel', 'Monthly calendar'], ['Choisissez l’année et le mois : le calendrier se recalcule.', 'Pick the year and month: the calendar recalculates.'], (t) => one(monthCalendar(t))),
  S('planning', 'year-calendar', ['Calendrier annuel', 'Yearly calendar'], ['Les 12 mois sur une page, semaines numérotées.', 'All 12 months on one page, with week numbers.'], (t) => {
    const s = new SheetBuilder(t('Année', 'Year'), { accent: '#1d4e89' });
    s.widths(Array.from({ length: 4 * 9 }, (_, i) => (i % 9 === 8 ? 14 : i % 9 === 0 ? 26 : 24)));
    s.row([{ v: '=D2', s: { bold: true, size: 22, color: s.accent, align: 'left' } }], null, 40);
    s.merge(0, 0, 0, 7);
    s.row([t('Année :', 'Year:'), '', '', '2026']);
    s.merge(1, 0, 1, 2).merge(1, 3, 1, 5);
    s.style(1, 3, { bg: '#fff7d6', bold: true, align: 'left' });
    s.blank();
    const months = MONTHS(t);
    const blocks = [];
    for (let m = 0; m < 12; m += 1) {
      const br = 3 + Math.floor(m / 4) * 9;
      const bc = (m % 4) * 9;
      blocks.push([m, br, bc]);
    }
    const put = (r, c, v, st) => {
      while (s.rows.length <= r) s.row([]);
      s.rows[r][c] = v;
      if (st) s.style(r, c, st);
    };
    for (const [m, br, bc] of blocks) {
      put(br, bc, months[m].toUpperCase(), { bold: true, color: '#ffffff', bg: s.accent });
      s.merge(br, bc, br, bc + 7);
      put(br + 1, bc, t('Sem', 'Wk'), { size: 7, color: '#5b6470', align: 'center' });
      DAYS_SHORT(t).forEach((d, i) => put(br + 1, bc + 1 + i, d, { bold: true, size: 8, align: 'center', color: i >= 5 ? '#b91c1c' : '#1f2328' }));
      for (let w = 0; w < 6; w += 1) {
        const r = br + 2 + w;
        const first = `DATE($D$2,${m + 1},1)-WEEKDAY(DATE($D$2,${m + 1},1),2)+${w * 7 + 1}`;
        put(r, bc, `=ISOWEEKNUM(${first})`, { size: 7, color: '#9ca3af', align: 'center', fmt: 'integer' });
        for (let d = 0; d < 7; d += 1) {
          const dd = `DATE($D$2,${m + 1},1)-WEEKDAY(DATE($D$2,${m + 1},1),2)+${w * 7 + d + 1}`;
          put(r, bc + 1 + d, `=IF(MONTH(${dd})=${m + 1},DAY(${dd}),"")`, { size: 9, align: 'center', fmt: 'integer', ...(d >= 5 ? { color: '#b91c1c' } : {}) });
        }
      }
    }
    s.setPrint({ orientation: 'landscape', fit: 'page' });
    return one(s);
  }),
  S('planning', 'weekly-schedule', ['Emploi du temps hebdomadaire', 'Weekly schedule'], ['Créneaux d’une heure du lundi au dimanche.', 'One-hour slots from Monday to Sunday.'], (t) =>
    one(weekGrid(t, { title: t('Ma semaine', 'My week'), sub: t('Semaine du [date]', 'Week of [date]'), hours: [7, 22, 1], colors: [[t('Sport', 'Sport'), '#dcfce7'], [t('Réunion', 'Meeting'), '#dbeafe'], [t('Rendez-vous', 'Appointment'), '#fef3c7']], fill: (h, d) => (h === 9 && d < 5 ? t('Réunion', 'Meeting') : h === 18 && (d === 1 || d === 3) ? t('Sport', 'Sport') : '') }))
  ),
  S('planning', 'school-timetable', ['Emploi du temps scolaire', 'School timetable'], ['Matières du lundi au vendredi, couleurs par matière.', 'Subjects Monday to Friday, coloured by subject.'], (t) => {
    const subj = [t('Français', 'English'), t('Maths', 'Maths'), t('Histoire-géo', 'History'), t('Anglais', 'Languages'), t('Sciences', 'Science'), t('Sport', 'PE'), t('Arts', 'Art')];
    return one(
      weekGrid(t, {
        title: t('Emploi du temps — [classe]', 'Timetable — [class]'),
        nDays: 5,
        hours: [8, 17, 1],
        w: 140,
        fill: (h, d) => (h === 12 ? t('Pause déjeuner', 'Lunch') : subj[(Math.floor(h) * 3 + d * 2) % subj.length]),
        colors: subj.map((x, i) => [x, ['#dbeafe', '#fee2e2', '#fef3c7', '#dcfce7', '#ede9fe', '#ffedd5', '#fce7f3'][i]]),
      })
    );
  }),
  S('planning', 'meal-planner', ['Menus de la semaine', 'Weekly meal planner'], ['Petit-déjeuner, déjeuner, dîner et liste de courses.', 'Breakfast, lunch, dinner and a shopping list.'], (t) => {
    const s = new SheetBuilder(t('Menus', 'Meals'), { accent: '#15803d' });
    s.widths([120, ...DAYS(t).map(() => 130)]);
    s.title(t('Menus de la semaine du [date]', 'Meals for the week of [date]'), 8);
    s.blank();
    s.header(['', ...DAYS(t)]);
    for (const m of [t('Petit-déjeuner', 'Breakfast'), t('Déjeuner', 'Lunch'), t('Goûter', 'Snack'), t('Dîner', 'Dinner')]) {
      const r = s.r;
      s.table([[m, ...DAYS(t).map(() => '')]]);
      s.style(r, 0, { bold: true, bg: s.soft });
      s.rowHeights[r] = 60;
      for (let c = 1; c <= 7; c += 1) s.style(r, c, { wrap: true, valign: 'top' });
    }
    s.blank();
    s.header([t('Liste de courses', 'Shopping list'), t('Rayon', 'Aisle'), t('Acheté', 'Bought')]);
    s.table([[t('[Article]', '[Item]'), t('Frais', 'Fresh'), ''], [t('[Article]', '[Item]'), t('Épicerie', 'Pantry'), '']]);
    const f = s.r - 2;
    s.empty(12, 3);
    s.when({ range: RANGE(0, f, 2, s.r - 1), type: 'formula', a: `=$C${f + 1}<>""`, style: { color: '#9ca3af', strike: true } });
    s.setPrint({ orientation: 'landscape', fit: 'page' });
    return one(s);
  }),
  S('planning', 'shift-rota', ['Planning des équipes', 'Shift rota'], ['Qui travaille quand : matin, après-midi, nuit, repos.', 'Who works when: early, late, night, off.'], (t) => {
    const codes = [t('M', 'E'), t('AM', 'L'), t('N', 'N'), t('R', 'O')];
    const s = new SheetBuilder(t('Planning', 'Rota'), { accent: '#7c3aed' });
    s.widths([160, ...Array.from({ length: 14 }, () => 46), 70, 70]).formats([]);
    s.title(t('Planning des équipes — [service]', 'Shift rota — [team]'), 17, t('M = matin, AM = après-midi, N = nuit, R = repos', 'E = early, L = late, N = night, O = off'));
    s.blank();
    s.rows[2] = [t('Début :', 'Start:'), day(0)];
    s.styles[2] = [{ bold: true }, { fmt: 'date', bg: '#fff7d6', bold: true }];
    s.merge(2, 1, 2, 3);
    const h = s.header([t('Agent', 'Staff'), ...Array.from({ length: 14 }, (_, i) => `=TEXT($B$3+${i},"ddd d")`), t('Postes', 'Shifts'), t('Nuits', 'Nights')]);
    const people = ['[Agent 1]', '[Agent 2]', '[Agent 3]', '[Agent 4]', '[Agent 5]', '[Agent 6]'];
    const { first, last } = s.table(people.map((p, k) => [t(p, p.replace('Agent', 'Name')), ...Array.from({ length: 14 }, (_, d) => codes[(d + k) % 4]), '', '']));
    for (let r = first; r <= last; r += 1) {
      s.rows[r][15] = `=14-COUNTIF(B${r + 1}:O${r + 1},"${codes[3]}")`;
      s.rows[r][16] = `=COUNTIF(B${r + 1}:O${r + 1},"${codes[2]}")`;
    }
    const grid = RANGE(1, first, 14, last);
    [['#fef3c7'], ['#dbeafe'], ['#ede9fe'], ['#f1f5f9']].forEach(([bg], i) => s.when({ range: grid, type: 'eq', a: codes[i], style: { bg } }));
    s.row([t('Effectif', 'On duty'), ...Array.from({ length: 14 }, (_, d) => `=COUNTA(${RANGE(1 + d, first, 1 + d, last)})-COUNTIF(${RANGE(1 + d, first, 1 + d, last)},"${codes[3]}")`)].map((v) => ({ v, s: { bold: true, bg: s.soft, align: 'center' } })));
    for (let r = first; r <= last; r += 1) for (let c = 1; c <= 14; c += 1) s.style(r, c, { align: 'center' });
    s.freezeAt(h + 1, 1);
    s.setPrint({ orientation: 'landscape', fit: 'page' });
    return one(s);
  }),
  S('planning', 'team-leave', ['Planning des congés', 'Team leave planner'], ['Congés de l’équipe par jour, sur un mois.', 'Team holidays day by day over a month.'], (t) => {
    const s = new SheetBuilder(t('Congés', 'Leave'), { accent: '#0f766e' });
    s.widths([150, ...Array.from({ length: 31 }, () => 26), 60]);
    s.title(t('Congés de l’équipe', 'Team leave'), 20, t('Tapez C (congé), F (formation) ou T (télétravail) dans les cases.', 'Type H (holiday), T (training) or R (remote) in the cells.'));
    s.row([t('Mois :', 'Month:'), day(-4)]);
    s.style(2, 1, { fmt: 'date', bg: '#fff7d6', bold: true });
    s.merge(2, 1, 2, 4);
    const h = s.header([t('Nom', 'Name'), ...Array.from({ length: 31 }, (_, i) => `=IF(MONTH($B$3+${i})=MONTH($B$3),DAY($B$3+${i}),"")`), t('Jours', 'Days')], { height: 24 });
    const { first, last } = s.table(['[…]', '[…]', '[…]', '[…]', '[…]', '[…]'].map((n, k) => [n, ...Array.from({ length: 31 }, (_, d) => (k === 1 && d > 9 && d < 15 ? t('C', 'H') : k === 3 && d === 20 ? t('F', 'T') : '')), '']));
    for (let r = first; r <= last; r += 1) s.rows[r][32] = `=COUNTIF(B${r + 1}:AF${r + 1},"${t('C', 'H')}")`;
    const grid = RANGE(1, first, 31, last);
    s.when({ range: grid, type: 'eq', a: t('C', 'H'), style: { bg: '#fecaca' } });
    s.when({ range: grid, type: 'eq', a: t('F', 'T'), style: { bg: '#ddd6fe' } });
    s.when({ range: grid, type: 'eq', a: t('T', 'R'), style: { bg: '#bfdbfe' } });
    s.when({ range: RANGE(1, first, 31, last), type: 'formula', a: `=WEEKDAY($B$3+COLUMN(B${first + 1})-2,2)>5`, style: { bg: '#e5e7eb' } });
    s.freezeAt(h + 1, 1);
    s.setPrint({ orientation: 'landscape', fit: 'page' });
    return one(s);
  }),
  S('planning', 'retroplanning', ['Rétroplanning', 'Backward schedule'], ['Partir de la date cible et remonter les échéances.', 'Start from the deadline and work backwards.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Rétroplanning', 'Schedule'),
        title: t('Rétroplanning — [Événement]', 'Backward schedule — [Event]'),
        before: [(s) => {
          s.rows[1] = [t('Date de l’événement', 'Event date'), '', day(90)];
          s.styles[1] = [{ bold: true }, {}, { fmt: 'date-long', bg: '#fff7d6', bold: true }];
        }],
        cols: [[t('Étape', 'Step'), 280], [t('Jours avant', 'Days before'), 90, 'integer'], [t('Échéance', 'Deadline'), 130, 'date'], [t('Responsable', 'Owner'), 120], [t('Statut', 'Status'), 110], [t('Jours restants', 'Days left'), 100, 'integer']],
        rows: [
          [t('Choisir le lieu', 'Book the venue'), 90, '', '[…]', t('Terminé', 'Done')],
          [t('Envoyer les invitations', 'Send invitations'), 60, '', '[…]', t('En cours', 'In progress')],
          [t('Confirmer les intervenants', 'Confirm speakers'), 45, '', '[…]', t('À faire', 'To do')],
          [t('Commander le traiteur', 'Order catering'), 30, '', '[…]', t('À faire', 'To do')],
          [t('Relancer les invités', 'Remind guests'), 14, '', '[…]', t('À faire', 'To do')],
          [t('Imprimer les badges', 'Print badges'), 3, '', '[…]', t('À faire', 'To do')],
          [t('Jour J', 'Event day'), 0, '', '[…]', t('À faire', 'To do')],
        ].map((x) => [...x, '']),
        empty: 5,
        formulas: { 2: (r) => `=IF(B${r + 1}="","",$C$2-B${r + 1})`, 5: (r) => `=IF(C${r + 1}="","",C${r + 1}-TODAY())` },
        status: 4,
        when: (f, l) => [{ range: RANGE(5, f, 5, l), type: 'formula', a: `=AND(F${f + 1}<>"",F${f + 1}<7,E${f + 1}<>"${t('Terminé', 'Done')}")`, style: { bg: '#fee2e2', bold: true } }],
      })
    )
  ),
  S('planning', 'editorial-calendar', ['Calendrier éditorial', 'Content calendar'], ['Publications par date, canal, format et statut.', 'Posts by date, channel, format and status.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Calendrier', 'Calendar'),
        title: t('Calendrier éditorial [mois]', 'Content calendar [month]'),
        cols: [[t('Date', 'Date'), 100, 'date'], [t('Canal', 'Channel'), 110], [t('Format', 'Format'), 100], [t('Sujet', 'Topic'), 260], [t('Auteur', 'Author'), 110], [t('Statut', 'Status'), 110], [t('Lien', 'Link'), 180]],
        rows: [
          [day(0), t('Blog', 'Blog'), t('Article', 'Article'), X(t), '[…]', t('Terminé', 'Done'), ''],
          [day(2), t('LinkedIn', 'LinkedIn'), t('Post', 'Post'), X(t), '[…]', t('En cours', 'In progress'), ''],
          [day(4), t('Newsletter', 'Newsletter'), t('E-mail', 'Email'), X(t), '[…]', t('À faire', 'To do'), ''],
          [day(7), t('Vidéo', 'Video'), t('Tutoriel', 'Tutorial'), X(t), '[…]', t('À faire', 'To do'), ''],
        ],
        empty: 16,
        status: 5,
        when: (f, l) => [{ range: RANGE(1, f, 1, l), type: 'contains', a: 'LinkedIn', style: { color: '#1d4e89', bold: true } }],
      })
    )
  ),
  S('planning', 'daily-planner', ['Planning de la journée', 'Daily planner'], ['Heure par heure, priorités et notes.', 'Hour by hour, priorities and notes.'], (t) => {
    const s = weekGrid(t, { sheet: t('Journée', 'Day'), title: t('Ma journée — [date]', 'My day — [date]'), days: [t('Programme', 'Plan'), t('Notes', 'Notes')], nDays: 2, w: 280, hours: [7, 21, 0.5] });
    s.blank();
    s.header(['', t('Trois priorités', 'Top three'), t('Fait', 'Done')]);
    s.table([['1', '', ''], ['2', '', ''], ['3', '', '']]);
    return one(s);
  }),
  S('planning', 'milestones', ['Jalons de projet', 'Project milestones'], ['Dates clés, prévu / réel et retard calculé.', 'Key dates, planned vs actual and slippage.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Jalons', 'Milestones'),
        title: t('Jalons du projet [Nom]', '[Project] milestones'),
        cols: [[t('Jalon', 'Milestone'), 260], [t('Date prévue', 'Planned'), 110, 'date'], [t('Date réelle', 'Actual'), 110, 'date'], [t('Écart (jours)', 'Slip (days)'), 100, 'integer'], [t('Statut', 'Status'), 110], [t('Commentaire', 'Comment'), 220]],
        rows: [
          [t('Lancement', 'Kick-off'), day(0), day(0), '', t('Terminé', 'Done'), ''],
          [t('Spécifications validées', 'Specs signed off'), day(21), day(25), '', t('Terminé', 'Done'), ''],
          [t('Prototype', 'Prototype'), day(56), '', '', t('En cours', 'In progress'), ''],
          [t('Recette', 'Acceptance'), day(84), '', '', t('À faire', 'To do'), ''],
          [t('Mise en production', 'Go-live'), day(98), '', '', t('À faire', 'To do'), ''],
        ],
        empty: 5,
        formulas: { 3: (r) => `=IF(OR(B${r + 1}="",C${r + 1}=""),"",C${r + 1}-B${r + 1})` },
        status: 4,
        when: (f, l) => [
          { range: RANGE(3, f, 3, l), type: 'gt', a: '0', style: { color: '#b91c1c', bold: true } },
          { range: RANGE(1, f, 1, l), type: 'formula', a: `=AND(B${f + 1}<TODAY(),C${f + 1}="")`, style: { bg: '#fee2e2' } },
        ],
      })
    )
  ),
  S('planning', 'study-plan', ['Planning de révisions', 'Revision timetable'], ['Matières, chapitres, dates et heures prévues.', 'Subjects, chapters, dates and hours planned.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Révisions', 'Revision'),
        title: t('Planning de révisions — [examen]', 'Revision plan — [exam]'),
        cols: [[t('Date', 'Date'), 100, 'date'], [t('Matière', 'Subject'), 130], [t('Chapitre', 'Topic'), 240], [t('Heures prévues', 'Hours planned'), 100, 'number'], [t('Heures faites', 'Hours done'), 100, 'number'], [t('Maîtrise (1–5)', 'Confidence (1–5)'), 110, 'integer']],
        rows: [[day(0), t('Maths', 'Maths'), t('[Chapitre]', '[Topic]'), 2, 2, 4], [day(1), t('Histoire', 'History'), t('[Chapitre]', '[Topic]'), 1.5, 1, 2], [day(2), t('Physique', 'Physics'), t('[Chapitre]', '[Topic]'), 2, '', '']],
        empty: 18,
        totals: [3, 4],
        when: (f, l) => [
          { range: RANGE(5, f, 5, l), type: 'le', a: '2', style: { bg: '#fee2e2' } },
          { range: RANGE(5, f, 5, l), type: 'ge', a: '4', style: { bg: '#dcfce7' } },
        ],
      })
    )
  ),
  S('planning', 'wedding-timeline', ['Préparatifs de mariage', 'Wedding planning checklist'], ['Tâches de J−12 mois au jour J.', 'Tasks from 12 months out to the big day.'], (t) =>
    one(
      tracker(t, {
        sheet: t('Préparatifs', 'Checklist'),
        title: t('Préparatifs du mariage', 'Wedding checklist'),
        cols: [[t('Quand', 'When'), 120], [t('Tâche', 'Task'), 300], [t('Qui', 'Who'), 110], [t('Statut', 'Status'), 110], [t('Notes', 'Notes'), 220]],
        rows: [
          [t('J−12 mois', '12 months'), t('Fixer la date et le budget', 'Set date and budget'), '', t('Terminé', 'Done'), ''],
          [t('J−12 mois', '12 months'), t('Réserver le lieu', 'Book the venue'), '', t('En cours', 'In progress'), ''],
          [t('J−9 mois', '9 months'), t('Choisir le traiteur et le photographe', 'Choose caterer and photographer'), '', t('À faire', 'To do'), ''],
          [t('J−6 mois', '6 months'), t('Envoyer les faire-part', 'Send invitations'), '', t('À faire', 'To do'), ''],
          [t('J−3 mois', '3 months'), t('Essayages, alliances', 'Fittings, rings'), '', t('À faire', 'To do'), ''],
          [t('J−1 mois', '1 month'), t('Plan de table', 'Seating plan'), '', t('À faire', 'To do'), ''],
          [t('J−1 semaine', '1 week'), t('Confirmer les prestataires', 'Confirm suppliers'), '', t('À faire', 'To do'), ''],
        ],
        empty: 10,
        status: 3,
      })
    )
  ),
];

function X(t) {
  return t('[Sujet]', '[Topic]');
}

export default [...BUDGETS, ...SALES, ...PLANNING];
