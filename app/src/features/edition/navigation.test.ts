// The way from an event to its neighbours (story-screen, edition-redesign design D11). Pure.
import { anEdition, type EditionStory } from '@/features/offline/__fixtures__/builders';

import { stories } from './__fixtures__/edition';
import { sectionOf, storyKey, storyOfKey, walkOf } from './navigation';

const edition = anEdition('2026-12-16', {
  followed: stories(1, 'Suite'),
  general: stories(3),
  tech: stories(2, 'Outil'),
});
const [step, first, second, third, tool, other] = [
  ...edition.followed!,
  ...edition.general,
  ...edition.tech,
];
const states = (dismissed: number[]) =>
  Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((id) => [id, { read: false, dismissed: dismissed.includes(id) }]),
  );

describe('« Précédente » and « Suivante » follow the edition without the dismissed events', () => {
  test('the walk goes from « Tu suis » to « Ta veille », the dismissed left out', () => {
    expect(walkOf(edition, states([3]), first!)).toEqual({
      place: 2,
      count: 5,
      previous: step,
      next: third,
    });
    expect(walkOf(edition, states([3]), step!)).toMatchObject({ place: 1, previous: null });
    expect(walkOf(edition, states([3]), other!)).toMatchObject({ place: 5, next: null });
  });

  test('an event dismissed meanwhile keeps its neighbours, without a place', () => {
    expect(walkOf(edition, states([3]), second!)).toEqual({
      place: null,
      count: 5,
      previous: first,
      next: third,
    });
  });

  test('an event out of the edition has no neighbour', () => {
    expect(walkOf(edition, states([]), stories(1, 'Ailleurs')[0]!)).toEqual({
      place: null,
      count: 6,
      previous: null,
      next: null,
    });
  });
});

describe('Touching a line opens the screen of its event', () => {
  test('an event is named by its identifier, or by its place without one', () => {
    expect(storyOfKey(edition, storyKey(edition, tool!))).toBe(tool);
    // A server older than the marks gives no id, which the contract now asks.
    const { id: _, ...rest } = tool!;
    const untold = rest as EditionStory;
    const older = { ...edition, tech: [untold, other!] };
    expect(storyKey(older, untold)).toBe('@4');
    expect(storyOfKey(older, '@4')).toBe(untold);
    expect(storyOfKey(older, '@9')).toBeNull();
    expect(storyOfKey(edition, '42')).toBeNull();
  });

  test('the section of an event tells its overline', () => {
    expect(sectionOf(edition, step!)).toEqual({ step: true, tech: false, first: false });
    expect(sectionOf(edition, first!)).toEqual({ step: false, tech: false, first: false });
    expect(sectionOf(edition, tool!)).toEqual({ step: false, tech: true, first: true });
    expect(sectionOf(edition, other!)).toEqual({ step: false, tech: true, first: false });
  });
});
