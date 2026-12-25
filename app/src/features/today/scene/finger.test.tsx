// What the mascot of the scene answers to a finger, and the bubbles it leaves (living-today design D4, D5).
import { AccessibilityInfo } from 'react-native';

import {
  ALL,
  DONE,
  END,
  PHONE,
  SMALL,
  SMALL_WATER,
  advance,
  aroundEachTest,
  drag,
  drawn,
  film,
  hidden,
  hold,
  inTheme,
  layOutScene,
  moved,
  moving,
  scrollTo,
  showAt,
  ticks,
  today,
} from './__fixtures__/scene';

import { showEdition, stories } from '@/features/edition/__fixtures__/edition';
import { drawnStyle } from '@/testing/motion';
import { liftPress, takeByScroll, touchDown } from '@/testing/press';
import { press, styleOf } from '@/testing/renderApp';
import { mascotPoses, type Pose } from '@/ui/art/mascotPoses';

/** The pixels of an image of `assets/` (`app/art/readPng.js`). */
const readPng = jest.requireActual<
  (name: string) => {
    width: number;
    height: number;
    pixel: (x: number, y: number) => number[];
  }
>('../../../../art/readPng');

aroundEachTest();

/** How the mascot answers now, in its place: down by, turned by (degrees), then how wide and tall. */
function answer() {
  const [down, turned, wide, tall] = moved('scene-answer') as unknown as [
    { translateY: number },
    { rotate: string },
    { scaleX: number },
    { scaleY: number },
  ];
  return {
    down: down.translateY,
    turned: Number.parseFloat(turned.rotate),
    wide: wide.scaleX,
    tall: tall.scaleY,
  };
}
const AT_ITS_PLACE = { down: 0, turned: 0, wide: 1, tall: 1 };

/** How many of these are seen now, over the water. */
const seenOf = (testID: 'bubbles-ring' | 'bubbles-group') =>
  today()
    .getAllByTestId(testID, hidden)
    .filter((view) => drawnStyle(view).opacity! > 0).length;
const water = () => ({ rings: seenOf('bubbles-ring'), bubbles: seenOf('bubbles-group') });
/** The most of each over a time. */
const most = (seen: ReturnType<typeof water>[]) => ({
  rings: Math.max(...seen.map(({ rings }) => rings)),
  bubbles: Math.max(...seen.map(({ bubbles }) => bubbles)),
});
const STILL = { rings: 0, bubbles: 0 };

const mascotPlace = () => drawn('scene-press');
async function touchMascot(): Promise<void> {
  await touchDown(mascotPlace());
  await liftPress(mascotPlace());
}
/** Longer than any answer, and than its bubbles. */
const ANSWERED = 2_200;

/** One step of a transform; a point, from the middle of the frame of the mascot. */
type Step = Partial<Record<'translateY' | 'scale' | 'scaleX' | 'scaleY', number>> & {
  rotate?: string;
};
type Point = [x: number, y: number];

/** Where a transform takes a point: its last step first. */
const movedBy = (point: Point, steps: Step[]): Point =>
  steps.reduceRight<Point>(([x, y], { translateY = 0, scale = 1, rotate = '0deg', ...step }) => {
    const [wide, tall] = [x * scale * (step.scaleX ?? 1), y * scale * (step.scaleY ?? 1)];
    const turned = (Number.parseFloat(rotate) * Math.PI) / 180;
    return [
      wide * Math.cos(turned) - tall * Math.sin(turned),
      wide * Math.sin(turned) + tall * Math.cos(turned) + translateY,
    ];
  }, point);

/** The corners of the smallest shape without a hollow around points: moved together, the highest is one of them. */
function cornersOf(points: Point[]): Point[] {
  const side = (line: Point[]) => {
    const kept: Point[] = [];
    /** Whether the last one kept is in a hollow, now that the side goes on to there. */
    const hollow = ([x, y]: Point) => {
      const [[a, b], [c, d]] = kept.slice(-2) as [Point, Point];
      return (c - a) * (y - b) <= (d - b) * (x - a);
    };
    for (const point of line) {
      while (kept.length > 1 && hollow(point)) {
        kept.pop();
      }
      kept.push(point);
    }
    return kept;
  };
  const across = points.toSorted(([a, b], [c, d]) => a - c || b - d);
  return [...side(across), ...side(across.toReversed())];
}

/** The furthest points of the drawing of a pose by night, at both ends of the movement it has in its place. */
function outlineOf(pose: Pose, height: number): Point[] {
  const { body, box, movement } = mascotPoses[pose];
  const file = (part: string) => `art/mascot-${pose}-night${part}.png`;
  const pieces =
    body === null
      ? [{ image: readPng(file('')), left: 0, top: 0 }]
      : [body.head, ...body.strips.map((strip) => strip.box)].map(({ left, top }, part) => ({
          image: readPng(file(`-${part === 0 ? 'head' : part}`)),
          left: 3 * left,
          top: 3 * top,
        }));
  const tall = body === null ? pieces[0]!.image.height : 3 * body.size.height;
  const [unit, wide] = [height / tall, (box.width * height) / box.height];
  const inked = pieces.flatMap(({ image, left, top }) =>
    Array.from({ length: image.height }, (_, row) => {
      const seen = Array.from({ length: image.width }, (__, x) => x).filter(
        (x) => image.pixel(x, row)[3]! > 0,
      );
      return seen.length === 0
        ? []
        : [seen[0]!, seen.at(-1)! + 1].map((x): Point => [
            (left + x) * unit - wide / 2,
            (top + row) * unit - height / 2,
          ]);
    }).flat(),
  );
  const { from, to } = movement!.animationName as Record<'from' | 'to', { transform: Step[] }>;
  // From 70 % of its height.
  const from70 = 0.2 * height;
  const furthest = cornersOf(inked);
  return cornersOf(
    [from, to].flatMap(({ transform }) =>
      furthest.map(([x, y]): Point => {
        const [across, down] = movedBy([x, y - from70], transform);
        return [across, down + from70];
      }),
    ),
  );
}

describe('The mascot answers the finger', () => {
  test('Four touches give four answers', async () => {
    await showAt('09:00');
    const answers: ReturnType<typeof answer>[][] = [];
    for (let touch = 0; touch < 5; touch += 1) {
      await touchMascot();
      const seen = await film(ANSWERED, () => ({ ...answer(), ...water() }));
      expect(ticks()).toBe(touch + 1);
      expect(most(seen).rings).toBe(2);
      expect(seen.at(-1)).toEqual({ ...AT_ITS_PLACE, ...STILL });
      answers.push(seen);
      // The dive, its own movement and the waves go on under it.
      expect(moved('scene-mascot')).toEqual([{ translateY: 0 }, { rotate: '0deg' }]);
      expect(moving()).toEqual(ALL);
    }

    const [loop, stretch, dive, sway, again] = answers.map((seen) => ({
      down: Math.max(...seen.map(({ down }) => down)),
      up: Math.min(...seen.map(({ down }) => down)),
      left: Math.min(...seen.map(({ turned }) => turned)),
      right: Math.max(...seen.map(({ turned }) => turned)),
      wide: Math.max(...seen.map(({ wide }) => wide)),
      tall: Math.max(...seen.map(({ tall }) => tall)),
    }));
    // It turns once on itself, without leaving its place.
    expect(loop).toMatchObject({ down: 0, up: 0, wide: 1, tall: 1, right: 0 });
    expect(loop!.left).toBeLessThan(-350);
    expect(loop!.left).toBeGreaterThanOrEqual(-360);
    // It stretches, one way then the other.
    expect(stretch).toMatchObject({ down: 0, up: 0, left: 0, right: 0 });
    expect(stretch!.wide).toBeCloseTo(1.08, 1);
    expect(stretch!.tall).toBeCloseTo(1.06, 1);
    // It goes wholly under the water, 212 points down, and comes back, a little over its place.
    expect(dive!.down).toBeGreaterThan(212);
    expect(dive!.up).toBeGreaterThanOrEqual(-6);
    // It sways, both ways.
    expect(sway).toMatchObject({ down: 0, up: 0, wide: 1, tall: 1 });
    expect(sway!.right).toBeGreaterThan(7);
    expect(sway!.left).toBeLessThan(-5);
    expect(again).toEqual({ ...loop, left: expect.closeTo(loop!.left, 6) });
  });

  test.each([
    ['awake', '09:00', 'the large iPhone', PHONE, undefined],
    ['reading', '15:00', 'the large iPhone', PHONE, undefined],
    ['asleep', '23:00', 'the large iPhone', PHONE, undefined],
    ['awake', '09:00', 'the smallest one', SMALL, SMALL_WATER],
    ['reading', '15:00', 'the smallest one', SMALL, SMALL_WATER],
    ['asleep', '23:00', 'the smallest one', SMALL, SMALL_WATER],
  ] as const)(
    'The top of the scene never cuts the mascot, for its answers nor its hop: %s, at %s, on %s',
    async (pose, time, _name, held, places) => {
      // With the edge it has by night, which goes further than its ink.
      inTheme('dark');
      await hold(held);
      await showEdition({ general: stories(3) }, { now: `2026-12-16T${time}:00+01:00` });
      await layOutScene(places);
      const { height } = styleOf(drawn('mascot'));
      // It is laid from the bottom of the sky, its tail 56 points under.
      const top = Number(styleOf(drawn('scene-sky')).minHeight) + 56 - Number(height);
      expect(styleOf(drawn('scene-mascot')).bottom).toBe(-56);
      const outline = outlineOf(pose, Number(height));
      /** How far under the top of the scene its highest point is, wherever it is in its own movement. */
      const room = () => {
        const steps = [moved('scene-mascot')!, moved('scene-answer')!] as unknown as Step[][];
        return (
          top +
          Number(height) / 2 +
          Math.min(...outline.map((point) => steps.reduceRight(movedBy, point)[1]))
        );
      };

      const rooms = [room()];
      for (let touch = 0; touch < 4; touch += 1) {
        await touchMascot();
        rooms.push(...(await film(ANSWERED, room)));
      }
      expect(ticks()).toBe(4);
      await drag(400, 1_600);
      await press(today().getByRole('button', { name: DONE }));
      await scrollTo(0);
      const hop = await film(1_000, room);
      expect(Math.min(...hop)).toBeLessThan(hop.at(-1)! - 5);

      expect(Math.min(...rooms, ...hop)).toBeGreaterThanOrEqual(0);
    },
  );

  test('the second answer comes among bubbles, the last with its ring alone', async () => {
    await showAt('09:00');
    const bubbles: number[] = [];
    for (let touch = 0; touch < 4; touch += 1) {
      await touchMascot();
      bubbles.push(most(await film(ANSWERED, water)).bubbles);
    }

    expect(bubbles[1]).toBe(4);
    expect(bubbles[3]).toBe(0);
  });

  test('A touch during an answer does not cut it', async () => {
    await showAt('09:00');
    await touchMascot();
    const before = await film(400, answer);
    expect(before.at(-1)!.turned).toBeLessThan(-90);
    // The first ring has almost gone.
    await touchMascot();
    expect(ticks()).toBe(2);
    const after = await film(ANSWERED, () => ({ ...answer(), ...water() }));

    expect(most(after).rings).toBe(2);
    const loop = [...before, ...after].map(({ turned }) => turned);
    const end = loop.findIndex((turned, image) => image > 30 && turned === 0);
    // One loop, always the same way, in the time of one.
    expect(loop.slice(0, end)).toEqual(loop.slice(0, end).toSorted((a, b) => b - a));
    expect(end * 16).toBeLessThan(1_000);
    expect(loop.slice(end).every((turned) => turned === 0)).toBe(true);

    await touchMascot();
    const next = await film(ANSWERED, answer);
    expect(Math.max(...next.map(({ wide }) => wide))).toBeGreaterThan(1.05);
  });

  test('another touch does not put out the bubbles that rise', async () => {
    await showAt('09:00');
    /** How opaque each group of bubbles is. */
    const groups = () =>
      today()
        .getAllByTestId('bubbles-group', hidden)
        .map((view) => drawnStyle(view).opacity!);
    await touchMascot();
    const seen = await film(960, groups);
    // Its loop has ended, not its bubbles.
    expect(Math.max(...seen.at(-1)!)).toBeGreaterThan(0.3);
    await touchMascot();
    seen.push(...(await film(ANSWERED, groups)));

    expect(Math.max(...seen.map((image) => image.filter((opacity) => opacity > 0).length))).toBe(5);
    expect(seen.at(-1)!.every((opacity) => opacity === 0)).toBe(true);
    // Each fades by itself, from one image to the next.
    for (const [image, now] of seen.slice(1).entries()) {
      now.forEach((opacity, group) =>
        expect(Math.abs(opacity - seen[image]![group]!)).toBeLessThan(0.1),
      );
    }
  });

  test('A finger that scrolls gets no answer', async () => {
    await showAt('09:00');

    await touchDown(mascotPlace());
    await takeByScroll(mascotPlace());
    await drag(20, 50);

    const seen = await film(ANSWERED, () => ({ ...answer(), ...water() }));
    expect(new Set(seen.map((image) => JSON.stringify(image)))).toEqual(
      new Set([JSON.stringify({ ...AT_ITS_PLACE, ...STILL })]),
    );
    expect(ticks()).toBe(0);
    expect(moved('scene-mascot')).toEqual([{ translateY: 31 }, { rotate: '8.5deg' }]);
  });

  test('The mascot does not answer once it goes under', async () => {
    await showAt('09:00');
    await scrollTo(60);
    await touchMascot();
    expect(ticks()).toBe(1);
    await advance(ANSWERED);

    for (const distance of [61, 100, END]) {
      await scrollTo(distance);
      await advance(ANSWERED);
      await touchMascot();
      const seen = await film(ANSWERED, () => ({ ...answer(), ...water() }));
      expect(most(seen)).toEqual(STILL);
      expect(seen.every(({ down, turned }) => down === 0 && turned === 0)).toBe(true);
    }
    expect(ticks()).toBe(1);
  });

  test('The mascot asleep, reading or awake answers the same way', async () => {
    for (const [time, pose] of [
      ['23:00', 'asleep'],
      ['15:00', 'reading'],
      ['09:00', 'awake'],
    ] as const) {
      await showAt(time);
      const drawing = () => drawn('mascot-drawing').props.source;
      const before = drawing();
      expect(Object.values(mascotPoses[pose].images)).toContain(before);

      await touchMascot();
      const seen = await film(ANSWERED, answer);

      expect(Math.min(...seen.map(({ turned }) => turned))).toBeLessThan(-350);
      expect(answer()).toEqual(AT_ITS_PLACE);
      expect(drawing()).toBe(before);
    }
    expect(ticks()).toBe(3);
  });

  test('its place is that of the mascot over the water, wide enough for a finger, and says nothing', async () => {
    for (const time of ['09:00', '15:00', '23:00']) {
      await showAt(time);
      const { top, right, width, height } = styleOf(mascotPlace());
      const mascot = styleOf(drawn('mascot'));
      expect(right).toBeCloseTo(Number(styleOf(drawn('scene-mascot')).right));
      expect(width).toBeCloseTo(Number(mascot.width));
      // From the water, whose top is that of the view it is in: its tail is under.
      expect(height).toBe(Number(mascot.height) - 56);
      expect(Number(top)).toBe(-Number(height));
      expect(Math.min(Number(width), Number(height))).toBeGreaterThanOrEqual(44);
      // The ring opens and the bubbles rise right under it.
      const { right: across } = styleOf(drawn('bubbles'));
      expect(across).toBeCloseTo(Number(right) + Number(width) / 2);

      expect(today().queryByTestId('scene-press')).toBeNull();
      expect(mascotPlace().props).toMatchObject({
        accessible: false,
        accessibilityElementsHidden: true,
        // It has the props of a decoration, which lets every finger through.
        pointerEvents: 'auto',
      });
      expect(mascotPlace().props.accessibilityRole).toBeUndefined();
    }
  });

  test('With reduced motion a touch does nothing', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showAt('09:00');

    for (let touch = 0; touch < 4; touch += 1) {
      await touchMascot();
      const seen = await film(500, () => ({ ...answer(), ...water() }));
      expect(new Set(seen.map((image) => JSON.stringify(image)))).toEqual(
        new Set([JSON.stringify({ ...AT_ITS_PLACE, ...STILL })]),
      );
    }

    expect(ticks()).toBe(0);
  });
});

describe('The mascot leaves bubbles where it goes under', () => {
  /** Half of the 212 points it has over the water, at 0.62 of the scroll. */
  const HALF_UNDER = 171;

  test('Bubbles rise as the mascot goes under', async () => {
    await showAt('09:00');
    await scrollTo(HALF_UNDER - 5);
    expect(most(await film(500, water))).toEqual(STILL);

    await scrollTo(HALF_UNDER + 5);
    const down = await film(ANSWERED, water);
    expect(most(down)).toEqual({ rings: 2, bubbles: 4 });
    // Once: they come, then go, and what the finger does near there sets nothing off.
    expect(down.at(-1)).toEqual(STILL);
    for (const distance of [HALF_UNDER + 40, HALF_UNDER + 2, HALF_UNDER - 4, HALF_UNDER + 6]) {
      await scrollTo(distance);
      expect(most(await film(300, water))).toEqual(STILL);
    }

    await scrollTo(0);
    const up = await film(ANSWERED, water);
    expect(most(up)).toEqual({ rings: 2, bubbles: 2 });
    expect(up.at(-1)).toEqual(STILL);
    // The iPhone taps for a touch only.
    expect(ticks()).toBe(0);
  });

  test('on the smallest iPhone they come sooner, where its mascot is half under', async () => {
    await hold(SMALL);
    await showAt('09:00', {}, SMALL_WATER);
    await scrollTo(137);
    expect(most(await film(500, water))).toEqual(STILL);
    await scrollTo(142);
    expect(most(await film(500, water)).rings).toBe(2);
  });

  test('the hour that changes its pose, and its height, lets out no bubble', async () => {
    // Asleep it is 32 points shorter, and half under 26 points sooner.
    for (const [time, pose] of [
      ['21:29', 'asleep'],
      ['05:59', 'awake'],
    ] as const) {
      await showAt(time);
      await scrollTo(160);
      await advance(ANSWERED);
      const seen = await film(60_000 - ANSWERED, water);
      expect(Object.values(mascotPoses[pose].images)).toContain(
        drawn('mascot-drawing').props.source,
      );
      expect(most(seen)).toEqual(STILL);

      // The next scroll finds it where it is.
      await scrollTo(pose === 'asleep' ? 0 : 200);
      expect(most(await film(500, water))).toEqual({
        rings: 2,
        bubbles: pose === 'asleep' ? 2 : 4,
      });
    }
  });

  test('No bubbles with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showAt('09:00');

    for (const distance of [100, 200, END + 200, 200, 0]) {
      await scrollTo(distance);
      expect(most(await film(500, water))).toEqual(STILL);
    }
  });
});
