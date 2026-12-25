import { passageOf, sceneSizes, stripSizes } from './sceneSizes';

test('The drawing is measured on each iPhone', () => {
  // 375 × 667, 393 × 852 and 440 × 956 points.
  const windows = [{ height: 667 }, { height: 852 }, { height: 956 }];

  expect(windows.map((window) => sceneSizes(window, false, 'awake').air)).toEqual([180, 219, 219]);
  expect(windows.map((window) => sceneSizes(window, true, 'awake').air)).toEqual([127, 127, 127]);
  // Shorter than any iPhone: an iPhone on its side.
  expect(sceneSizes({ height: 393 }, false, 'awake').air).toBe(177);
});

test('the mascot has its tail in the water, and is never drawn larger than its image', () => {
  for (let height = 300; height < 1200; height += 7) {
    for (const large of [false, true]) {
      for (const pose of ['awake', 'reading', 'asleep'] as const) {
        const { air, mascot, underDate } = sceneSizes({ height }, large, pose);
        // Asleep, it is wider: it lies under the date rather than beside it.
        const beside = pose !== 'asleep' && !large;
        expect(underDate).toBe(!beside);
        // Its tail is 56 points deep, and there are 7 over it for its movements.
        expect(mascot - air).toBe(pose === 'asleep' && !large ? 17 : 49);
        expect(mascot).toBeLessThanOrEqual(268);
      }
    }
  }
});

test('the room over the mascot changes the size of nothing that is drawn', () => {
  for (const [height, large, mascot, unit] of [
    [667, false, 229, 173 / 212],
    [874, false, 268, 1],
    [874, true, 176, 120 / 212],
  ] as const) {
    expect(sceneSizes({ height }, large, 'awake')).toMatchObject({ mascot, unit });
  }
});

describe('the scene gives way to the strip', () => {
  const [bar, sizes] = [116, stripSizes({ width: 402 }, 116)];

  test('the strip covers the native bar, and its line hangs under it', () => {
    // Its water goes down to the bottom of the bar: the line begins above.
    expect(sizes.top).toBeLessThan(bar);
    // The highest crest of the ink line, in the first third of its drawing, is under the bar.
    expect(sizes.top + sizes.line * 0.31).toBeGreaterThan(bar);
    expect(sizes.line).toBeCloseTo(47.5, 1);
    expect(stripSizes({ width: 402 }, 0).top).toBe(0);
  });

  test('its edge comes where the scene ends, its water once the waves have passed the bar', () => {
    const { water, edge } = passageOf({ top: 212, end: 432 }, bar, sizes);

    expect(bar + 432 - edge).toBeCloseTo(sizes.top + sizes.line);
    // The hollows of the front wave are then at the bottom of the bar: under it, all is water.
    expect(water).toBe(212 + 12);
    expect(passageOf({ top: 212, end: 432 }, bar, stripSizes({ width: 880 }, bar)).water).toBe(
      212 + 24,
    );
    expect(water).toBeLessThan(edge);
  });

  test('a scene whose water is less tall than the edge gives way at once', () => {
    const { water, edge } = passageOf({ top: 212, end: 250 }, bar, sizes);

    expect(water).toBe(edge);
  });
});
