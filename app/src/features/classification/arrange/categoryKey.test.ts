// The normalised name in TypeScript, on the cases of the server's own test (filing-sheet design
// D4): one list, read by both suites, so that the two implementations cannot drift unseen.
import cases from '../../../../../backend/internal/naming/testdata/category_keys.json';

import { categoryNameKey } from './categoryKey';

test('the cases are those of the server', () => {
  expect(cases.length).toBeGreaterThanOrEqual(23);
});

test.each(cases)('$name', ({ in: name, want }) => {
  expect(categoryNameKey(name)).toBe(want);
});
