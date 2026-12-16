import contract from '../../../api/openapi.bundled.gen.json';

import { CATEGORY_ICONS, symbolOf } from './categoryIcons';

const KEYS = contract.components.schemas.CategoryIcon.enum;

describe('CATEGORY_ICONS', () => {
  test('every key of the contract, in its order, each with a name and a symbol', () => {
    expect(Object.keys(CATEGORY_ICONS)).toEqual(KEYS);
    for (const { name, symbol } of Object.values(CATEGORY_ICONS)) {
      expect(name.trim()).not.toBe('');
      expect(symbol.trim()).not.toBe('');
    }
  });

  test('VoiceOver reads a different name for each icon, and each has its own drawing', () => {
    const icons = Object.values(CATEGORY_ICONS);
    expect(new Set(icons.map(({ name }) => name)).size).toBe(icons.length);
    expect(new Set(icons.map(({ symbol }) => symbol)).size).toBe(icons.length);
  });
});

describe('symbolOf', () => {
  test.each([
    ['computer', 'desktopcomputer'],
    ['folder', 'folder'],
    // A key a newer server added, then members every object has.
    ['hologram', 'folder'],
    ['constructor', 'folder'],
    ['__proto__', 'folder'],
    ['', 'folder'],
  ])('%s is drawn as %s', (key, symbol) => {
    expect(symbolOf(key)).toBe(symbol);
  });
});
