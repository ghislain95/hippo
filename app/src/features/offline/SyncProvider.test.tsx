import { ExtensionStorage } from '@bacons/apple-targets';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Pressable, Text, type AppStateStatus } from 'react-native';

import { anItem, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, tearDown, type Harness } from '@/features/offline/__fixtures__/harness';
import { listItems } from '@/features/offline/queries';

import { SyncProvider } from './SyncProvider';
import {
  OFFLINE_QUERY_KEY,
  useOfflineDatabase,
  useRequestSync,
  useSyncState,
} from './useSyncState';

let appStateListeners: ((state: AppStateStatus) => void)[] = [];

beforeEach(() => {
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListeners.push(listener as (state: AppStateStatus) => void);
    return { remove: () => undefined };
  });
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await tearDown();
});

async function moveAppTo(state: AppStateStatus) {
  await act(async () => {
    for (const listener of appStateListeners) {
      listener(state);
    }
  });
}

/** What a screen of the app would read: the state, the copy's items, and a refresh. */
function Reader() {
  const state = useSyncState();
  const requestSync = useRequestSync();
  const database = useOfflineDatabase();
  const items = useQuery({
    queryKey: [...OFFLINE_QUERY_KEY, 'items'],
    queryFn: async () => {
      const db = await database();
      return db === null ? [] : listItems(db);
    },
  });
  return (
    <>
      <Text>{`state ${state.kind}`}</Text>
      <Text>{`items ${items.data?.length ?? 0}`}</Text>
      <Pressable accessibilityRole="button" onPress={() => void requestSync()}>
        <Text>refresh</Text>
      </Pressable>
    </>
  );
}

async function mount(h: Harness) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={queryClient}>
      <SyncProvider engine={h.engine}>
        <Reader />
      </SyncProvider>
    </QueryClientProvider>,
  );
}

describe('The screens read the copy again when it changed', () => {
  test('changes of less than 300 ms are read together, the first one at once', async () => {
    const h = await setUp();
    h.server.fallback = () => answers.page(lastPage({}, 'T1'));
    const queryClient = new QueryClient();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    let changed = () => {};
    jest.spyOn(h.engine, 'onApplied').mockImplementation((listener) => {
      changed = listener;
      return () => undefined;
    });
    jest.useFakeTimers();
    await render(
      <QueryClientProvider client={queryClient}>
        <SyncProvider engine={h.engine}>
          <Text>screen</Text>
        </SyncProvider>
      </QueryClientProvider>,
    );

    changed();
    expect(invalidate).toHaveBeenCalledTimes(1);
    changed();
    changed();
    jest.advanceTimersByTime(299);
    expect(invalidate).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(invalidate).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(1_000);

    expect(invalidate).toHaveBeenCalledTimes(2);
    changed();
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
});

describe('The app syncs when it opens, comes back to the foreground, or is asked to', () => {
  test('The app syncs when it starts and when it comes back to the foreground', async () => {
    const h = await setUp();
    h.server.answer(answers.page(lastPage({ items: [anItem()] }, 'T1')));
    h.server.fallback = () => answers.page(lastPage({}, 'T2'));

    await mount(h);
    await screen.findByText('items 1');
    expect(h.server.requests).toHaveLength(1);

    await moveAppTo('inactive');
    await moveAppTo('background');
    await moveAppTo('active');
    await screen.findByText('state upToDate');

    expect(h.server.requests).toHaveLength(2);
    expect(h.server.requests[1]?.syncToken).toBe('T1');
  });

  test('An app started in the background syncs when it is opened', async () => {
    jest.replaceProperty(AppState, 'currentState', 'background');
    const h = await setUp();
    h.server.fallback = () => answers.page(lastPage({}, 'T1'));
    await mount(h);
    await screen.findByText('state upToDate');
    expect(h.server.requests).toHaveLength(1);

    await moveAppTo('active');
    await act(() => h.server.receivedRequests(2));

    expect(h.server.requests).toHaveLength(2);
  });

  test('A screen can ask for a sync', async () => {
    const h = await setUp();
    h.server.fallback = () => answers.page(lastPage({}, 'T1'));
    await mount(h);
    await screen.findByText('state upToDate');
    expect(h.server.requests).toHaveLength(1);

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'refresh' }));
    });
    await act(() => h.server.receivedRequests(2));

    expect(h.server.requests).toHaveLength(2);
  });

  test('going to the background cancels the running sync', async () => {
    const h = await setUp();
    h.server.answer(answers.never());
    await mount(h);
    await act(() => h.server.receivedRequests(1));

    await moveAppTo('background');
    await screen.findByText('state never');

    expect(h.server.requests[0]?.aborted).toBe(true);
    expect(screen.queryByText('state offline')).toBeNull();
  });
});

describe('The widget refreshes on a schedule and when the app leaves', () => {
  test('The app asks a reload when it goes to the background', async () => {
    const reload = jest.spyOn(ExtensionStorage, 'reloadWidget');
    try {
      const h = await setUp();
      h.server.fallback = () => answers.page(lastPage({}, 'T1'));
      await mount(h);
      await screen.findByText('state upToDate');

      await moveAppTo('inactive');
      expect(reload).not.toHaveBeenCalled();

      await moveAppTo('background');
      expect(reload).toHaveBeenCalledTimes(1);
      // Every kind of widget: Hippo has one, and the call needs no name.
      expect(reload).toHaveBeenCalledWith();

      await moveAppTo('active');
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      reload.mockRestore();
    }
  });
});
