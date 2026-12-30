import { WAVE } from '@/ui/art/Wave';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { FULL, goalOf, roomOf, TEXT_TOP, underOf, waterAt, waterLook, DEPTH } from './tankWater';

/** Where the still line of the water is, in points from the top of a tank as high as `height`. */
function lineOf(filled: number, height: number, unit = 1): number {
  const { percent, points } = waterAt(filled, unit);
  return ((height + underOf(unit)) * percent) / 100 + points + WAVE.line * unit;
}

describe('The water of a tank', () => {
  // Texts at two sizes, and a window that is drawn larger.
  test.each([
    [160, 1],
    [320, 1],
    [200, 1.5],
  ])('is as high as its level says, in a tank of %d points (%d a unit)', (height, unit) => {
    for (const level of [0.1, 0.25, 0.5, 0.99]) {
      expect(height - lineOf(goalOf(level), height, unit)).toBeCloseTo(level * DEPTH);
    }
  });

  test('is out of sight in an empty tank, its crests included', () => {
    const { percent, points } = waterAt(goalOf(0), 1);
    expect(((160 + underOf(1)) * percent) / 100 + points).toBe(160);
  });

  test.each([1, 1.5])('is all under the texts until the tank is full (%d a unit)', (unit) => {
    const height = 200;
    const textsEnd = height - roomOf(unit);
    const { percent, points } = waterAt(goalOf(0.999), unit);
    expect(((height + underOf(unit)) * percent) / 100 + points).toBeGreaterThanOrEqual(textsEnd);
  });

  test('covers a full tank, its lines above the texts and nothing bare under it', () => {
    const height = 160;
    const top = lineOf(FULL, height) - WAVE.line;
    expect(goalOf(1)).toBe(FULL);
    expect(top + WAVE.foot).toBe(TEXT_TOP);
    expect(top + height + underOf(1)).toBeGreaterThanOrEqual(height);
  });

  test('rises without going back, from empty to full', () => {
    const places = Array.from({ length: 41 }, (_, step) => lineOf(step / 20, 160));
    expect(places).toEqual([...places].sort((a, b) => b - a));
  });

  test.each(['light', 'dark'] as const)(
    'lets the texts be read at 4.5:1, over it as over the tank, in the %s theme',
    (scheme) => {
      const { text, surface } = tokens.colors[scheme];
      expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
      for (const water of ['cost', 'spent', 'night'] as const) {
        const { sea } = waterLook(water, scheme);
        for (const colour of Object.values(sea)) {
          expect(contrast(text, colour)).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );
});
