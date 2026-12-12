/**
 * Fonts offered in the Text module. Office fonts are written under their own name (Word and
 * LibreOffice recognise them) and shown with a free font of the same metrics when the
 * device does not have them, so line breaks match. All files are served by EoGIS itself.
 */
export const FONTS = [
  { name: 'Calibri', css: "Calibri, Carlito, 'Segoe UI', sans-serif", generic: 'swiss' },
  { name: 'Cambria', css: 'Cambria, Caladea, Georgia, serif', generic: 'roman' },
  { name: 'Arial', css: "Arial, Arimo, 'Liberation Sans', Helvetica, sans-serif", generic: 'swiss' },
  { name: 'Times New Roman', css: "'Times New Roman', Tinos, 'Liberation Serif', Times, serif", generic: 'roman' },
  { name: 'Courier New', css: "'Courier New', Cousine, 'Liberation Mono', monospace", generic: 'modern', fixed: true },
  { name: 'Inter', css: 'Inter, sans-serif', generic: 'swiss' },
  { name: 'Roboto', css: 'Roboto, sans-serif', generic: 'swiss' },
  { name: 'Open Sans', css: "'Open Sans', sans-serif", generic: 'swiss' },
  { name: 'Lato', css: 'Lato, sans-serif', generic: 'swiss' },
  { name: 'Montserrat', css: 'Montserrat, sans-serif', generic: 'swiss' },
  { name: 'Merriweather', css: 'Merriweather, serif', generic: 'roman' },
  { name: 'Source Serif 4', css: "'Source Serif 4', serif", generic: 'roman' },
  { name: 'Lora', css: 'Lora, serif', generic: 'roman' },
  { name: 'EB Garamond', css: "'EB Garamond', Garamond, serif", generic: 'roman' },
  { name: 'Playfair Display', css: "'Playfair Display', serif", generic: 'decorative' },
];

const BY_NAME = new Map(FONTS.map((f) => [f.name.toLowerCase(), f]));
// Names other programs write for the same fonts.
const ALIASES = { carlito: 'Calibri', caladea: 'Cambria', arimo: 'Arial', 'liberation sans': 'Arial', tinos: 'Times New Roman', 'liberation serif': 'Times New Roman', cousine: 'Courier New', 'liberation mono': 'Courier New' };

export const fontInfo = (name) => (name ? BY_NAME.get(String(name).toLowerCase()) : null);

/** Name shown and stored for a font read from a file. */
export function canonicalFont(name) {
  if (!name) return null;
  const clean = String(name).replace(/^['"]|['"]$/g, '').trim();
  const alias = ALIASES[clean.toLowerCase()];
  return alias || fontInfo(clean)?.name || clean;
}

const quote = (n) => (/^[\w-]+$/.test(n) ? n : `'${n.replace(/'/g, '')}'`);

/** CSS font-family for a font name (unknown fonts: the name, then a generic family). */
export function fontCss(name) {
  if (!name) return null;
  const info = fontInfo(name);
  if (info) return info.css;
  return `${quote(name)}, sans-serif`;
}

/** First family of a CSS font-family list. */
export const firstFamily = (css) => (css ? css.split(',')[0].trim().replace(/^['"]|['"]$/g, '') : null);

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
