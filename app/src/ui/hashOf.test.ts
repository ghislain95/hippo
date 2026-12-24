import { hashOf } from './hashOf';

test('the same text always gives the same number, on every iPhone', () => {
  // Pinned: another hash would change the pattern of every item, and what comes back up today.
  expect(['', 'a', '01JB8Z6Q4M1X2Y3Z4A00000001', '01JB8Z6Q4M1X2Y3Z4A00000002'].map(hashOf)).toEqual(
    [2872998923, 444641715, 2268112768, 4118526143],
  );
});
