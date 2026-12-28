// Where a view is in the window, in a sheet or not (category-card design D11), with the heights measured on
// the simulator: a window of 874 points, a sheet of 812, and one of 802 over it.
import { Dimensions } from 'react-native';

import { frameInSheet, frameOnScreen } from './windowFrame';

type View = Parameters<typeof frameInSheet>[0];

/** A view, and the heights of those around it, from the closest. */
const view = (y: number, ...around: number[]): View => {
  const [height, ...others] = around;
  const box = { x: 16, y, width: 370, height: 54 };
  return {
    getBoundingClientRect: () => box,
    parentElement:
      height === undefined
        ? null
        : { ...view(0, ...others), getBoundingClientRect: () => ({ ...box, y: 0, height }) },
  } as unknown as View;
};

beforeEach(() => Dimensions.set({ window: { width: 402, height: 874, fontScale: 1, scale: 3 } }));

test('in a sheet, what the sheet leaves above it counts', () => {
  expect(frameInSheet(view(0, 812, 874))?.y).toBe(62);
  expect(frameInSheet(view(100, 802, 874, 874))?.y).toBe(172);
});

test('what is around it inside the sheet does not', () => {
  // A list whose content is longer than the sheet but not than the window, then one longer than both.
  expect(frameInSheet(view(100, 54, 860, 812, 812, 874))?.y).toBe(162);
  expect(frameInSheet(view(100, 54, 3000, 812, 874))?.y).toBe(162);
});

test('on a screen, it is where React Native says', () => {
  expect(frameOnScreen(view(100, 54, 860, 874))).toEqual({ x: 16, y: 100, width: 370, height: 54 });
});

test('a view without a place has none', () => {
  const none = {
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0 }),
    parentElement: null,
  } as unknown as View;
  expect([frameInSheet(none), frameOnScreen(none)]).toEqual([null, null]);
  expect([frameInSheet(null), frameOnScreen(null)]).toEqual([null, null]);
});
