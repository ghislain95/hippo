import { anItem } from '@/features/offline/__fixtures__/builders';
import { setUp, syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import { reviewEntries } from '@/features/offline/queries';
import { asSummary } from '@/testing/review';

afterEach(tearDown);

describe('the items of a review, with the dates the copy has of them', () => {
  test('the analysis and the last change are those of the server, null for an item it lacks', async () => {
    const h = await setUp();
    const analysed = anItem({
      analyzed_at: '2026-12-07T02:00:00Z',
      updated_at: '2026-12-07T02:05:00Z',
    });
    const never = anItem({ analyzed_at: null, updated_at: '2026-12-07T03:00:00Z' });
    const late = anItem();
    await syncLast(h, { items: [analysed, never] }, 'T1');

    const entries = await reviewEntries(h.db, [analysed, late, never].map(asSummary));

    expect(entries.map(({ copied }) => copied)).toEqual([
      {
        analyzedMs: Date.parse('2026-12-07T02:00:00Z'),
        updatedMs: Date.parse('2026-12-07T02:05:00Z'),
      },
      null,
      { analyzedMs: null, updatedMs: Date.parse('2026-12-07T03:00:00Z') },
    ]);
  });
});
