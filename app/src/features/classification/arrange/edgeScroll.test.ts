import { edgeSpeed } from './edgeScroll';

/** What iOS shows of the list: from 100 to 800. */
const speedAt = (y: number) => edgeSpeed(y, { top: 100, bottom: 800 });

test.each([
  ['the middle of the list stays still', 400, 0],
  ['just out of the top zone', 170, 0],
  ['just out of the bottom zone', 730, 0],
  ['half way into the top zone', 135, -600],
  ['half way into the bottom zone', 765, 600],
  ['the very top', 100, -900],
  ['the very bottom', 800, 900],
  ['under the header: no faster', 20, -900],
  ['below the screen: no faster', 900, 900],
])('%s', (_name, y, speed) => {
  expect(speedAt(y)).toBeCloseTo(speed);
});

test('it starts at 300 points a second', () => {
  expect(speedAt(169.99)).toBeCloseTo(-300, 0);
  expect(speedAt(730.01)).toBeCloseTo(300, 0);
});
