import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, View } from 'react-native';

import { blend } from '@/testing/blend';

import manifest from '../../../art/manifest.json';
import { CATEGORY_PALETTE } from '../categoryPalette';
import { categoryFill, contrast } from '../colour';
import { GLIDE } from '../motion/held';
import tokens from '../theme/tokens.json';

import { InkPattern } from './InkPattern';
import { categoryPattern, PATTERN, patternOf } from './patternOf';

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
      .map((id) => patternOf(id))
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
        if (scale === 1) {
          // On a card of the review, its curves slide sideways under a finger (`held.ts`).
          const card = wide - 4 * tokens.spacing.lg;
          expect(Math.max(left, -right) + GLIDE.most).toBeLessThanOrEqual(-card / 2 + ROUNDING);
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

  test('the patterns of the items are those they have always had', () => {
    expect(patternOf('01JB8Z6Q4M1X2Y3Z4A00000000')).toEqual({
      drawing: 3,
      turn: 1,
      centre: { x: 343, y: 227 },
    });
    expect(patternOf('01JB8Z6Q4M1X2Y3Z4A00000001')).toEqual({
      drawing: 0,
      turn: 0,
      centre: { x: 410, y: 324 },
    });
    expect(patternOf('01JB8Z6Q4M1X2Y3Z4A0000001Z')).toEqual({
      drawing: 1,
      turn: 2,
      centre: { x: 265, y: 178 },
    });
  });
});

/** The identifiers of a user's categories, small whole numbers given by the server. */
const categoryIds = Array.from({ length: 400 }, (_, index) => index + 1);
/** On a tile, then on the header of a page. */
const [TILE, HEADER] = [1, 1.35];
/**
 * The frames of a category, with the scale of each: the highest tile (six lines of name) with the 24
 * points its curves may glide by on either side, and the header of a page, under its title.
 */
const categoryFramesOn = (width: number) => [
  { place: 'highest tile', scale: TILE, width: (width - 44) / 2, height: 276 + 2 * 24 },
  { place: 'tile as wide as the shelves', scale: TILE, width: width - 32, height: 276 + 2 * 24 },
  { place: 'header', scale: HEADER, width, height: 540 },
];

describe('A category keeps its own ink pattern', () => {
  const showCategories = async (which: number[], scale: number) => {
    await render(
      <>
        {which.map((id) => (
          <View key={id}>
            <InkPattern {...categoryPattern(id)} on="#1C232B" scale={scale} />
          </View>
        ))}
      </>,
    );
    return drawings();
  };

  test('A category has the same pattern on its tile and on its page', async () => {
    const some = categoryIds.slice(0, 40);
    const onTile = await showCategories(some, TILE);
    await screen.unmount();
    const onPage = await showCategories(some, HEADER);

    onTile.forEach(({ source, style }, index) => {
      const page = onPage[index];
      expect(page?.source).toEqual(source);
      expect(page?.style.transform).toEqual(style.transform);
      // Around the same point of the drawing, larger on the page.
      for (const length of ['width', 'height', 'marginLeft', 'marginTop']) {
        expect(page?.style[length]).toBeCloseTo(Number(style[length]) * HEADER);
      }
    });
    // And two categories do not share theirs, nor does an item that would have the same identifier.
    const looks = onTile.map((drawn) => JSON.stringify(drawn));
    expect(new Set(looks).size).toBe(some.length);
    expect(patternOf('1')).not.toEqual(patternOf(categoryPattern(1).id));
  });

  test('The curves take nothing from the texts', async () => {
    // The palette, then colours outside it, darkened or not. Only one darker than the ink itself
    // would lose, from 21:1 to 19:1 on black.
    const outside = ['#3A5BC7', '#C2571A', '#FFFFFF', '#FFFF00'];
    for (const colour of [...CATEGORY_PALETTE.map(({ stored }) => stored), ...outside]) {
      const { fill, on, curves } = categoryFill(colour);
      await render(<InkPattern {...categoryPattern(1)} on={curves} scale={TILE} />);
      const [drawn] = drawings();
      const curve = blend(String(drawn?.style.tintColor), fill, Number(drawn?.style.opacity));

      expect(contrast(on, curve)).toBeGreaterThan(contrast(on, fill));
      await screen.unmount();
    }
  });

  test('The pattern of a category fills its frame', async () => {
    for (const wide of [320, ...widths]) {
      await onScreen(wide);
      for (const scale of [TILE, HEADER]) {
        const seen = await showCategories(categoryIds, scale);
        const frames = categoryFramesOn(wide).filter((frame) => frame.scale === scale);
        for (const { style } of seen) {
          const [left, top] = [Number(style.marginLeft), Number(style.marginTop)];
          const [right, bottom] = [left + Number(style.width), top + Number(style.height)];
          for (const { width, height } of frames) {
            expect(Math.max(left, -right)).toBeLessThanOrEqual(-width / 2 + ROUNDING);
            expect(Math.max(top, -bottom)).toBeLessThanOrEqual(-height / 2 + ROUNDING);
          }
        }
        await screen.unmount();
      }
    }
  });

  test('a glide moves the curves inside their frame, which stays', async () => {
    const glide = { transform: [{ translateY: 24 }] };
    await render(<InkPattern {...categoryPattern(1)} on="#1C232B" scale={TILE} glide={glide} />);

    const frame = screen.getByTestId('ink-pattern', hidden);
    expect(StyleSheet.flatten(frame.props.style).transform).toBeUndefined();
    const [drawn] = drawings();
    const [still] = await screen.unmount().then(() => showCategories([1], TILE));
    // The curves keep the way they are turned: the glide is that of the sheet that bears them.
    expect(drawn?.style).toEqual(still?.style);
    await screen.unmount();
    await render(<InkPattern {...categoryPattern(1)} on="#1C232B" scale={TILE} glide={glide} />);
    const [gliding] = screen
      .getByTestId('ink-pattern', hidden)
      .queryAll((node) => StyleSheet.flatten(node.props.style)?.transform !== undefined);
    expect(StyleSheet.flatten(gliding?.props.style)).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      ...glide,
    });
  });
});
