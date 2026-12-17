// What the fiche says of a recipe of the list (mockups of `shopping-list`).
import { plain } from './__fixtures__/lines';
import { addedText, listedText } from './texts';

test.each([
  [
    { count: 4, unit: 'personnes' },
    { portions: 6, factor: 1.5 },
    'Dans la liste pour 6 personnes.',
  ],
  [
    { count: 4, unit: 'personnes' },
    { portions: 1, factor: 0.25 },
    'Dans la liste pour 1 personne.',
  ],
  [{ count: 4, unit: 'pers.' }, { portions: 6, factor: 1.5 }, 'Dans la liste pour 6 pers.'],
  [{ count: 4, unit: '' }, { portions: 6, factor: 1.5 }, 'Dans la liste pour 6.'],
  [null, { portions: 6, factor: 1.5 }, 'Dans la liste pour 6.'],
  [null, { portions: null, factor: 2 }, 'Dans la liste, × 2.'],
  [null, { portions: null, factor: 1 }, 'Dans la liste.'],
])('%j in the list at %j', (servings, listed, text) => {
  expect(plain(listedText(servings, listed))).toBe(text);
});

test('a line typed is announced without agreeing with its name', () => {
  expect(plain(addedText('Éponges'))).toBe('Ajouté à la liste : Éponges');
});
