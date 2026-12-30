import { SEAS } from '@/features/today/scene/sceneSizes';
import { WAVE, waveUnit } from '@/ui/art/Wave';
import { mascotPoses } from '@/ui/art/mascotPoses';

import { moonIn, moonSizes, nightSizes } from './nightSizes';

const PHONE = { width: 402, height: 874 };
const WINDOWS = [
  PHONE,
  { width: 440, height: 956 },
  { width: 393, height: 852 },
  { width: 375, height: 812 },
  { width: 375, height: 667 },
  { width: 320, height: 568 },
  { width: 669, height: 900 },
];
/** One to three lines, from the standard size to the largest one that has a night. */
const NAMES = [16, 32, 48, 21, 42, 63];

test('on an iPhone 18 Pro the moon has its whole size, beside the mascot', () => {
  const { most, left, width } = moonSizes(PHONE);

  expect(most).toBeGreaterThanOrEqual(84);
  expect(most).toBeLessThanOrEqual(96);
  expect(moonIn({ most, room: 150, name: 16 }).size).toBe(most);
  // The longest word of a name, at the largest text size that has a night: it is not broken.
  expect(width).toBeGreaterThanOrEqual(102);
  expect(left).toBeGreaterThan(PHONE.width / 2);
});

test.each(WINDOWS)('nothing of it is over the mascot nor out of the window, %o', (window) => {
  const { most, left, width } = moonSizes(window);
  const { box } = mascotPoses.asleep;
  const { asleep, awake } = nightSizes(window);
  const awakeBox = mascotPoses.awake.box;
  const widest = Math.max(
    (box.width / box.height) * asleep,
    (awakeBox.width / awakeBox.height) * awake,
  );

  expect(left).toBeGreaterThanOrEqual((window.width + widest) / 2);
  expect(left + width).toBeLessThan(window.width);
  expect(most).toBeLessThan(width);
});

test.each(WINDOWS)('it is in the sky, and its name over the front wave, %o', (window) => {
  const { most } = moonSizes(window);
  const { awake, under } = nightSizes(window);
  const crest = WAVE.line * waveUnit(window);
  /** What the far sea leaves of the sky when the texts take all the window. */
  const least = awake - under - SEAS.far - crest;
  for (let room = least; room < least + 200; room += 1) {
    for (const name of NAMES) {
      const { size, top, nameTop } = moonIn({ most, room, name });
      expect(size).toBeGreaterThanOrEqual(30);
      expect(size).toBeLessThanOrEqual(most);
      expect(size % 2).toBe(0);
      expect(top).toBeGreaterThan(0);
      expect(top + size).toBeLessThanOrEqual(room);
      expect(nameTop).toBeGreaterThan(top + size);
      expect(nameTop + name).toBeLessThanOrEqual(room + SEAS.far);
    }
  }
});

test('it gives its room to its name, down to a size where it is still a moon', () => {
  const sizes = [150, 110, 90, 50].map((room) => moonIn({ most: 86, room, name: 42 }).size);

  expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
  expect(sizes[0]).toBe(86);
  expect(sizes.at(-1)).toBe(40);
});
