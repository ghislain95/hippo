// The heights of the sea of the shopping list (bare-screens design D2), and what is written on it.
import { lookAt, ON_WATER, WATER } from '@/features/today/scene/moments';
import { contrast, mix } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { seaSizes, TAIL } from './seaSizes';

const WINDOWS = [568, 667, 852, 874, 956, 1_194].map((height) => ({ height }));

test('all of the mascot that is out of the water has its place under the bar', () => {
  for (const window of WINDOWS) {
    const { air, rise, mascot, crest } = seaSizes(window);
    expect(crest + mascot - TAIL).toBe(air - rise);
    expect(crest).toBeGreaterThan(4);
    // Its frame is cut at the lowest line of the sea: its tail never gets there, as it breathes either.
    expect(TAIL + 4).toBeLessThan(rise);
  }
});

test('the header leaves more than half of the window to the list', () => {
  for (const window of WINDOWS) {
    expect(seaSizes(window).air).toBeLessThan(window.height / 4);
  }
});

test('what is on the water reads at 4.5:1 at each minute, in both themes, whatever is behind it', () => {
  const minutes = Array.from({ length: 24 * 60 }, (_, minute) =>
    new Date(2026, 11, 24, 0, minute).getTime(),
  );
  for (const scheme of ['light', 'dark'] as const) {
    const lowest = minutes.map((now) => {
      const { sea } = lookAt(now, scheme);
      // As the level goes, behind the near sea: the ground, the sea behind, the lightest of the mascot.
      const behind = [sea.near, sea.middle, tokens.colors.dark.text];
      return Math.min(
        ...behind.map((colour) => contrast(ON_WATER, mix(sea.near, colour, 1 - WATER))),
      );
    });
    expect(Math.min(...lowest)).toBeGreaterThanOrEqual(4.5);
  }
});
