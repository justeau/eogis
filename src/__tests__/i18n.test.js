import { describe, expect, it } from 'vitest';
import { interpolate } from '../i18n/languages';
import en from '../i18n/locales/en.json';
import fr from '../i18n/locales/fr.json';

describe('i18n', () => {
  it('interpolates {x} and {{x}}', () => {
    expect(interpolate('{a} and {{b}}', { a: 1, b: 'two' })).toBe('1 and two');
    expect(interpolate('keep {missing}', {})).toBe('keep {missing}');
  });

  it('keeps every locale in sync with en.json', () => {
    const ref = Object.keys(en).sort();
    expect(Object.keys(fr).sort()).toEqual(ref);
  });

  it('keeps the same placeholders in every translation', () => {
    const ph = (s) => (s.match(/\{\{?\w+\}?\}/g) || []).sort().join();
    for (const k of Object.keys(en)) expect(ph(fr[k]), k).toBe(ph(en[k]));
  });
});
