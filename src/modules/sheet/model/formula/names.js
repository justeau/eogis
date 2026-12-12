/**
 * Function names. Formulas are stored in the canonical (English, Excel-compatible) form;
 * they are shown and typed in the UI language. Names in French are those of Excel and
 * LibreOffice in French.
 */
export const FR_NAMES = {
  SUM: 'SOMME',
  AVERAGE: 'MOYENNE',
  MIN: 'MIN',
  MAX: 'MAX',
  PRODUCT: 'PRODUIT',
  MEDIAN: 'MEDIANE',
  STDEV: 'ECARTYPE',
  'STDEV.S': 'ECARTYPE.STANDARD',
  'STDEV.P': 'ECARTYPE.PEARSON',
  VAR: 'VAR',
  'VAR.S': 'VAR.S',
  'VAR.P': 'VAR.P.N',
  COUNT: 'NB',
  COUNTA: 'NBVAL',
  COUNTBLANK: 'NB.VIDE',
  LARGE: 'GRANDE.VALEUR',
  SMALL: 'PETITE.VALEUR',
  RANK: 'RANG',
  'RANK.EQ': 'EQUATION.RANG',
  SUMPRODUCT: 'SOMMEPROD',
  COUNTIF: 'NB.SI',
  COUNTIFS: 'NB.SI.ENS',
  SUMIF: 'SOMME.SI',
  SUMIFS: 'SOMME.SI.ENS',
  AVERAGEIF: 'MOYENNE.SI',
  AVERAGEIFS: 'MOYENNE.SI.ENS',
  MAXIFS: 'MAX.SI.ENS',
  MINIFS: 'MIN.SI.ENS',
  IF: 'SI',
  IFS: 'SI.CONDITIONS',
  SWITCH: 'SI.MULTIPLE',
  IFERROR: 'SIERREUR',
  IFNA: 'SI.NON.DISP',
  AND: 'ET',
  OR: 'OU',
  XOR: 'OUX',
  NOT: 'NON',
  TRUE: 'VRAI',
  FALSE: 'FAUX',
  CHOOSE: 'CHOISIR',
  ISBLANK: 'ESTVIDE',
  ISNUMBER: 'ESTNUM',
  ISTEXT: 'ESTTEXTE',
  ISLOGICAL: 'ESTLOGIQUE',
  ISERROR: 'ESTERREUR',
  ISERR: 'ESTERR',
  ISNA: 'ESTNA',
  ISEVEN: 'EST.PAIR',
  ISODD: 'EST.IMPAIR',
  NA: 'NA',
  N: 'N',
  T: 'T',
  ROW: 'LIGNE',
  COLUMN: 'COLONNE',
  ROWS: 'LIGNES',
  COLUMNS: 'COLONNES',
  VLOOKUP: 'RECHERCHEV',
  HLOOKUP: 'RECHERCHEH',
  XLOOKUP: 'RECHERCHEX',
  MATCH: 'EQUIV',
  XMATCH: 'EQUIVX',
  INDEX: 'INDEX',
  ROUND: 'ARRONDI',
  ROUNDUP: 'ARRONDI.SUP',
  ROUNDDOWN: 'ARRONDI.INF',
  TRUNC: 'TRONQUE',
  INT: 'ENT',
  ABS: 'ABS',
  SIGN: 'SIGNE',
  MOD: 'MOD',
  QUOTIENT: 'QUOTIENT',
  CEILING: 'PLAFOND',
  'CEILING.MATH': 'PLAFOND.MATH',
  FLOOR: 'PLANCHER',
  'FLOOR.MATH': 'PLANCHER.MATH',
  MROUND: 'ARRONDI.AU.MULTIPLE',
  SQRT: 'RACINE',
  POWER: 'PUISSANCE',
  EXP: 'EXP',
  LN: 'LN',
  LOG: 'LOG',
  LOG10: 'LOG10',
  PI: 'PI',
  RAND: 'ALEA',
  RANDBETWEEN: 'ALEA.ENTRE.BORNES',
  CONCAT: 'CONCAT',
  CONCATENATE: 'CONCATENER',
  TEXTJOIN: 'JOINDRE.TEXTE',
  LEN: 'NBCAR',
  UPPER: 'MAJUSCULE',
  LOWER: 'MINUSCULE',
  PROPER: 'NOMPROPRE',
  TRIM: 'SUPPRESPACE',
  CLEAN: 'EPURAGE',
  LEFT: 'GAUCHE',
  RIGHT: 'DROITE',
  MID: 'STXT',
  REPT: 'REPT',
  EXACT: 'EXACT',
  SUBSTITUTE: 'SUBSTITUE',
  REPLACE: 'REMPLACER',
  FIND: 'TROUVE',
  SEARCH: 'CHERCHE',
  CHAR: 'CAR',
  CODE: 'CODE',
  TEXT: 'TEXTE',
  VALUE: 'CNUM',
  TODAY: 'AUJOURDHUI',
  NOW: 'MAINTENANT',
  DATE: 'DATE',
  TIME: 'TEMPS',
  YEAR: 'ANNEE',
  MONTH: 'MOIS',
  DAY: 'JOUR',
  HOUR: 'HEURE',
  MINUTE: 'MINUTE',
  SECOND: 'SECONDE',
  WEEKDAY: 'JOURSEM',
  WEEKNUM: 'NO.SEMAINE',
  ISOWEEKNUM: 'NO.SEMAINE.ISO',
  EDATE: 'MOIS.DECALER',
  EOMONTH: 'FIN.MOIS',
  DAYS: 'JOURS',
  DATEDIF: 'DATEDIF',
  NETWORKDAYS: 'NB.JOURS.OUVRES',
  WORKDAY: 'SERIE.JOUR.OUVRE',
  DATEVALUE: 'DATEVAL',
  TIMEVALUE: 'TEMPSVAL',
  PMT: 'VPM',
  FV: 'VC',
  PV: 'VA',
  IPMT: 'INTPER',
  PPMT: 'PRINCPER',
  NPV: 'VAN',
};

const EN_FROM_FR = Object.fromEntries(Object.entries(FR_NAMES).map(([en, fr]) => [fr, en]));
// Common spellings people type (accents, apostrophe).
Object.assign(EN_FROM_FR, {
  "AUJOURD'HUI": 'TODAY',
  'CONCATÉNER': 'CONCATENATE',
  'MÉDIANE': 'MEDIAN',
  'ANNÉE': 'YEAR',
  'ÉQUATION.RANG': 'RANK.EQ',
  'ÉPURAGE': 'CLEAN',
});

/** Name as typed (any language) → canonical English name. */
export function canonicalName(name) {
  const up = name.toUpperCase();
  return EN_FROM_FR[up] ?? up;
}

/** Canonical name → name shown in the UI language. */
export function localName(name, lang) {
  return lang === 'fr' ? FR_NAMES[name] ?? name : name;
}

// ---- File formats ----

/** OpenFormula (ODF) names that differ from Excel's: LibreOffice's names for Excel-only functions. */
export const ODF_NAMES = {
  IFS: 'COM.MICROSOFT.IFS',
  SWITCH: 'COM.MICROSOFT.SWITCH',
  XLOOKUP: 'COM.MICROSOFT.XLOOKUP',
  XMATCH: 'COM.MICROSOFT.XMATCH',
  TEXTJOIN: 'COM.MICROSOFT.TEXTJOIN',
  CONCAT: 'COM.MICROSOFT.CONCAT',
  MAXIFS: 'COM.MICROSOFT.MAXIFS',
  MINIFS: 'COM.MICROSOFT.MINIFS',
  'STDEV.S': 'COM.MICROSOFT.STDEV.S',
  'STDEV.P': 'COM.MICROSOFT.STDEV.P',
  'VAR.S': 'COM.MICROSOFT.VAR.S',
  'VAR.P': 'COM.MICROSOFT.VAR.P',
  'RANK.EQ': 'COM.MICROSOFT.RANK.EQ',
  CEILING: 'COM.MICROSOFT.CEILING',
  FLOOR: 'COM.MICROSOFT.FLOOR',
  'CEILING.MATH': 'COM.MICROSOFT.CEILING.MATH',
  'FLOOR.MATH': 'COM.MICROSOFT.FLOOR.MATH',
};
const FROM_ODF = Object.fromEntries(Object.entries(ODF_NAMES).map(([a, b]) => [b, a]));
export const fromOdfName = (name) => {
  const up = name.toUpperCase();
  return FROM_ODF[up] ?? up.replace(/^(COM\.MICROSOFT|ORG\.OPENOFFICE|ORG\.LIBREOFFICE)\./, '');
};
export const toOdfName = (name) => ODF_NAMES[name] ?? name;

/** Functions that .xlsx files store with the "_xlfn." prefix (added after Excel 2007). */
export const XLFN = new Set([
  'IFS', 'SWITCH', 'XLOOKUP', 'XMATCH', 'TEXTJOIN', 'CONCAT', 'MAXIFS', 'MINIFS', 'IFNA', 'XOR',
  'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P', 'RANK.EQ', 'ISOWEEKNUM', 'DAYS', 'CEILING.MATH', 'FLOOR.MATH',
]);
