// Where everything is in « Plonger », known before anything is drawn (dive design D2, D7).
import { xAt } from '@/ui/motion/line';

import { MASCOT, partsOf, placesOf } from './places';
import type { DiveStop } from './stops';

/** iOS's standard text sizes, from the usual one to the largest. */
const SCALES = [1, 1.118, 1.235, 1.353] as const;
const IPHONE = { width: 393, height: 852 };
const BAR = 98;

/** A stop that shows `cards` items of the `count` it holds. */
const stop = (cards: number, count = cards, monthsAgo = 0): DiveStop => ({
  key: `${cards}-${count}-${monthsAgo}`,
  title: 'Novembre',
  period: { from: 0, before: null },
  count,
  monthsAgo,
  shown: Array.from({ length: cards }, (_, n) => `item-${n}`),
});

const places = (stops: DiveStop[], scale = 1, width = IPHONE.width) =>
  placesOf(stops, { ...IPHONE, width }, scale, BAR);

describe('The height of a stop is known before it is drawn', () => {
  test.each([
    // One card, two, three, then three with « Tout voir ». Two keep its room, for the line.
    [0.823, 282.052, 532.6, 671.148, 727.148],
    [1, 304, 568, 720, 776],
    [1.118, 318.632, 593.96, 752.568, 810.928],
    [1.235, 333.14, 619.7, 784.86, 845.56],
    [1.353, 347.772, 645.66, 817.428, 880.488],
  ])('at %s times the usual size', (scale, one, two, three, withButton) => {
    const { stops, bottom } = places([stop(1), stop(2), stop(3), stop(3, 34)], scale);

    const heights = [one, two, three, withButton];
    let y = 0;
    for (const [n, height] of heights.entries()) {
      expect(stops[n]?.height).toBeCloseTo(height, 3);
      expect(stops[n]?.y).toBeCloseTo(y, 3);
      y += height;
    }
    expect(bottom.y).toBeCloseTo(y, 3);
  });

  test('one that counts more than it shows has « Tout voir », whatever it shows', () => {
    const [alone, more] = places([stop(1), stop(1, 2)]).stops;

    expect(more!.height - alone!.height).toBe(56);
  });

  test('two cards are as high with « Tout voir » as without', () => {
    const [alone, more] = places([stop(2), stop(2, 9)]).stops;

    expect(more!.height).toBe(alone!.height);
  });

  test('at its very end, the screen shows the bottom alone, right under the bar', () => {
    const { bottom } = places([stop(3), stop(1)]);

    const content = BAR + bottom.y + bottom.height;
    expect(content - IPHONE.height).toBe(bottom.y);
  });
});

describe('The line passes beside each card', () => {
  /** The room beside a card, from its edge to that of the screen: 114, 139 and 155 points. */
  const WIDTHS = [
    [320, 113.92],
    [393, 138.74],
    [440, 154.72],
  ] as const;

  test.each(WIDTHS)('%s points wide, in the middle of the free room', (width, room) => {
    const right = width - room / 2;
    const left = room / 2;
    const { line, stops, bottom, mascot } = places([stop(3, 34), stop(2), stop(1)], 1, width);
    const [first, second, third] = stops.map(({ y }) => y) as [number, number, number];

    // Under the heading, 92 points, the middle of a card of 188, then 20 points between two.
    const expected = [
      [first, right],
      [first + 186, right],
      [first + 394, left],
      [first + 602, right],
      [second, right],
      [second + 186, right],
      [second + 394, left],
      // Back behind the second card and under it, before the next title.
      [third, right],
      [third + 186, right],
      [bottom.y, right],
      // To the middle of the bottom.
      [bottom.y + mascot, width / 2],
    ];
    expect(line).toHaveLength(expected.length);
    for (const [n, [y, x]] of expected.entries()) {
      expect(line[n]?.y).toBeCloseTo(y!, 3);
      expect(line[n]?.x).toBeCloseTo(x!, 3);
    }
    expect(room).toBeGreaterThan(MASCOT);
  });

  test.each(SCALES)('at %s times the usual size, it only goes down', (scale) => {
    const stops = [stop(3, 9), stop(2), stop(2, 5), stop(1), stop(1, 2), stop(3)];
    const { line } = places(stops, scale);

    const downs = line.slice(1).map(({ y }, n) => y - line[n]!.y);
    expect(Math.min(...downs)).toBeGreaterThan(0);
  });

  test.each(SCALES)('at %s times the usual size, two cards do not make it hurry back', (scale) => {
    for (const [width] of WIDTHS) {
      const { line } = places([stop(3), stop(2), stop(3)], scale, width);
      // How far across it goes at most for a point down: one and a half times the slope.
      const paces = line.slice(1).flatMap(({ x, y }, n) => {
        const from = line[n]!;
        return x === from.x ? [] : [(1.5 * Math.abs(x - from.x)) / (y - from.y)];
      });
      const usual = paces[0]!;
      expect(Math.max(...paces)).toBeLessThan(1.25 * usual);
      expect(Math.max(...paces)).toBeLessThan(2.5);
    }
  });

  test.each(SCALES)('at %s times the usual size, what follows it never meets a title', (scale) => {
    for (const [width] of [...WIDTHS, [375]]) {
      const { line, stops } = places([stop(3), stop(2), stop(1, 4), stop(2, 7)], scale, width);
      const { title } = partsOf(width, scale);
      // The heading is 24 points under the top of its stop; what follows the line is 68 high.
      for (const { y } of stops.slice(1)) {
        for (let at = y + 24 - 34; at <= y + 44 + 48 * scale; at += 1) {
          expect(xAt(line, at) - MASCOT / 2).toBeGreaterThan(16 + title.width);
        }
      }
    }
  });

  test.each(SCALES)(
    'at %s times the usual size, it ends where the mascot is at the end',
    (scale) => {
      const { line, bottom, mascot, stops } = places([stop(2), stop(3, 9)], scale);

      // The middle of the first card when the screen is at its top.
      expect(mascot).toBeCloseTo(44 + 48 * scale + (112 + 76 * scale) / 2, 3);
      expect(line[1]?.y).toBeCloseTo(stops[0]!.y + mascot, 3);
      expect(line.at(-1)?.y).toBeCloseTo(bottom.y + mascot, 3);
      // Above the tab bar and the lower edge.
      expect(mascot + MASCOT).toBeLessThan(bottom.height);
      expect(line.at(-1)?.x).toBe(IPHONE.width / 2);
    },
  );
});
