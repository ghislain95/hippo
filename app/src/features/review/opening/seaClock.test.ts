// How long each phase of the sea lasts (rising-sea design D3), computed.
import { COVERS_MS, FALLS_MS, risesFor } from './seaClock';

test('the sea covers the screen in less than half a second, whatever its size', () => {
  const rises = (
    [
      [375, 667],
      [402, 874],
      [440, 956],
      [1_024, 1_366],
    ] as const
  ).map(([width, height]) => risesFor({ width, height }));

  expect(rises).toEqual([346, 377, 387, 331]);
  expect(Math.max(...rises)).toBeLessThan(500);
});

test('all of it is over in less than a second and a half', () => {
  expect([COVERS_MS, FALLS_MS]).toEqual([260, 700]);
  expect(risesFor({ width: 440, height: 956 }) + COVERS_MS + FALLS_MS).toBeLessThan(1_350);
});
