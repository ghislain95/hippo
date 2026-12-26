import { STARTERS, starterAdded, starterLabel } from './starters';

describe('starterAdded, the note a starter makes (RG-158)', () => {
  test.each([
    ['', 'Compare avec '],
    [' \n ', 'Compare avec '],
    ['pour le salon', 'pour le salon\nCompare avec '],
    ['pour le salon ', 'pour le salon \nCompare avec '],
    ['pour le salon\n', 'pour le salon\nCompare avec '],
    ['pour le salon\r\n', 'pour le salon\r\nCompare avec '],
    ['pour le salon\r', 'pour le salon\rCompare avec '],
    ['pour le salon\u0085', 'pour le salon\u0085Compare avec '],
    ['pour le salon\u2028', 'pour le salon\u2028Compare avec '],
    ['pour le salon\u2029', 'pour le salon\u2029Compare avec '],
    ['Cherche ', 'Cherche \nCompare avec '],
    ['Pour Zoé 🛋️', 'Pour Zoé 🛋️\nCompare avec '],
  ])('%j becomes %j', (note, expected) => {
    expect(starterAdded(note, 'Compare avec')).toBe(expected);
  });

  test('each starter says what it adds', () => {
    expect(STARTERS.map((starter) => [starterLabel(starter), starterAdded('', starter)])).toEqual([
      ['Cherche…', 'Cherche '],
      ['Compare avec…', 'Compare avec '],
      ['Surtout…', 'Surtout '],
      ['Sans…', 'Sans '],
    ]);
  });
});
