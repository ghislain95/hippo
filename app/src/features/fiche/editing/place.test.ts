import {
  aboveKeyboard,
  besideOf,
  cardTopOf,
  frameIn,
  nearScreen,
  firstOnScreen,
  type Frame,
} from './place';

const at = (x: number, y: number, width = 361, height = 41) => ({
  getBoundingClientRect: () => ({ x, y, width, height }) as DOMRect,
});

test('a passage is placed from the corner of its page', () => {
  expect(frameIn(at(10, 20), at(26, 340))).toEqual({ x: 16, y: 320, width: 361, height: 41 });
  expect(frameIn(null, at(0, 0))).toBeNull();
  expect(frameIn(at(0, 0), null)).toBeNull();
});

test('one far from the screen leaves from right beside it', () => {
  const frame = { x: 16, y: 0, width: 361, height: 41 };
  expect(nearScreen({ ...frame, y: -3_000 }, 874).y).toBe(-101);
  expect(nearScreen({ ...frame, y: 3_000 }, 874).y).toBe(934);
  expect(nearScreen({ ...frame, y: 320 }, 874).y).toBe(320);
});

test.each([
  ['stays where it is', 300, 60, 300],
  ['comes down from the top', 40, 60, 124],
  ['goes up from the bottom', 500, 60, 420],
  ['starts at the top when it is too high for the room', 300, 700, 124],
])('a card %s', (_what, y, height, expected) => {
  expect(cardTopOf(y, height, 124, 480)).toBe(expected);
});

test('a bar goes up only for a keyboard that covers it', () => {
  expect(aboveKeyboard(0, 34, 8)).toBe(0);
  expect(aboveKeyboard(336, 34, 8)).toBe(310);
});

test.each([
  ['under the card, all of it there', 300, 340, 'under', 350, 450],
  ['above it, for want of room under it', 600, 740, 'above', 590, 490],
  ['under it, scrolled, where there is more room', 330, 540, 'under', 550, 250],
  ['above it, scrolled, where there is more room', 460, 600, 'above', 450, 350],
  ['over its bottom, when it leaves no room', 150, 760, 'above', 800, 700],
])('what goes with a card is %s', (_what, top, bottom, side, from, most) => {
  const room = { top: 100, bottom: 800 };
  expect(besideOf({ top, bottom }, room, 10, { least: 120, whole: 400 })).toEqual({
    side,
    from,
    most,
  });
});

describe('firstOnScreen, the passage the menu lifts', () => {
  const room = { top: 100, bottom: 700 };
  const at = (y: number, height = 40): Frame => ({ x: 16, y, width: 361, height });

  test.each([
    ['the highest that starts on it, whatever the order', [at(500), at(-20), at(180)], 2],
    ['not one half under the bar while another starts under it', [at(80), at(130)], 1],
    ['one that crosses all of it', [at(-900, 60), at(-300, 1_400), at(1_200)], 1],
    ['the nearest, above or below', [at(-900), at(20), at(2_000)], 1],
    ['one not drawn is none', [null, at(200)], 1],
  ])('%s', (_what, frames, expected) => {
    expect(firstOnScreen(frames, room)).toBe(expected);
  });

  test('none on a fiche without any', () => {
    expect(firstOnScreen([], room)).toBeNull();
  });
});
