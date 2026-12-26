// How the route names an event, and where it is in its edition (story-screen, edition-redesign design
// D11). Its neighbours are proved in `cards.test.ts`. Pure.
import { anEdition, type EditionStory } from '@/features/offline/__fixtures__/builders';

import { stories } from './__fixtures__/edition';
import { sectionOf, storyKey, storyOfKey } from './navigation';

const edition = anEdition('2026-12-16', {
  followed: stories(1, 'Suite'),
  general: stories(3),
  tech: stories(2, 'Outil'),
});
const [step, first, , , tool, other] = [...edition.followed!, ...edition.general, ...edition.tech];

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
