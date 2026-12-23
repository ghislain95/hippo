import { positionOf, readsAgain } from './position';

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

// The same fiche, 2 200 points to scroll: a screen of 800 is less than half of it.
describe('readsAgain, the reading that counts again after a jump (RG-149)', () => {
  test.each([
    ['not moved', 1000, 1000, false],
    ['a little less than a screen down', 1000, 1799, false],
    ['a screen down', 1000, 1800, true],
    ['a screen up', 1000, 200, true],
    ['there and back', 1000, 1010, false],
    ['a screen, below the end of the template', 2100, 2900, false],
    ['from below the template to a screen above its end', 3500, 1400, true],
    ['from below the template to its end', 3500, 2200, false],
    ['a bounce above the top', 700, -300, false],
  ])('%s', (_name, from, to, expected) => {
    expect(readsAgain({ ...fiche, from, to })).toBe(expected);
  });

  test('a short fiche asks for half of what it can be scrolled', () => {
    const short = { insetTop: 116, viewport: 675, templateBottom: 1275 };
    expect(readsAgain({ ...short, from: 600 - 116, to: 301 - 116 })).toBe(false);
    expect(readsAgain({ ...short, from: 600 - 116, to: 300 - 116 })).toBe(true);
  });

  test('a fiche whose end shows without scrolling is not read by a scroll', () => {
    const whole = { insetTop: 0, viewport: 800, templateBottom: 700 };
    expect(readsAgain({ ...whole, from: 0, to: 900 })).toBe(false);
  });
});
