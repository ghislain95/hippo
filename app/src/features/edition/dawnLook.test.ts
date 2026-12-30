import { ON_WATER } from '@/ui/art/water';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { dawnLook } from './dawnLook';

const THEMES = ['light', 'dark'] as const;
/** Four days that follow each other, and so the four skies. */
const DAYS = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'];

const overOf = (events: number, read = false) => dawnLook(DAYS[0]!, events, read, 'light').over;

/** How far a colour is from another, in parts of 255, at most. */
const farFrom = (one: string, other: string) =>
  Math.max(
    ...[1, 3, 5].map((start) =>
      Math.abs(
        Number.parseInt(one.slice(start, start + 2), 16) -
          Number.parseInt(other.slice(start, start + 2), 16),
      ),
    ),
  );

test.each(THEMES)('four days in a row have four skies that are told apart, in %s', (scheme) => {
  const skies = DAYS.map((date) => dawnLook(date, 3, false, scheme).sky);

  skies.forEach((sky, index) => {
    for (const other of skies.slice(index + 1)) {
      expect(farFrom(sky, other)).toBeGreaterThanOrEqual(16);
    }
  });
  // From the date alone: neither what the morning told nor whether it was read.
  expect(DAYS.map((date) => dawnLook(date, 9, true, scheme).sky)).toEqual(skies);
  expect(dawnLook('2026-12-17', 3, false, scheme).sky).toBe(skies[0]);
});

test('the skies of the dark theme are darker', () => {
  for (const date of DAYS) {
    const [light, dark] = THEMES.map((scheme) =>
      contrast(dawnLook(date, 3, false, scheme).sky, '#000000'),
    );
    expect(dark).toBeLessThan(light! / 3);
  }
});

test('the sun is higher with each event, up to nine', () => {
  const heights = Array.from({ length: 10 }, (_, events) => overOf(events));

  heights.slice(1).forEach((over, index) => expect(over).toBeGreaterThan(heights[index]!));
  expect(overOf(30)).toBe(overOf(9));
});

test('the sun of an edition that is read is down, whatever it told, and faded as its water', () => {
  for (const scheme of THEMES) {
    const [unread, read] = [false, true].map((was) => dawnLook(DAYS[1]!, 9, was, scheme));
    expect(read!.sun).not.toBe(unread!.sun);
    expect(read!.water).not.toBe(unread!.water);
  }
  expect(unreadSun()).toBe(tokens.colors.light.signal);
  expect(new Set([0, 3, 9].map((events) => overOf(events, true))).size).toBe(1);
  expect(overOf(0, true)).toBeLessThan(overOf(0));
});

const unreadSun = () => dawnLook(DAYS[1]!, 1, false, 'light').sun;

test('what is written on every sky and on the water is readable in both themes', () => {
  for (const scheme of THEMES) {
    for (const date of DAYS) {
      for (const read of [false, true]) {
        const { sky, water, sea } = dawnLook(date, 3, read, scheme);
        expect(contrast(sea.written, sky)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ON_WATER, water)).toBeGreaterThanOrEqual(4.5);
        // The sea that is drawn is the water that is written on.
        expect(new Set(Object.values(sea.sea))).toEqual(new Set([water]));
      }
    }
  }
});
