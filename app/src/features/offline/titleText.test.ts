// A title of the user, cleaned as the server cleans it (RG-163).
import { cleanTitle, isTitle, MAX_TITLE_LENGTH, trimSpaces } from './titleText';

test.each([
  ['  Le pain\ndu dimanche ', 'Le pain du dimanche'],
  ['Pain\u00a0: \u202f le\r\n\tretour', 'Pain : le retour'],
  // Go's spaces, not those of `\s`.
  ['a\u0085b', 'a b'],
  ['a\ufeffb', 'a\ufeffb'],
  [' \n ', ''],
])('it is on one line: %j', (text, expected) => {
  expect(cleanTitle(text)).toBe(expected);
});

test('a passage keeps its line breaks, not the white space at its edges', () => {
  expect(trimSpaces('\u0085\n Un.\n\n  Deux. \u00a0\n')).toBe('Un.\n\n  Deux.');
  expect(trimSpaces('\ufeffa')).toBe('\ufeffa');
  expect(trimSpaces(' \n ')).toBe('');
});

test('neither blank nor longer than the server takes, once cleaned', () => {
  expect(isTitle(' \n\u00a0')).toBe(false);
  expect(isTitle(` ${'é'.repeat(MAX_TITLE_LENGTH)} `)).toBe(true);
  expect(isTitle('é'.repeat(MAX_TITLE_LENGTH + 1))).toBe(false);
  // In code points, as the server counts.
  expect(isTitle('🍞'.repeat(MAX_TITLE_LENGTH))).toBe(true);
});
