import { describe, expect, it } from 'vitest';
import { newDeck, parseDeck, serializeDeck } from '../modules/slides/model/marp';
import { isSlidesMarkdown } from '../core/fileTypes';
import { suggestName } from '../core/documentStore';

const MARP = `---
marp: true
theme: gaia
author: Camille
style: |
  section { font-size: 28px; }
---

<!-- _class: lead -->
# Review 2026

Field team

<!--
Thank everyone.
-->

---

## Figures

- 12 sites
- 340 visites

\`\`\`yaml
a: 1
---
b: 2
\`\`\`

<!-- _backgroundColor: #fff8e0 -->
<!-- Remember the map -->

---

![bg](photo.jpg)

# Terrain
`;

describe('presentation files', () => {
  it('reads Marp slides, layouts, directives and notes', () => {
    const d = parseDeck(MARP);
    expect(d.slides).toHaveLength(3);
    expect(d.slides.map((s) => s.layout)).toEqual(['title', 'content', 'image']);
    expect(d.slides[0].notes).toBe('Thank everyone.');
    expect(d.slides[0].md).toBe('# Review 2026\n\nField team');
    expect(d.slides[1].md).toContain('---\nb: 2'); // separator inside a code block is content
    expect(d.slides[1].directives).toEqual(['_backgroundColor: #fff8e0']);
    expect(d.slides[1].notes).toBe('Remember the map');
    expect(d.theme).toBe('light');
  });

  it('writes a file that Marp and EoGIS both read, keeping foreign settings', () => {
    const out = serializeDeck(parseDeck(MARP));
    expect(isSlidesMarkdown(out)).toBe(true);
    expect(out).toMatch(/^---\nmarp: true\neogis: slides\ntheme: gaia\n/);
    expect(out).toContain('author: Camille');
    expect(out).toContain('section { font-size: 28px; }');
    expect(out).toContain('<!-- _class: lead -->');
    expect(out).toContain('<!-- _backgroundColor: #fff8e0 -->');
    expect(out).toContain('<!--\nThank everyone.\n-->');
    expect(out.match(/\n---\n/g)).toHaveLength(2 + 1 + 1); // front matter end + 2 separators + the one in the code block
  });

  it('is stable: saving again changes nothing', () => {
    const once = serializeDeck(parseDeck(MARP));
    expect(serializeDeck(parseDeck(once))).toBe(once);
    const { slides } = parseDeck(once);
    expect(slides.map((s) => [s.layout, s.notes])).toEqual(parseDeck(MARP).slides.map((s) => [s.layout, s.notes]));
  });

  it('keeps theme, accent and the invert class for dark decks', () => {
    const d = parseDeck(MARP);
    d.theme = 'dark';
    d.accent = '#ff8800';
    d.slides[1].layout = 'two-columns';
    const out = serializeDeck(d);
    expect(out).toContain('class: invert');
    expect(out).toContain("eogis-accent: '#ff8800'");
    expect(out).toContain('<!-- _class: lead invert -->');
    expect(out).toContain('<!-- _class: cols invert -->');
    const again = parseDeck(out);
    expect([again.theme, again.accent, again.slides[1].layout]).toEqual(['dark', '#ff8800', 'two-columns']);
    // our CSS block is replaced, not duplicated
    expect(serializeDeck(again).split('/* eogis */').length).toBe(2);
  });

  it('reads plain Markdown and empty files', () => {
    expect(parseDeck('# A\n\n---\n\n# B\n').slides.map((s) => s.md)).toEqual(['# A', '# B']);
    expect(parseDeck('').slides).toHaveLength(1);
    expect(parseDeck('# A\n---\n').slides).toHaveLength(1);
  });

  it('does not let notes close their comment early', () => {
    const d = newDeck('T', 'S');
    d.slides[0].notes = 'a --> b';
    expect(parseDeck(serializeDeck(d)).slides[0].notes).toBe('a -- > b');
  });

  it('treats comments that look like settings but are not Marp directives as notes', () => {
    const d = parseDeck('# A\n\n<!-- Reminder: talk about the budget -->\n');
    expect(d.slides[0].notes).toBe('Reminder: talk about the budget');
  });

  it('suggests the file name from the first slide, not the front matter', () => {
    expect(suggestName(serializeDeck(parseDeck(MARP)), 'md')).toBe('Review 2026.md');
  });
});
