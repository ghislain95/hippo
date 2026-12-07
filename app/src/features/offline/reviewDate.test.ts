import { lastPage } from '@/features/offline/__fixtures__/builders';
import { reviewDateOf } from '@/features/offline/apply';

describe('reviewDateOf', () => {
  const page = (content: Parameters<typeof lastPage>[0]) => lastPage(content, 'T1');
  const ms = (date: string) => Date.parse(date);

  test.each([
    ['the member absent', page({ withoutReviewDate: true }), { known: false }],
    ['null', page({ lastReviewAt: null }), { known: true, ms: null }],
    ['garbage', page({ lastReviewAt: 'garbage' }), { known: false }],
    [
      'a date with .1',
      page({ lastReviewAt: '2026-12-07T02:01:00.1Z' }),
      { known: true, ms: ms('2026-12-07T02:01:00.100Z') },
    ],
    [
      'a date with .100',
      page({ lastReviewAt: '2026-12-07T02:01:00.100Z' }),
      { known: true, ms: ms('2026-12-07T02:01:00.1Z') },
    ],
    [
      'an offset',
      page({ lastReviewAt: '2026-12-07T03:01:00+01:00' }),
      { known: true, ms: ms('2026-12-07T02:01:00Z') },
    ],
  ])('%s', (_name, given, expected) => {
    expect(reviewDateOf(given)).toEqual(expected);
  });

  test('a value that is not a string is unknown', () => {
    // A server out of the contract: its type cannot say so, hence the double cast.
    const given = { ...page({}), last_review_at: 42 as unknown as string };
    expect(reviewDateOf(given)).toEqual({ known: false });
  });
});
