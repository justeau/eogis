import { describe, expect, it } from 'vitest';
import { baseName, extensionOf, isSlidesMarkdown, resolveFileType } from '../core/fileTypes';

describe('fileTypes', () => {
  it('extracts extensions case-insensitively', () => {
    expect(extensionOf('Rapport.MD')).toBe('md');
    expect(extensionOf('archive.tar.gz')).toBe('gz');
    expect(extensionOf('.hidden')).toBe('');
    expect(extensionOf('noext')).toBe('');
    expect(baseName('map.geojson')).toBe('map');
  });

  it('routes extensions to modules', () => {
    expect(resolveFileType('a.md', '# hi').module).toBe('doc');
    expect(resolveFileType('a.txt', 'x').module).toBe('doc');
    expect(resolveFileType('a.csv', 'a,b').module).toBe('sheet');
    expect(resolveFileType('a.geojson', '{}').module).toBe('map');
    expect(resolveFileType('a.gpx', '').module).toBe('map');
    expect(resolveFileType('a.exe', '')).toBeNull();
  });

  it('routes binary office formats', () => {
    expect(resolveFileType('a.docx', null)).toMatchObject({ module: 'doc', binary: true, convert: 'docx' });
    expect(resolveFileType('a.odt', null)).toMatchObject({ module: 'doc', binary: true });
    expect(resolveFileType('a.odt', null).milestone).toBeUndefined();
    expect(resolveFileType('a.ott', null)).toMatchObject({ module: 'doc', binary: true, template: true });
    expect(resolveFileType('a.xlsx', null)).toMatchObject({ module: 'sheet', binary: true });
  });

  it('detects presentations from Markdown frontmatter', () => {
    expect(isSlidesMarkdown('---\neogis: slides\ntheme: light\n---\n# Slide 1')).toBe(true);
    expect(isSlidesMarkdown('---\nmarp: true\n---\n# Slide')).toBe(true);
    expect(isSlidesMarkdown('---\ntitle: x\n---\n# Doc')).toBe(false);
    expect(isSlidesMarkdown('# Doc\n\n---\n\nmore')).toBe(false);
    expect(resolveFileType('deck.md', '---\neogis: slides\n---\n')).toMatchObject({ module: 'slides' });
  });
});
