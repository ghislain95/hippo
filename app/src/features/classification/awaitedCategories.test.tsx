// A category just created, from the answer of the server to the sync that brings it (category-card design
// D10), read from a copy as slow as that of an iPhone.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncPages, tearDown } from '@/features/offline/__fixtures__/harness';
import { listCategories } from '@/features/offline/queries';
import { SyncContext } from '@/features/offline/useSyncState';
import { writeAnswers } from '@/testing/fakeWrites';
import { actionsOf, menuDisabledLabelled, settle } from '@/testing/renderApp';

import { openNew, pressAction, type } from './__fixtures__/categoryCard';
import { row, showShelves } from './__fixtures__/shelves';
import { useAwaitCategory, useAwaitedCategories } from './awaitedCategories';

/** How long one reading of the categories takes (ms). */
const mockReading = { lasts: 0 };
jest.mock('@/features/offline/queries', () => {
  const queries = jest.requireActual<typeof import('@/features/offline/queries')>(
    '@/features/offline/queries',
  );
  return {
    ...queries,
    listCategories: async (...asked: Parameters<typeof queries.listCategories>) => {
      const read = await queries.listCategories(...asked);
      if (mockReading.lasts > 0) {
        await new Promise((done) => setTimeout(done, mockReading.lasts));
      }
      return read;
    },
  };
});

afterEach(async () => {
  mockReading.lasts = 0;
  await tearDown();
});

test.each([0, 40, 120])(
  'the sync that brings it neither takes it away nor mounts anything of it, read in %i ms',
  async (lasts) => {
    await setPhone(402);
    const app = await showShelves({ content: { categories: [aCategory(2, 'Cuisine')] } });
    const sync = app.server.hold();
    app.server.answer(sync.answer);
    const jardin = aCategory(12, 'Jardin');
    app.writes.answer(writeAnswers.created(jardin));
    await openNew();
    await type('Nom', 'Jardin');
    await pressAction();
    const tile = row('Jardin');
    const menu = actionsOf(tile);

    mockReading.lasts = lasts;
    sync.release(answers.page(lastPage({ categories: [jardin] }, 'T3')));
    // Two readings start: at the change of the copy, and once the sync has ended.
    for (let ms = 0; ms < 600; ms += 5) {
      await act(async () => jest.advanceTimersByTimeAsync(5));
      expect(row('Jardin')).toBe(tile);
      expect(actionsOf(tile)).toEqual(menu);
    }

    await settle();
    expect(menuDisabledLabelled('Jardin')).toEqual([]);
  },
);

/** What a screen draws that has not been told yet of the last reading of the copy. */
async function drawnLate() {
  const h = await setUp();
  await syncPages(h, lastPage({ categories: [aCategory(2, 'Cuisine')] }, 'T2'));
  const read = await listCategories(h.db);
  const queryClient = new QueryClient();
  const { result } = await renderHook(
    () => ({ wait: useAwaitCategory(), ...useAwaitedCategories(read) }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          <SyncContext.Provider value={h.engine}>{children}</SyncContext.Provider>
        </QueryClientProvider>
      ),
    },
  );
  const waits = async (created: ReturnType<typeof aCategory>) => {
    await act(async () => result.current.wait(created));
    await settle();
  };
  await waits(aCategory(12, 'Jardin'));
  return {
    waits,
    names: () => result.current.tree.map(({ name }) => name),
    syncs: async (content: Parameters<typeof lastPage>[0], token: string) => {
      await act(() => syncPages(h, lastPage(content, token)));
      await settle();
    },
  };
}

describe('told late of what the copy holds, a screen', () => {
  // Seen on the simulator: 50 ms without the tile.
  test('keeps the category once the copy has it, and until it is deleted', async () => {
    const screen = await drawnLate();
    expect(screen.names()).toEqual(['Cuisine', 'Jardin']);

    await screen.syncs({ categories: [aCategory(12, 'Jardin')] }, 'T3');
    expect(screen.names()).toEqual(['Cuisine', 'Jardin']);
    await screen.syncs({ categories: [aCategory(3, 'Maison')] }, 'T4');
    expect(screen.names()).toEqual(['Cuisine', 'Jardin']);

    await screen.syncs({ deletedCategories: [12] }, 'T5');
    expect(screen.names()).toEqual(['Cuisine']);
  });

  test('follows the deletion of each of two, the first created first', async () => {
    const screen = await drawnLate();
    await screen.waits(aCategory(13, 'Lecture'));
    const both = [aCategory(12, 'Jardin'), aCategory(13, 'Lecture')];
    await screen.syncs({ categories: both }, 'T3');
    expect(screen.names()).toEqual(['Cuisine', 'Jardin', 'Lecture']);

    await screen.syncs({ deletedCategories: [12] }, 'T4');
    expect(screen.names()).toEqual(['Cuisine', 'Lecture']);
    await screen.syncs({ deletedCategories: [13] }, 'T5');
    expect(screen.names()).toEqual(['Cuisine']);
  });

  test('has it no more when a sync ends without it: it was deleted elsewhere', async () => {
    const screen = await drawnLate();

    await screen.syncs({}, 'T3');

    expect(screen.names()).toEqual(['Cuisine']);
  });
});
