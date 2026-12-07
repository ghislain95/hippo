import { positionOf } from './position';

// A template ending 3 000 points down, in a visible area of 800: the end shows at 2 200.
const fiche = { insetTop: 0, viewport: 800, templateBottom: 3000 };

describe('positionOf, the reading position on the template only (design D12)', () => {
  test.each([
    ['the top', 0, 0],
    ['the middle', 1100, 0.5],
    ['the end of the template', 2200, 1],
    ['beyond the end of the template', 3200, 1],
    ['a bounce above the top', -60, 0],
  ])('%s', (_name, offsetY, value) => {
    expect(positionOf({ ...fiche, offsetY })).toEqual({ value, short: false });
  });

  test('a template whose end shows without scrolling is short, at 0 while shown', () => {
    expect(positionOf({ offsetY: 0, insetTop: 0, viewport: 800, templateBottom: 800 })).toEqual({
      value: 0,
      short: true,
    });
    expect(positionOf({ offsetY: 0, insetTop: 0, viewport: 800, templateBottom: 500 })).toEqual({
      value: 0,
      short: true,
    });
  });

  test('the top inset counts: at rest under the bar, the offset is minus the inset', () => {
    const under = { insetTop: 100, viewport: 700, templateBottom: 2900 };
    expect(positionOf({ ...under, offsetY: -100 })).toEqual({ value: 0, short: false });
    expect(positionOf({ ...under, offsetY: 1000 })).toEqual({ value: 0.5, short: false });
    expect(positionOf({ ...under, offsetY: 2100 })).toEqual({ value: 1, short: false });
  });
});
