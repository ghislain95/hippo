// The light on the water of the scene of Aujourd'hui (living-today design D3).
import { blend } from '@/testing/blend';
import { contrast } from '@/ui/colour';

import { glitterOf, SHADE, shadeOf } from './light';
import { lookAt, ON_WATER, sunAt } from './moments';

const EVERY_MINUTE = Array.from({ length: 24 * 60 }, (_, minute) =>
  new Date(2026, 11, 24, 0, minute).getTime(),
);

test('The shade takes nothing from the texts', () => {
  const lifts: number[] = [];
  for (const scheme of ['light', 'dark'] as const) {
    for (const now of EVERY_MINUTE) {
      const { near } = lookAt(now, scheme).sea;
      const without = contrast(ON_WATER, near);
      // From the edge of a band, where there is nothing of it, to its middle.
      for (const part of [0.25, 0.5, 0.75, 1]) {
        const under = blend(SHADE.colour, near, part * SHADE.opacity * shadeOf(sunAt(now)));
        expect(contrast(ON_WATER, under)).toBeGreaterThanOrEqual(without);
        lifts.push(contrast(ON_WATER, under) - without);
      }
    }
  }
  // It is seen, in the morning at least: 5.2:1 becomes 6.
  expect(Math.max(...lifts)).toBeGreaterThan(0.7);
});

test('there is shade by day only, glitter under the sun and the moon, and both come little by little', () => {
  const at = (hour: number, minute = 0) => sunAt(EVERY_MINUTE[hour * 60 + minute]!);

  expect([at(9), at(13), at(18)].map(shadeOf)).toEqual([1, 1, 1]);
  expect([at(4, 45), at(20, 5), at(23)].map(shadeOf)).toEqual([0, 0, 0]);
  expect([at(13), at(23)].map(glitterOf)).toEqual([0.75, 0.75]);
  expect([at(4, 45), at(20, 5)].map(glitterOf)).toEqual([0, 0]);
  for (const of of [shadeOf, glitterOf]) {
    EVERY_MINUTE.forEach((now, minute) => {
      const next = EVERY_MINUTE[(minute + 1) % EVERY_MINUTE.length]!;
      expect(Math.abs(of(sunAt(now)) - of(sunAt(next)))).toBeLessThan(0.06);
    });
  }
});
