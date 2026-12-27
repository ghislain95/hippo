// The body of the mascot cut in strips (living-today design D1): where each is in the drawing, and how
// the movement it is given moves its edges.
import type { CSSAnimationProperties } from 'react-native-reanimated';

import { loopAt } from '@/testing/motion';
import { AMBIENT_MS, swayOf } from '@/ui/motion/movements';
import { AT_REST, leanOf, stripsOf, type Strip } from '@/ui/motion/sway';

import { bodies, STRIPS } from './mascotCut';
import { mascotPoses } from './mascotPoses';

type Drawn = [pose: keyof typeof bodies, strips: number, bend?: number];
/**
 * At the size of its images, brought whole to the one it has on the screen; five for a small one, which
 * bends more to be seen: the last one is that of « Plonger ».
 */
const DRAWN: Drawn[] = [
  ['awake', STRIPS],
  ['reading', STRIPS],
  ['diving', STRIPS],
  ['diving', STRIPS / 2],
  ['diving', STRIPS / 2, 1.6],
];

function bodyOf(pose: keyof typeof bodies, count: number, bend = 1) {
  const { size, ...body } = bodies[pose];
  const bent = { ...body, amplitude: body.amplitude * bend };
  return { size, down: body.axis === 'down', ...stripsOf(bent, size, count) };
}

/** Where a strip starts and ends along the body, from the top of the head. */
const endsOf = ({ box }: Pick<Strip, 'box'>, size: { width: number }, down: boolean) =>
  down
    ? [box.top, box.top + box.height]
    : [size.width - box.left - box.width, size.width - box.left];

/** How far aside a strip is at `along`, moved by these steps about its middle. */
function asideAt(
  steps: Record<string, number>,
  [start, end]: number[],
  along: number,
  down: boolean,
): number {
  const [aside, lean] = down
    ? [steps.translateX!, steps.skewX!]
    : // What goes down along the body goes left on the screen.
      [steps.translateY!, -steps.skewY!];
  return aside + (along - (start! + end!) / 2) * Math.tan((lean * Math.PI) / 180);
}

const still = (strip: Strip) =>
  Object.fromEntries(
    leanOf(strip, AT_REST).flatMap((step) =>
      Object.entries(step).map(([name, value]) => [name, parseFloat(String(value))]),
    ),
  );

test('The strips meet at every moment', () => {
  DRAWN.forEach(meets);
});

function meets([pose, count, bend = 1]: Drawn) {
  const { size, down, strips } = bodyOf(pose, count, bend);
  const given = strips.map(swayOf);
  const tail: number[] = [];
  for (let moment = 0; moment < 60; moment += 1) {
    const ms = (moment * Number(given[0]!.animationDuration)) / 60;
    let before = 0;
    strips.forEach((strip, index) => {
      const ends = endsOf(strip, size, down);
      const steps = loopAt(given[index]!, ms)!;
      expect(Math.abs(asideAt(steps, ends, ends[0]!, down) - before)).toBeLessThan(0.1);
      const next = strips[index + 1];
      before = asideAt(steps, ends, next ? endsOf(next, size, down)[0]! : ends[1]!, down);
    });
    tail.push(before);
  }

  // And it does move: some 8 points each way at the tail of the largest.
  const length = down ? size.height : size.width;
  const most = 0.0297 * length * (pose === 'reading' ? 0.7 : 1) * bend;
  expect(Math.max(...tail)).toBeCloseTo(most, 0);
  expect(Math.min(...tail)).toBeCloseTo(-most, 0);
}

test('The strips cover the whole drawing', () => {
  DRAWN.forEach(covers);
});

function covers([pose, count]: Drawn) {
  const { size, down, head, strips } = bodyOf(pose, count);
  expect(strips).toHaveLength(count);

  let covered = 0;
  for (const { box } of [{ box: head }, ...strips]) {
    const [start, end] = endsOf({ box }, size, down);
    // Each goes a little under the next one: nothing is seen between two.
    expect(start).toBeCloseTo(covered === 0 ? 0 : covered - bodies[pose].under, 5);
    expect(end! - start!).toBeGreaterThan(1);
    covered = end!;
    // As wide as the drawing, and cut at whole points.
    expect(down ? [box.left, box.width] : [box.top, box.height]).toEqual([
      0,
      down ? size.width : size.height,
    ]);
    expect(down ? box.top % 1 : box.left % 1).toBe(0);
  }
  expect(covered).toBeCloseTo(down ? size.height : size.width, 5);
  // The eye is on the head, which never bends.
  const { eye, box } = mascotPoses[pose];
  const along = down ? eye!.y / box.height : 1 - eye!.x / box.width;
  expect(along * (down ? size.height : size.width)).toBeLessThan(
    endsOf({ box: head }, size, down)[1]!,
  );
}

test('The body starts and rests without a jump', () => {
  for (const strip of DRAWN.flatMap((drawn) => bodyOf(...drawn).strips)) {
    const given: CSSAnimationProperties = swayOf(strip);
    const rest = still(strip);
    const over = Number(given.animationIterationCount) * Number(given.animationDuration);

    expect(loopAt(given, 0)).toEqual(rest);
    // Its last loop ends by itself, before what takes it away: a timer is never on time.
    expect(over).toBeGreaterThan(AMBIENT_MS - 5_000);
    expect(over).toBeLessThanOrEqual(AMBIENT_MS - 1_000);
    const last = loopAt(given, over - 0.001)!;
    for (const [step, value] of Object.entries(rest)) {
      expect(last[step]).toBeCloseTo(value, 2);
    }
  }
});

test('half as many strips are each two of the others: they can be made of the same images', () => {
  for (const pose of ['awake', 'reading', 'diving'] as const) {
    const [ten, five] = [bodyOf(pose, STRIPS), bodyOf(pose, STRIPS / 2)];
    expect(five.head).toEqual(ten.head);
    five.strips.forEach(({ box, from, to }, index) => {
      const [first, second] = ten.strips.slice(2 * index, 2 * index + 2);
      expect([from, to]).toEqual([first!.from, second!.to]);
      const [start, end] = [box, first!.box, second!.box]
        .map((part) => endsOf({ box: part }, ten.size, ten.down))
        .slice(1)
        .map((ends, place) => ends[place]!);
      const ends = endsOf({ box }, ten.size, ten.down);
      expect(ends[0]).toBeCloseTo(start!);
      expect(ends[1]).toBeCloseTo(end!);
    });
  }
});

test('asleep, it is curled up: it has no body to undulate', () => {
  expect(mascotPoses.asleep.body).toBeNull();
});
