import {
  aCategory,
  aContentType,
  anItem,
  lastPage,
  middlePage,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncPages, tearDown, type Harness } from '@/features/offline/__fixtures__/harness';
import { storedReviewDate } from '@/features/offline/apply';
import { listItems, reviewCounts } from '@/features/offline/queries';

afterEach(tearDown);

const at = (time: string) => `2026-12-07T${time}:00Z`;
const known = (date: string | null) => ({
  known: true,
  ms: date === null ? null : Date.parse(date),
});

/** A copy synced once with `content`, token T1. */
async function copyWith(content: PageContent): Promise<Harness> {
  const h = await setUp();
  await syncPages(h, lastPage(content, 'T1'));
  return h;
}

describe("The copy keeps each item's analysis date", () => {
  test('An analysed item keeps its analysis date', async () => {
    const h = await setUp();
    await syncPages(
      h,
      lastPage(
        {
          items: [anItem({ analyzed_at: '2026-12-07T02:00:00.5Z' }), anItem({ analyzed_at: null })],
          lastReviewAt: '2026-12-07T02:00:00Z',
        },
        'T1',
      ),
    );

    expect((await reviewCounts(h.db))?.items).toBe(1);
  });

  test('A reanalysis replaces the analysis date', async () => {
    const item = anItem({ analyzed_at: at('01:00') });
    const h = await copyWith({ items: [item], lastReviewAt: at('02:00') });
    expect((await reviewCounts(h.db))?.items).toBe(0);

    await syncPages(
      h,
      lastPage({ items: [{ ...item, analyzed_at: at('03:00') }], lastReviewAt: at('02:00') }, 'T2'),
    );

    expect(h.server.requests.at(-1)?.syncToken).toBe('T1');
    expect((await reviewCounts(h.db))?.items).toBe(1);
  });

  test('A full sync keeps the analysis dates it brings', async () => {
    const h = await copyWith({ items: [anItem()], lastReviewAt: at('02:00') });
    h.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [anItem({ analyzed_at: at('03:00') })] }, 'C1')),
      answers.page(
        lastPage(
          { items: [anItem({ analyzed_at: at('04:00') })], lastReviewAt: at('02:00') },
          'T2',
        ),
      ),
    );
    await h.engine.sync();

    expect(h.server.requests.at(-1)?.cursor).toBe('C1');
    expect((await reviewCounts(h.db))?.items).toBe(2);
  });
});

describe('The copy keeps the review date of the last page, replaced and never maximised', () => {
  test('The review date of the last page is kept', async () => {
    const h = await setUp();
    await syncPages(
      h,
      middlePage({ lastReviewAt: at('01:00') }, 'C1'),
      lastPage({ lastReviewAt: at('02:00') }, 'T1'),
    );

    expect(await storedReviewDate(h.db)).toEqual(known(at('02:00')));
  });

  test('An earlier review date replaces a later one', async () => {
    const h = await copyWith({ lastReviewAt: at('02:00') });

    await syncPages(h, lastPage({ lastReviewAt: at('01:00') }, 'T2'));

    expect(await storedReviewDate(h.db)).toEqual(known(at('01:00')));
  });

  test('A null review date replaces a date', async () => {
    const h = await copyWith({ lastReviewAt: at('02:00') });

    await syncPages(h, lastPage({ lastReviewAt: null }, 'T2'));

    expect(await storedReviewDate(h.db)).toEqual(known(null));
  });

  test('A page without review date leaves it unknown', async () => {
    const h = await copyWith({ lastReviewAt: at('02:00') });

    await syncPages(h, lastPage({ withoutReviewDate: true }, 'T2'));

    expect(h.engine.getState().kind).toBe('upToDate');
    expect(await storedReviewDate(h.db)).toEqual({ known: false });
  });

  test('An unreadable review date leaves it unknown', async () => {
    const h = await setUp();
    const item = anItem({ analyzed_at: at('02:00') });

    await syncPages(h, lastPage({ items: [item], lastReviewAt: 'garbage' }, 'T1'));

    expect(h.engine.getState().kind).toBe('upToDate');
    expect((await listItems(h.db)).map((entry) => entry.summary.id)).toEqual([item.id]);
    expect(await storedReviewDate(h.db)).toEqual({ known: false });
  });

  test('A sync cut before its last page keeps the review date', async () => {
    const h = await copyWith({ lastReviewAt: at('02:00') });
    h.server.answer(
      answers.page(middlePage({ lastReviewAt: at('03:00') }, 'C1')),
      answers.noAnswer(),
    );

    await h.engine.sync();

    expect(h.engine.getState().kind).toBe('offline');
    expect(await storedReviewDate(h.db)).toEqual(known(at('02:00')));
  });
});

describe('The copy counts what the review block shows', () => {
  test('Items analysed after the review date are counted with the proposals', async () => {
    const h = await copyWith({
      items: [
        anItem({ analyzed_at: '2026-12-07T01:59:00Z' }),
        anItem({ analyzed_at: at('02:00') }),
        anItem({ analyzed_at: '2026-12-07T02:01:00Z' }),
      ],
      categories: [
        aCategory(1, 'Infra & DevOps'),
        aCategory(2, 'Kubernetes', { parent_id: 1, status: 'proposed' }),
        aCategory(3, 'Jardin', { status: 'proposed' }),
      ],
      contentTypes: [
        aContentType('tutorial', 'Tuto'),
        aContentType('video_guide', 'Guide vidéo', { status: 'proposed' }),
      ],
      lastReviewAt: at('02:00'),
    });

    expect(await reviewCounts(h.db)).toEqual({ items: 1, categories: 2, types: 1 });
  });

  test('Dates written differently are the same instant', async () => {
    const h = await copyWith({
      items: [
        anItem({ analyzed_at: '2026-12-07T02:01:00.100Z' }),
        anItem({ analyzed_at: '2026-12-07T02:01:00.101Z' }),
      ],
      lastReviewAt: '2026-12-07T02:01:00.1Z',
    });

    expect((await reviewCounts(h.db))?.items).toBe(1);
  });

  test('A deleted item no longer counts', async () => {
    const item = anItem({ analyzed_at: at('03:00') });
    const h = await copyWith({ items: [item], lastReviewAt: at('02:00') });
    expect((await reviewCounts(h.db))?.items).toBe(1);

    await syncPages(h, lastPage({ deletedItems: [item.id], lastReviewAt: at('02:00') }, 'T2'));

    expect((await reviewCounts(h.db))?.items).toBe(0);
  });

  test('An unknown review date gives no counts', async () => {
    const h = await copyWith({
      items: [anItem({ analyzed_at: at('03:00') })],
      withoutReviewDate: true,
    });

    expect(await reviewCounts(h.db)).toBeNull();
  });
});

describe('The engine tells when the review date changed', () => {
  test('an empty incremental page with another review date notifies', async () => {
    const h = await copyWith({ lastReviewAt: at('02:00') });
    const applied = jest.fn();
    h.engine.onApplied(applied);

    await syncPages(h, lastPage({ lastReviewAt: at('02:00') }, 'T2'));
    expect(applied).not.toHaveBeenCalled();
    await syncPages(h, lastPage({ lastReviewAt: at('03:00') }, 'T3'));
    expect(applied).toHaveBeenCalledTimes(1);
  });
});
