import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { Alert, AppState } from 'react-native';

import { aCategory, anItem, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { getItem, listItems } from '@/features/offline/queries';
import { writeAnswers } from '@/testing/fakeWrites';

import { refusalAlert, ReplayRefusals } from './ReplayRefusals';
import { SyncProvider } from './SyncProvider';

beforeEach(() => {
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const CATEGORY_GONE = "La catégorie choisie n'existe plus. L'élément garde celle du serveur.";

describe('A refused write is dropped and said once', () => {
  test('A category merged meanwhile is dropped and said once', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const item = anItem({ category_id: 1 });
    const content = {
      items: [item],
      categories: [aCategory(1, 'Dev'), aCategory(9, 'Kubernetes')],
    };
    const h = await setUp();
    await syncLast(h, content, 'T1');
    h.server.fallback = () => answers.page(lastPage({ deletedCategories: [9] }, 'T2'));
    h.writes.networkOff = true;
    await createItemWrites(h.engine).setFiling(item.id, { main: 9, others: [] });
    await h.engine.idle();
    expect((await listItems(h.db, { categoryId: 9 })).map((e) => e.summary.id)).toEqual([item.id]);
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.problem(400, 'urn:hippo:problem:unknown-category'));
    const queryClient = new QueryClient();

    await render(
      <QueryClientProvider client={queryClient}>
        <SyncProvider engine={h.engine}>
          <ReplayRefusals />
        </SyncProvider>
      </QueryClientProvider>,
    );
    // The provider's sync at mount, then a second one.
    await act(() => h.engine.idle());
    await act(() => h.engine.sync());
    await act(() => h.engine.idle());

    expect(alert.mock.calls).toEqual([
      ["Une modification n'a pas pu être appliquée", CATEGORY_GONE],
    ]);
    expect(await h.queue.pending()).toEqual([]);
    expect((await getItem(h.db, item.id))?.category_id).toBe(1);
    expect((await listItems(h.db, { categoryId: 1 })).map((e) => e.summary.id)).toEqual([item.id]);
    queryClient.clear();
  });
});

describe('refusalAlert, what a replay run says of its refusals (design D6)', () => {
  const problem = (slug: string) => `urn:hippo:problem:${slug}`;

  test.each([
    [problem('unknown-category'), CATEGORY_GONE],
    [
      problem('unknown-content-type'),
      "Le type choisi n'existe plus. L'élément garde celui du serveur.",
    ],
    [problem('invalid-tag'), "Ces tags n'ont pas été acceptés. L'élément garde ceux du serveur."],
    [problem('too-many-tags'), "Ces tags n'ont pas été acceptés. L'élément garde ceux du serveur."],
    [
      'about:blank',
      "Le serveur a refusé cette modification. L'élément garde la valeur du serveur.",
    ],
  ])('%s', (problemType, message) => {
    expect(refusalAlert([{ kind: 'category', problemType }])).toEqual({
      title: "Une modification n'a pas pu être appliquée",
      message,
    });
  });

  test('one line per distinct message', () => {
    expect(
      refusalAlert([
        { kind: 'category', problemType: problem('unknown-category') },
        { kind: 'tags', problemType: problem('invalid-tag') },
        { kind: 'category', problemType: problem('unknown-category') },
      ]).message,
    ).toBe(`${CATEGORY_GONE}\nCes tags n'ont pas été acceptés. L'élément garde ceux du serveur.`);
  });
});
