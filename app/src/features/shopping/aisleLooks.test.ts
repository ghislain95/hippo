// The looks of the aisles (shopping-list-screen, bare-screens design D4).
import { contrast } from '@/ui/colour';

import { aisleLook } from './aisleLooks';
import { AISLES } from './aisles';

const looks = AISLES.map(aisleLook);

test('each aisle has an icon and a colour that no other has', () => {
  expect(new Set(looks.map(({ icon }) => icon)).size).toBe(AISLES.length);
  expect(new Set(looks.map(({ fill }) => fill)).size).toBe(AISLES.length);
});

test('an icon is seen on its colour', () => {
  for (const { fill, on } of looks) {
    expect(contrast(on, fill)).toBeGreaterThanOrEqual(4.5);
  }
});
