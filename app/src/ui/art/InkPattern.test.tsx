import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, View } from 'react-native';

import manifest from '../../../art/manifest.json';

import { InkPattern } from './InkPattern';
import { PATTERN, patternOf } from './patternOf';

const hidden = { includeHiddenElements: true };
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Items captured one after the other: ids of the server, which differ by their end only. */
const ids = (count: number) =>
  Array.from(
    { length: count },
    (_, n) => `01JB8Z6Q4M1X2Y3Z4A000000${CROCKFORD[n >> 5]}${CROCKFORD[n % 32]}`,
  );

/** The widths of the iPhones, the last two folded and unfolded. */
const widths = [375, 440, 466, 669];
/** The frames that hold a pattern, with the scale of each. */
const framesOn = (width: number) => [
  { place: 'row', scale: 0.5, width: 44, height: 44 },
  { place: 'card', scale: 0.5, width: 64, height: 64 },
  { place: 'review', scale: 1, width: width - 32, height: (width - 32) / 2 },
  { place: 'review without cover', scale: 1, width: width - 32, height: (width - 32) / 4 },
  { place: 'fiche', scale: 1, width, height: (width * 9) / 16 },
  { place: 'fiche without cover', scale: 1, width, height: (width * 2) / 5 },
];

/** Of the sizes calculated, in points: nothing an eye or a screen can tell. */
const ROUNDING = 0.001;

const window = Dimensions.get('window');
const onScreen = (width: number) =>
  act(async () => Dimensions.set({ window: { ...window, width } }));

beforeEach(() => onScreen(393));

afterEach(() => onScreen(window.width));

type Drawn = { source: unknown; style: Record<string, unknown> };

/** The drawings on screen, in order. */
const drawings = (): Drawn[] =>
  screen.getAllByTestId('ink-pattern-image', hidden).map(({ props }) => ({
    source: props.source,
    style: StyleSheet.flatten(props.style),
  }));

async function show(names: string[], scale = 1) {
  await render(
    <>
      {names.map((id) => (
        <View key={id}>
          <InkPattern id={id} on="#FFFFFF" scale={scale} />
        </View>
      ))}
    </>,
  );
  return drawings();
}

describe('An item keeps its own ink pattern', () => {
  test('Items side by side do not look alike', async () => {
    const seen = await show(ids(40));

    const looks = seen.map(({ source, style }) =>
      JSON.stringify([source, style.marginLeft, style.marginTop, style.transform]),
    );
    expect(new Set(looks).size).toBe(40);
    // Neither one drawing nor one corner of it: the four are used, over a good part of each.
    expect(new Set(seen.map(({ source }) => JSON.stringify(source))).size).toBe(4);
    const places = ids(40).map((id) => patternOf(id).centre);
    for (const [axis, width] of [
      ['x', 200],
      ['y', 232],
    ] as const) {
      const along = places.map((centre) => centre[axis]);
      expect(Math.max(...along) - Math.min(...along)).toBeGreaterThan(width * 0.8);
    }
    // And two that follow each other are never the same drawing, turned the same way, a few points
    // apart.
    ids(40)
      .map(patternOf)
      .forEach((pattern, index, all) => {
        const before = all[index - 1];
        if (before?.drawing === pattern.drawing && before.turn === pattern.turn) {
          const apart = Math.hypot(
            before.centre.x - pattern.centre.x,
            before.centre.y - pattern.centre.y,
          );
          expect(apart).toBeGreaterThan(20);
        }
      });
  });

  test('A pattern fills its frame', async () => {
    for (const [wide, scale] of widths.flatMap((width) => [
      [width, 0.5] as const,
      [width, 1] as const,
    ])) {
      await onScreen(wide);
      const seen = await show(ids(400), scale);
      const frames = framesOn(wide).filter((frame) => frame.scale === scale);
      for (const { style } of seen) {
        // From the middle of the frame, whatever its size.
        expect(style).toMatchObject({ position: 'absolute', left: '50%', top: '50%' });
        const [left, top] = [Number(style.marginLeft), Number(style.marginTop)];
        const [right, bottom] = [left + Number(style.width), top + Number(style.height)];
        for (const { width, height } of frames) {
          expect(Math.max(left, -right)).toBeLessThanOrEqual(-width / 2 + ROUNDING);
          expect(Math.max(top, -bottom)).toBeLessThanOrEqual(-height / 2 + ROUNDING);
        }
      }
      await screen.unmount();
    }
    // And it is cut at the edges of the frame, which it fills.
    await show(ids(1));
    expect(StyleSheet.flatten(screen.getByTestId('ink-pattern', hidden).props.style)).toMatchObject(
      { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
    );
  });

  test('a pattern grows only on a screen wider than its drawing is made for', async () => {
    const sizes: number[] = [];
    for (const width of widths) {
      await onScreen(width);
      const [drawn] = await show(ids(1));
      sizes.push(Number(drawn?.style.width));
      await screen.unmount();
    }

    expect(sizes.slice(0, 2)).toEqual([640, 640]);
    expect(sizes[2]).toBeCloseTo((640 * 466) / 440);
    expect(sizes[3]).toBeCloseTo((640 * 669) / 440);
  });

  test('a drawing is turned as its item says, in four ways', async () => {
    const seen = await show(ids(40));

    const ways = seen.map(({ style }) => JSON.stringify(style.transform));
    const turns = ids(40).map((id) => patternOf(id).turn);
    expect(new Set(ways).size).toBe(4);
    // One way for each turn, whatever the drawing.
    expect(new Set(ways.map((way, index) => `${turns[index]} ${way}`)).size).toBe(4);
  });

  test('a pattern is the same one, twice as small, where the frame is small', async () => {
    const [large] = await show(ids(1), 1);
    await screen.unmount();
    const [small] = await show(ids(1), 0.5);

    expect(small?.source).toEqual(large?.source);
    expect(small?.style.transform).toEqual(large?.style.transform);
    for (const length of ['width', 'height', 'marginLeft', 'marginTop']) {
      expect(small?.style[length]).toBe(Number(large?.style[length]) / 2);
    }
  });

  test('its curves are drawn lightly in the colour written on the surface', async () => {
    const [drawn] = await show(ids(1));

    expect(drawn?.style).toMatchObject({ tintColor: '#FFFFFF', opacity: 0.34 });
    expect(screen.queryByTestId('ink-pattern')).toBeNull();
    expect(screen.getByTestId('ink-pattern', hidden)).toHaveProp('pointerEvents', 'none');
  });

  test('a drawing has the proportions it is shown at', () => {
    const { width, height } = manifest.images['art/pattern-1.png'];

    expect(width / height).toBe(PATTERN.width / PATTERN.height);
  });
});
