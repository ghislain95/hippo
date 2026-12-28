// What the app reads of the answer to « Terminer » (hundredth-item design D3, D6): a review always ends.
import { hundredOf } from './hundredOf';

test.each([100, 200, 2_300, 10_000])('%d is a hundred to celebrate', (hundred) => {
  expect(hundredOf({ last_review_at: '2026-12-07T02:01:00.100Z', hundred })).toBe(hundred);
});

test.each([null, undefined, 0, -100, 150, 100.5, NaN, Infinity, 1e300, '100', true, {}, [100]])(
  '%p is none',
  (hundred) => {
    expect(hundredOf({ last_review_at: '2026-12-07T02:01:00.100Z', hundred })).toBeNull();
  },
);

test.each([undefined, null, '', 'ok', 100, [], {}])('an answer that is %p has none', (answer) => {
  expect(hundredOf(answer)).toBeNull();
});
