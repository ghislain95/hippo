// Following an event, apart from any screen (follow-screens, news-follow design D14): the states of
// `useFollow`, its gestures through the queue, and what each state says in one line. The real
// engine on node:sqlite; every title is fictitious.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  aFollow,
  anEdition,
  followHeadOf,
  lastPage,
  type Edition,
  type Follow,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { editionOf } from '@/features/offline/editions';
import { setUp, tearDown, type Harness } from '@/features/offline/__fixtures__/harness';
import { SyncProvider } from '@/features/offline/SyncProvider';
import { writeAnswers } from '@/testing/fakeWrites';

import { accepts, refuses } from '@/features/edition/__fixtures__/keep';

import { anEvent, followOf } from './__fixtures__/follow';
import { stateLine } from './texts';
import { useFollow, type UseFollow } from './useFollow';

const engines: Harness[] = [];

afterEach(async () => {
  // Unmounted first: `useNow` waits for midnight, and the provider for the app's state.
  await cleanup();
  for (const h of engines.splice(0)) {
    await h.engine.idle();
  }
  jest.restoreAllMocks();
  await tearDown();
});

const DAY = '2026-12-16';
const NOW = Date.parse('2026-12-16T07:00:00+01:00');

/**
 * The engine of the morning, its copy holding `edition` and `follows`, then the writes as asked.
 */
async function opened(edition: Edition, follows: Follow[] = [], online = false): Promise<Harness> {
  const h = await setUp();
  engines.push(h);
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  h.clock.ms = NOW;
  h.server.editions.kept = [edition];
  h.server.follows.kept = follows;
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  await h.engine.sync();
  await h.engine.idle();
  h.writes.networkOff = !online;
  // A creation is accepted, and listed from then on.
  h.writes.fallback = (seen) => {
    if (seen.method !== 'POST') {
      return writeAnswers.ok({});
    }
    const id = (seen.body as { id: string }).id;
    const created = aFollow({
      id,
      origin: { date: DAY, made_at: edition.made_at, section: 'general', position: 1 },
    });
    h.server.follows.kept?.push(created);
    return writeAnswers.created(followHeadOf(created));
  };
  return h;
}

/** The hook for the first general event of the copy's edition, its last value kept in `hook`. */
async function probe(h: Harness, edition: Edition): Promise<{ current: () => UseFollow }> {
  // The edition as the copy answers it: its events are found by their identity in it.
  const held = (await editionOf(h.db, edition.date))?.edition ?? edition;
  let last: UseFollow | null = null;
  function Probe() {
    const hook = useFollow(held.general[0]!, held);
    last = hook;
    return <Text>{hook.state.kind}</Text>;
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  await render(
    <QueryClientProvider client={queryClient}>
      <SyncProvider engine={h.engine}>
        <Probe />
      </SyncProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(last?.state.kind).not.toBe('none'));
  return {
    current: () => {
      if (last === null) {
        throw new Error('The probe is not drawn');
      }
      return last;
    },
  };
}

/** A text as read, its no-break spaces plain. */
const plain = (text: string | null) => text?.replaceAll('\u00a0', ' ') ?? null;

const lorme = () => anEdition(DAY, { general: [anEvent('Lorme', 'Octet')] });

describe('useFollow tells what is followed of an event, and follows it', () => {
  test('an event is followed, waits on the iPhone, then is stopped and taken up again', async () => {
    const edition = lorme();
    const h = await opened(edition);
    const hook = await probe(h, edition);
    expect(hook.current().state).toEqual({ kind: 'notFollowed', resume: null });
    expect(plain(stateLine(hook.current().state))).toBe(
      'La suite, les matins où il y a du nouveau.',
    );

    await act(async () => expect(await hook.current().follow()).toBe('kept'));
    await waitFor(() => expect(hook.current().state.kind).toBe('waiting'));
    expect(plain(stateLine(hook.current().state))).toBe(
      'Suivie · Sur cet iPhone. Partira au retour du réseau.',
    );
    const { id } = hook.current().state as { id: string };

    await act(async () => expect(await hook.current().unfollow()).toBe('kept'));
    await waitFor(() => expect(hook.current().state).toEqual({ kind: 'notFollowed', resume: id }));
    await act(async () => expect(await hook.current().follow()).toBe('kept'));
    await waitFor(() => expect(hook.current().state.kind).toBe('waiting'));

    expect((await h.follows.all()).map(({ kind, followId }) => [kind, followId])).toEqual([
      ['follow', id],
      ['stop', id],
      ['resume', id],
    ]);
    await h.engine.idle();
  });

  test('an event followed with the network says the next edition will look', async () => {
    const edition = lorme();
    const h = await opened(edition, [], true);
    const hook = await probe(h, edition);

    await act(async () => void (await hook.current().follow()));
    await act(async () => h.engine.idle());

    await waitFor(() =>
      expect(plain(stateLine(hook.current().state))).toBe('Suivie · Dès la prochaine édition'),
    );
    expect(hook.current().state.kind).toBe('followed');
  });

  test('an event of another read of the copy is found by its content', async () => {
    const edition = anEdition(DAY, { general: [anEvent('Lorme'), anEvent('Corval', 'La Dune')] });
    const h = await opened(edition);
    // Two reads of the copy: equal events, never the same objects.
    const held = (await editionOf(h.db, DAY))!.edition;
    const other = structuredClone(held.general[1]!);
    let last: UseFollow | null = null;
    function Probe() {
      last = useFollow(other, held);
      return null;
    }
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })}>
        <SyncProvider engine={h.engine}>
          <Probe />
        </SyncProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(last?.state).toEqual({ kind: 'notFollowed', resume: null }));

    await act(async () => void (await last?.follow()));

    const [write] = await h.follows.all();
    expect(write?.body).toMatchObject({ section: 'general', position: 2 });
    await h.engine.idle();
  });

  test('two gestures at once keep one', async () => {
    const edition = lorme();
    const h = await opened(edition);
    const hook = await probe(h, edition);

    await act(async () => {
      const outcomes = await Promise.all([hook.current().follow(), hook.current().follow()]);
      expect(outcomes).toEqual(['kept', 'nothing']);
    });

    expect(await h.follows.all()).toHaveLength(1);
    expect(hook.current().pending).toBe(false);
    await h.engine.idle();
  });

  test('an event of media that refuse the AI cannot be followed', async () => {
    const edition = lorme();
    edition.general[0]!.articles = [refuses('Octet'), refuses('La Dune')];
    const h = await opened(edition);
    const hook = await probe(h, edition);

    expect(hook.current().state).toEqual({ kind: 'refused' });
    await act(async () => expect(await hook.current().follow()).toBe('nothing'));

    expect(plain(stateLine(hook.current().state))).toBe(
      "Pas de suivi possible : ses médias refusent l'IA.",
    );
    expect(await h.follows.all()).toEqual([]);
  });

  test('ten followed events leave no room, and nothing is sent', async () => {
    const edition = lorme();
    const ten = Array.from({ length: 10 }, (_, i) => followOf('2026-12-12', i + 1));
    const h = await opened(edition, ten);
    const hook = await probe(h, edition);

    expect(hook.current().state).toEqual({ kind: 'limit', resume: null });
    await act(async () => expect(await hook.current().follow()).toBe('limit'));

    expect(await h.follows.all()).toEqual([]);
  });

  test('an event of a server older than the follows offers nothing', async () => {
    const { followed: _, ...older } = anEdition(DAY, {
      general: [anEvent('Lorme'), anEvent('Corval', 'La Dune')],
    });
    const edition = older as Edition;
    edition.general[0]!.articles = [accepts('Octet')];
    const h = await opened(edition);
    let shown: string | null = null;
    function Probe() {
      const { state } = useFollow(edition.general[0]!, edition);
      shown = state.kind;
      return null;
    }
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })}>
        <SyncProvider engine={h.engine}>
          <Probe />
        </SyncProvider>
      </QueryClientProvider>,
    );

    expect(shown).toBe('none');
    expect(stateLine({ kind: 'none' })).toBeNull();
    await h.engine.idle();
  });
});
