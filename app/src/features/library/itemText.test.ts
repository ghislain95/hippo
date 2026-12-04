import { minutesLeft, percentRead } from './itemText';

test.each([
  [11, 0.45, 7],
  [20, 0.7, 6],
  [10, 0.4, 6],
  [4, 0.999, 1],
  [4, 1, 1],
  [0, 0, 1],
  [null, 0.5, null],
])('%p minutes read at %p leave %p', (reading_minutes, read_progress, expected) => {
  expect(minutesLeft({ reading_minutes, read_progress })).toBe(expected);
});

test.each([
  [0.45, 45],
  [0.004, 0],
  [1.2, 100],
  [-1, 0],
])('a progress of %p is %p %', (read_progress, expected) => {
  expect(percentRead({ read_progress })).toBe(expected);
});
