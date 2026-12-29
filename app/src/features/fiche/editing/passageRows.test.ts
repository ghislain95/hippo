import { anAnalysedItem, noteExample, recipeExample } from '@/features/fiche/__fixtures__/fiche';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { shownFiche, type Passage } from '@/features/offline/passages';

import {
  lineBefore,
  linesUnder,
  placeAfter,
  plainRows,
  rowOf,
  rowsOf,
  type LiftableRow,
  type PassageRows,
} from './passageRows';
import { passageWriteOf, removalOf } from './passageWrites';

const recipe = anAnalysedItem(recipeExample());
const [first, second, third] = recipeExample().steps as [string, string, string];
const step = (index: number, text: string) => ({ path: `steps/${index}`, text });
const rows = (item: typeof recipe, at: string, ...passages: Passage[]) =>
  rowsOf(shownFiche({ ...item, passages })).get(at)!;

describe('rowsOf, the lines of each field', () => {
  test('one for each passage, with its rank', () => {
    expect(rows(recipe, 'steps').map(({ key, text, entry }) => [key, text, entry])).toEqual([
      ['steps/0', first, 0],
      ['steps/1', second, 1],
      ['steps/2', third, 2],
    ]);
  });

  test('a removed one stays without a rank, an added one comes after its passage', () => {
    const removed = aPassage(recipe, step(1, second), null, { change: 'removed' });
    const twice = aPassage(recipe, step(1, second), null, { change: 'removed' });
    const added = aPassage(recipe, step(0, first), 'Garder une louche.', { change: 'added' });
    const mine = aPassage(recipe, step(2, third), 'Poivrer.');
    const shown = rows(recipe, 'steps', removed, twice, added, mine);
    expect(shown.map(({ key, text, entry }) => [key, text, entry])).toEqual([
      ['steps/0', first, 0],
      [added.id, 'Garder une louche.', 1],
      ['steps/1', second, null],
      ['steps/2', 'Poivrer.', 2],
    ]);
    expect(shown[2]!.removals).toEqual([removed.id, twice.id]);
    // By its record: it outlives the fiche, and is read with the passage it was added to.
    expect(shown[1]).toMatchObject({ id: added.id, mine: added, near: shown[0]!.id });
    expect(shown[3]!.changed).toEqual(mine);
  });

  test('an ingredient keeps its group and its note, a removed one those of Hippo', () => {
    const lemon = { path: 'ingredients/1', text: 'citron non traité', quantity: '1' };
    const removed = aPassage(recipe, lemon, null, { change: 'removed' });
    const pasta = { path: 'ingredients/0', text: 'spaghetti', quantity: '200 g' };
    const changed = aPassage(recipe, pasta, 'linguine', { quantity: '250 g' });
    const shown = rows(recipe, 'ingredients', removed, changed);
    expect(shown.map(({ ingredient }) => ingredient)).toEqual([
      { ...recipeExample().ingredients[0], name: 'linguine', quantity: '250 g' },
      ...recipeExample().ingredients.slice(1),
    ]);
  });

  test('a text in a section is under its own path', () => {
    const note = { ...noteExample(), extra_sections: [{ heading: 'Une', body: 'Son texte.' }] };
    expect(rows(anAnalysedItem(note), 'extra_sections/0/body')).toMatchObject([
      { key: 'extra_sections/0/body', text: 'Son texte.', entry: 0 },
    ]);
  });

  test('an annotation is on its passage, and on none that is removed', () => {
    const noted = aPassage(recipe, step(1, second), 'Trop long.', { change: 'annotated' });
    const [, row] = rows(recipe, 'steps', noted);
    expect(row!.annotation).toMatchObject({ kind: 'annotation', id: noted.id, near: row!.id });
    const removed = aPassage(recipe, step(1, second), null, { change: 'removed' });
    expect(rows(recipe, 'steps', noted, removed)[1]!.annotation).toBeNull();
  });

  test('what is under a line stops where its box does', () => {
    const of = (name: string, group: string | null) => ({ name, quantity: null, group });
    const ingredients = [of('riz', null), of('eau', null), of('ail', 'Sauce'), of('sel', 'Sauce')];
    const grouped = { ...recipe, fiche: { ...recipeExample(), ingredients } } as typeof recipe;
    const all = rowsOf(shownFiche(grouped));
    const ids = all.get('ingredients')!.map(({ id }) => id!);
    expect(linesUnder(all, ids[0]!)).toEqual([ids[1]]);
    expect(linesUnder(all, ids[2]!)).toEqual([ids[3]]);
    expect(linesUnder(all, 'another')).toEqual([]);
  });

  test('what is added right after a line has its name between its two neighbours', () => {
    const [one, two] = ['Un.', 'Deux.'].map((text) =>
      aPassage(recipe, step(0, first), text, { change: 'added' }),
    ) as [Passage, Passage];
    const all = (...passages: Passage[]) => rowsOf(shownFiche({ ...recipe, passages }));
    const line = (rows: PassageRows, at: number) => rows.get('steps')![at] as LiftableRow;
    const none = all();
    expect(placeAfter(none, line(none, 0))).toEqual([null, null]);
    const both = all(one, two);
    expect(placeAfter(both, line(both, 0))).toEqual([null, one.id]);
    expect(placeAfter(both, line(both, 1))).toEqual([one.id, two.id]);
    // The last one: under it is the next passage of Hippo.
    expect(placeAfter(both, line(both, 2))).toEqual([two.id, null]);
    expect(lineBefore(both, line(both, 2))).toMatchObject({ id: one.id });
    expect(lineBefore(both, { id: 'not there yet', near: two.id })).toMatchObject({ id: two.id });
    // Nothing over it is read any more.
    const removed = aPassage(recipe, step(0, first), null, { change: 'removed' });
    const alone = all(removed, one);
    expect(lineBefore(alone, line(alone, 1))).toBeNull();
  });

  test('it is another one in another analysis, or in place of other words', () => {
    const id = rows(recipe, 'steps')[0]!.id!;
    const later = { ...recipe, analyzed_at: '2026-12-02T03:00:00Z' };
    const other = { ...recipe, fiche: { ...recipeExample(), steps: ['Autre.', second] } };
    expect(rowOf(rowsOf(shownFiche(recipe)), id)?.key).toBe('steps/0');
    expect(rowOf(rowsOf(shownFiche(later)), id)).toBeNull();
    expect(rowOf(rowsOf(shownFiche(other as typeof recipe)), id)).toBeNull();
  });

  test('a list without a place has lines that cannot be lifted', () => {
    expect(plainRows(['Un', 'Deux']).map(({ id, text, entry }) => [id, text, entry])).toEqual([
      [null, 'Un', 0],
      [null, 'Deux', 1],
    ]);
  });
});

describe('passageWriteOf, what to write for the words typed', () => {
  const found = (at: string, index: number, ...passages: Passage[]) => {
    const row = rows(recipe, at, ...passages)[index]!;
    return { ...row, hippo: row.hippo! };
  };
  const said = (text: string, quantity: string | null = null) => ({ text, quantity });
  const mine = aPassage(recipe, step(0, first), 'Cuire.');

  test('a record of what Hippo wrote there, and of the words without their edges', () => {
    expect(passageWriteOf(found('steps', 0), said(' Cuire.\n\nServir. '), 'NEW')).toEqual({
      passage: {
        id: 'NEW',
        change: 'changed',
        analyzed_at: recipe.analyzed_at,
        path: 'steps/0',
        hippo_text: first,
        hippo_quantity: null,
        text: 'Cuire.\n\nServir.',
        quantity: null,
      },
    });
  });

  test('the same record once it is changed again', () => {
    expect(passageWriteOf(found('steps', 0, mine), said('Bouillir.'), 'NEW')).toEqual({
      passage: { ...mine, text: 'Bouillir.' },
    });
  });

  test('nothing for the same words, and none left for those of Hippo', () => {
    expect(passageWriteOf(found('steps', 0), said(`${first} `), 'NEW')).toBeNull();
    expect(passageWriteOf(found('steps', 0, mine), said('Cuire.'), 'NEW')).toBeNull();
    expect(passageWriteOf(found('steps', 0, mine), said(first), 'NEW')).toEqual({
      removed: mine.id,
    });
  });

  test('the name and the quantity of an ingredient are on one line, a blank quantity is none', () => {
    const pasta = found('ingredients', 0);
    expect(passageWriteOf(pasta, said('des\nlinguine', ' 250  g'), 'NEW')).toMatchObject({
      passage: { text: 'des linguine', quantity: '250 g', hippo_quantity: '200 g' },
    });
    expect(passageWriteOf(pasta, said('spaghetti', ' '), 'NEW')).toMatchObject({
      passage: { text: 'spaghetti', quantity: null },
    });
  });

  test('a removal holds what Hippo wrote, and no words', () => {
    expect(removalOf(found('ingredients', 0).hippo, 'NEW')).toEqual({
      id: 'NEW',
      change: 'removed',
      analyzed_at: recipe.analyzed_at,
      path: 'ingredients/0',
      hippo_text: 'spaghetti',
      hippo_quantity: '200 g',
      text: null,
      quantity: null,
    });
  });
});
