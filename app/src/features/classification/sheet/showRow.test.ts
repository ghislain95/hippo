import { offsetToShow, type Place } from './showRow';

/** A sheet 800 points high: 60 of bar, then 130 of head, and 90 at the bottom under the button. */
const sheet: Omit<Place, 'row'> = {
  barHeight: 60,
  headHeight: 130,
  height: 800,
  covered: 90,
  contentHeight: 3000,
};

test('a row seen from the top of the list leaves it there', () => {
  // Its bottom is at 60 + 602 + 48 = 710, right above the button.
  expect(offsetToShow({ ...sheet, row: { top: 602, height: 48 } })).toBe(-60);
});

test('one further down comes a third of the way under the head', () => {
  const offset = offsetToShow({ ...sheet, row: { top: 1500, height: 48 } });

  const onScreen = 1500 - offset;
  expect(onScreen).toBeCloseTo(190 + (800 - 190 - 90) / 3);
});

test('one near the end stops the list at its end', () => {
  expect(offsetToShow({ ...sheet, row: { top: 2950, height: 48 } })).toBe(3000 - 800);
});

test('a list shorter than the sheet stays at its top', () => {
  expect(offsetToShow({ ...sheet, contentHeight: 300, row: { top: 700, height: 48 } })).toBe(-60);
});
