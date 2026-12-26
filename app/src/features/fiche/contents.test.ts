// The « Sommaire » without a screen (RG-149, fiche-redesign design D1, D5): what is listed below the
// fiche, where a part is gone to, and which one the reader is at.
import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';

import { belowOf, countOf, hereOf, offsetOf, reachedOf, yOf, type Frame } from './contents';

/** The iPhone 18 Pro, a fiche whose template starts 300 points down a content of 5 000. */
const frame: Frame = {
  offsetY: -116,
  barHeight: 116,
  insetBottom: 83,
  height: 874,
  templateY: 300,
  contentHeight: 5_000,
};
/** A little air. */
const ABOVE = 8;

describe('belowOf, what is under the fiche', () => {
  const item = (overrides: Parameters<typeof anAnalysedItem>[1]) =>
    anAnalysedItem(genericExample(), overrides);
  const nothing = { search: false, comparison: false, web: false, linked: false };

  test.each<[string, ReturnType<typeof item>, { key: string; title: string }[]]>([
    ['nothing', item({ annotations: null, user_note: null }), []],
    ['blank texts', item({ annotations: ' \n', user_note: '  ' }), []],
    [
      'annotations and a capture note',
      item({ annotations: 'À relire.', user_note: 'Vu ce matin.' }),
      [
        { key: 'annotations', title: 'Mes annotations' },
        { key: 'note', title: 'Note de capture' },
      ],
    ],
    [
      'a note',
      item({ kind: 'note', url: null, user_note: 'une idée fictive' }),
      [{ key: 'note', title: 'Texte de la note' }],
    ],
  ])('%s', (_name, given, expected) => {
    expect(belowOf(given, nothing)).toEqual(expected);
  });

  test('the web comes first, then the links, before what the user noted', () => {
    const annotated = item({ annotations: 'À relire.', user_note: null });

    expect(belowOf(annotated, { ...nothing, web: true, linked: true })).toEqual([
      { key: 'web', title: 'Trouvé sur le web' },
      { key: 'related', title: 'Dans tes autres fiches' },
      { key: 'annotations', title: 'Mes annotations' },
    ]);
    expect(belowOf(annotated, { ...nothing, linked: true }).map(({ key }) => key)).toEqual([
      'related',
      'annotations',
    ]);
  });

  test('what the note asked comes before what Hippo found by itself', () => {
    const given = item({ annotations: null, user_note: null });

    expect(belowOf(given, { ...nothing, search: true, comparison: true, web: true })).toEqual([
      { key: 'search', title: 'Cherché à ta demande' },
      { key: 'comparison', title: 'Comparé à ta demande' },
      { key: 'web', title: 'Trouvé sur le web' },
    ]);
    expect(belowOf(given, { ...nothing, comparison: true })).toEqual([
      { key: 'comparison', title: 'Comparé à ta demande' },
    ]);
  });
});

describe('reachedOf, what the reading bar says', () => {
  const part = (key: string) => ({ key, title: `Titre ${key}` });
  const contents = { sections: ['a', 'b', 'c'].map(part), below: [part('note')] };

  test.each([
    [null, { rank: 0, title: 'Début de la fiche', place: 'Sommaire', value: 'Début de la fiche' }],
    ['b', { rank: 2, title: 'Titre b', place: 'Sommaire · 2 sur 3', value: 'Titre b, 2 sur 3' }],
    ['note', { rank: 4, title: 'Titre note', place: 'Sommaire', value: 'Titre note' }],
    // Of the fiche before another analysis (RG-62).
    [
      'gone',
      { rank: 0, title: 'Début de la fiche', place: 'Sommaire', value: 'Début de la fiche' },
    ],
  ])('%s', (key, expected) => {
    expect(reachedOf(contents, key)).toEqual(expected);
  });

  test('a fiche has a bar from three sections, what is below it not counted', () => {
    expect(countOf(contents)).toBe(3);
    expect(countOf({ ...contents, sections: contents.sections.slice(1) })).toBeNull();
    expect(countOf(null)).toBeNull();
  });
});

describe('yOf, where a part is in the content', () => {
  const place = { y: 2_100, height: 100 };

  test('a section is counted from the top of the template, what is below it is not', () => {
    expect(yOf('pitfalls', place, frame)).toBe(2_400);
    expect(yOf('annotations', place, frame)).toBe(2_100);
    expect(yOf('web', place, frame)).toBe(2_100);
  });

  test('nothing is known before the layouts', () => {
    expect(yOf('pitfalls', null, frame)).toBeNull();
    expect(yOf('pitfalls', place, { ...frame, templateY: null })).toBeNull();
    expect(yOf('annotations', place, { ...frame, templateY: null })).toBe(2_100);
  });
});

describe('offsetOf, the scroll that takes a part under the progress bar', () => {
  /** The scroll at the very end of the content. */
  const END = 5_000 + 83 - 874;

  test.each([
    ['a section in the middle', 2_400, {}, 2_400 - 116 - ABOVE],
    ['the first section, close to the top', 5, {}, -116],
    ['a last section shorter than the screen', 4_900, {}, END],
    ['the last one that reaches the top', END + 116 + ABOVE, {}, END],
    ['a content shorter than the screen', 200, { contentHeight: 500 }, -116],
    ['a content not measured yet', 4_900, { contentHeight: null }, 4_900 - 116 - ABOVE],
  ])('%s', (_name, y, overrides, expected) => {
    expect(offsetOf(y, { ...frame, ...overrides }, ABOVE)).toBe(expected);
  });
});

describe('hereOf, the last title that reached the top', () => {
  const places = new Map([
    ['key_points', { y: 0, height: 100 }],
    ['section:0', { y: 700, height: 100 }],
    ['section:1', { y: 1_700, height: 100 }],
    ['annotations', { y: 3_000, height: 100 }],
  ]);
  const keys = [...places.keys()];
  const at = (offsetY: number) => hereOf(keys, places, { ...frame, offsetY }, ABOVE);

  test.each([
    ['at the top', -116, null],
    ['just before the first', 300 - 116 - ABOVE - 2, null],
    ['the first', 300 - 116 - ABOVE, 'key_points'],
    ['between two', 1_500, 'section:0'],
    ['where a jump stopped, rounded to a pixel', 2_000 - 116 - ABOVE - 0.3, 'section:1'],
    ['below the fiche', 3_100, 'annotations'],
  ])('%s', (_name, offsetY, expected) => {
    expect(at(offsetY)).toBe(expected);
  });

  test('a part not laid out yet is not the one', () => {
    expect(hereOf(['links', ...keys], places, { ...frame, offsetY: 1_500 }, ABOVE)).toBe(
      'section:0',
    );
  });
});
