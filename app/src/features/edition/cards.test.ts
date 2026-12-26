// The cards of the events of an edition: which, in what order, their neighbours, what is passed from a
// stop to another, and where they are laid (story-screen, news-cards design D2, D4, D5). Pure.
import { anEdition } from '@/features/offline/__fixtures__/builders';
import { themeFor } from '@/ui/theme/theme';

import { stories } from './__fixtures__/edition';
import { cardsOf, layOf, passedBetween, walkAt } from './cards';

const edition = anEdition('2026-12-16', {
  followed: stories(1, 'Suite'),
  general: stories(8),
  tech: stories(2, 'Outil'),
});
const [step, first, second, third] = [...edition.followed!, ...edition.general];
const states = (...dismissed: number[]) =>
  Object.fromEntries(
    Array.from({ length: 11 }, (_, i) => [
      i + 1,
      { read: false, dismissed: dismissed.includes(i + 1) },
    ]),
  );
const titles = (...asked: Parameters<typeof cardsOf>) => cardsOf(...asked).map((one) => one.title);

describe('The events of an edition are cards side by side', () => {
  test('« Tu suis », « Actualités », those folded included, then « Ta veille »', () => {
    expect(titles(edition, states(), step!)).toEqual([
      'Suite 1',
      ...Array.from({ length: 8 }, (_, i) => `Actualité ${i + 1}`),
      'Outil 1',
      'Outil 2',
    ]);
  });

  test('the dismissed ones are left out, but the one asked for', () => {
    expect(titles(edition, states(3, 8, 10), second!)).toEqual([
      'Suite 1',
      'Actualité 1',
      'Actualité 2',
      ...['Actualité 3', 'Actualité 4', 'Actualité 5', 'Actualité 6', 'Actualité 8'],
      'Outil 2',
    ]);
    expect(titles(edition, states(3), first!)).not.toContain('Actualité 2');
  });

  test('an edition of a server older than the follows has its two sections', () => {
    const { followed: _, ...older } = edition;
    expect(titles(older as typeof edition, states(), first!)).toHaveLength(10);
  });

  test('a card has its place and a neighbour on each side, but at the ends', () => {
    const cards = [step!, first!, second!];
    expect(walkAt(cards, 0)).toEqual({ place: 1, count: 3, previous: null, next: first });
    expect(walkAt(cards, 1)).toEqual({ place: 2, count: 3, previous: step, next: second });
    expect(walkAt(cards, 2)).toEqual({ place: 3, count: 3, previous: first, next: null });
    expect(walkAt([third!], 0)).toEqual({ place: 1, count: 1, previous: null, next: null });
  });
});

describe('Opening the screen marks the event read', () => {
  test.each([
    ['to the next one', 0, 1, [1]],
    ['three cards further', 1, 4, [2, 3, 4]],
    ['back', 4, 2, [3, 2]],
    ['to itself', 3, 3, []],
  ])('from a stop %s, without counting it again', (_name, from, to, passed) => {
    expect(passedBetween(from, to)).toEqual(passed);
  });
});

describe('The cards are laid out so that iOS stops at each', () => {
  test.each([
    ['at a standard text size, the edge of the neighbours shows', false, 24, 354],
    ['at the accessibility ones, nothing does', true, 8, 386],
  ])('%s', (_name, large, margin, width) => {
    const window = 402;
    const { start, gap, interval } = layOf(window, { spacing: themeFor('light').spacing, large });

    // The first card, at rest.
    expect([start + gap / 2, interval - gap]).toEqual([margin, width]);
    const next = start + interval + gap / 2;
    expect(next).toBe(window - margin + gap);
    // The last one of nine comes to the same place, and iOS stops there.
    const furthest = 9 * interval + start - (window - start);
    expect(furthest).toBe(8 * interval);
  });
});
