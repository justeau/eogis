/**
 * A template: { id, module, cat, title: { fr, en }, desc: { fr, en }, build(t, lang) }.
 * build returns the module's model (text: editor JSON, spreadsheet: book spec,
 * presentation: deck, map: GeoJSON object); `t(fr, en)` picks the template's language.
 */
export const def = (module, cat, id, title, desc, build) => ({ id: `${module}/${id}`, module, cat, title: { fr: title[0], en: title[1] }, desc: { fr: desc[0], en: desc[1] }, build });

export const translator = (lang) => (fr, en) => (lang === 'fr' ? fr : en);
