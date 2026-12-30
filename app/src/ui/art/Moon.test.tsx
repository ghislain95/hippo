import { isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';

import { styleOf } from '@/testing/renderApp';
import { contrast } from '@/ui/colour';

import { Moon } from './Moon';
import { moonAt, type MoonPhase } from './moonPhase';

const hidden = { includeHiddenElements: true };
const [LIT, SKY, SIZE] = ['#F5F2EB', '#1C232B', 88];

const show = (phase: MoonPhase) =>
  render(<Moon phase={phase} size={SIZE} colour={LIT} sky={SKY} testID="lit" />);
const part = (testID: string) => styleOf(screen.getByTestId(testID, hidden));
/** How wide the ellipse is, as a part of the disc. */
const width = () => (part('moon-ellipse').transform as [{ scaleX: number }])[0].scaleX;
const dark = () => part('moon-disc').backgroundColor;

const crescent: MoonPhase = { lit: 0.2, grows: true, name: 'Premier croissant' };

test('it is lit on its right while it grows, on its left while it wanes', async () => {
  await show(crescent);
  expect(part('moon-half')).toMatchObject({ right: 0, width: SIZE / 2, overflow: 'hidden' });
  // The whole disc, of which the half is seen: its edge is the one of the dark disc.
  expect(part('lit')).toMatchObject({ left: -SIZE / 2, width: SIZE, backgroundColor: LIT });

  await show({ ...crescent, grows: false });
  expect(part('moon-half')).toMatchObject({ left: 0, width: SIZE / 2 });
  expect(part('lit')).toMatchObject({ left: 0, width: SIZE, backgroundColor: LIT });
});

test('the ellipse over its half is as wide as the cosine of the angle, dark, then lit', async () => {
  for (const [lit, wide, colour] of [
    [0.2, 0.6, 'dark'],
    [0.5, 0, 'none'],
    [0.7, 0.4, 'lit'],
    [1, 1, 'lit'],
  ] as const) {
    await show({ ...crescent, lit });

    expect(width()).toBeCloseTo(wide);
    if (colour !== 'none') {
      expect(part('moon-ellipse').backgroundColor).toBe(colour === 'lit' ? LIT : dark());
    }
  }
});

test('a new moon is its dark disc alone: a sliver would only be an edge around it', async () => {
  await show(moonAt(Date.parse('2026-08-12T17:46:00Z')));

  expect(screen.getByTestId('moon-disc', hidden)).toBeOnTheScreen();
  expect(screen.queryByTestId('lit', hidden)).toBeNull();
  expect(screen.queryByTestId('moon-ellipse', hidden)).toBeNull();
});

test('its dark side is opaque, a little lighter than the sky, and VoiceOver never meets it', async () => {
  await show(crescent);

  expect(dark()).toMatch(/^#[0-9A-F]{6}$/);
  expect(contrast(String(dark()), SKY)).toBeGreaterThan(1.1);
  expect(contrast(String(dark()), SKY)).toBeLessThan(1.6);
  expect(contrast(String(dark()), LIT)).toBeGreaterThan(7);
  expect(part('moon-disc').opacity).toBeUndefined();
  expect(isHiddenFromAccessibility(screen.getByTestId('moon', hidden))).toBe(true);
});
