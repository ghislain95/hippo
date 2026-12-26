// The actions bound to the event in front (news-cards design D7, D12), apart from any screen: one hook
// whose event changes, as the cards have, on the app's engine, a real copy and a real queue. Fictitious
// titles and media only.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react-native';
import { useEffect } from 'react';

import {
  FollowServer,
  followOf,
  followsSent,
  showFollowing,
} from '@/features/follow/__fixtures__/follow';
import {
  aFollow,
  followHeadOf,
  genericFiche,
  type Follow,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { storiesOf } from '@/features/offline/editions';
import { SyncProvider } from '@/features/offline/SyncProvider';
import { stateOf, useEdition, type ShownEdition } from '@/features/offline/useEditions';
import { useKeptPages } from '@/features/offline/useKept';
import { writeAnswers } from '@/testing/fakeWrites';
import { alertsShown, settle, type App, type AppOptions } from '@/testing/renderApp';
import { ToastProvider } from '@/ui/Toast';

import { DAY, pressUndo, toastText } from './__fixtures__/edition';
import {
  accepts,
  aKeptItem,
  arvenel,
  captured,
  deletions,
  NewsServer,
  OCTET,
  refuses,
  showNews,
} from './__fixtures__/keep';
import { storyKey } from './navigation';
import { articlesOf, type EditionStory } from './stories';
import { useStoryActions, type StoryActions } from './useStoryActions';

afterEach(async () => {
  undone = [];
  jest.restoreAllMocks();
  await tearDown();
});

const LA_DUNE = 'https://ladune.example.com/a';

/** « Arvenel », told by « Octet », then « Corval », by « La Dune ». */
const news = () => [
  arvenel([accepts('Octet')]),
  { ...arvenel([accepts('La Dune')]), title: 'Corval' },
];

let hook: StoryActions | null = null;
/** The events the hook told were undone, and the one in front then. */
let undone: { key: string; front: string }[] = [];

type BoundProps = { shown: ShownEdition; story: EditionStory; medium: string | null };

function Bound({ shown: { edition, states }, story, medium }: BoundProps) {
  const pages = useKeptPages(edition);
  const chosen = articlesOf(story).find(({ name }) => name === medium) ?? null;
  const state = stateOf(states, story);
  const front = storyKey(edition, story);
  const onUndone = (key: string) => undone.push({ key, front });
  const bound = useStoryActions({ story, edition, state, pages, chosen, onUndone });
  useEffect(() => {
    hook = bound;
  });
  return null;
}

type FrontProps = {
  title: string | null;
  /** The one chosen in « Autre média ». */
  medium?: string | null;
};

/** The event of this title in front; none once the screen is left. */
function Front({ title, medium = null }: FrontProps) {
  const { value } = useEdition(DAY);
  const story = value && storiesOf(value.edition).find((one) => one.title === title);
  return value && story ? <Bound shown={value} story={story} medium={medium} /> : null;
}

type Opened = { app: App; front: (title: string | null, medium?: string) => Promise<void> };

/** The app of these events, its screens left for the hook alone; answers what brings one in front. */
const open = async (
  server: NewsServer,
  { stories = news(), ...options }: AppOptions & { stories?: EditionStory[] } = {},
): Promise<Opened> => bind(await showNews(server, stories, { follows: [], ...options }));

/** The same on a NAS that follows: « Lorme », then « Corval ». */
const openFollows = async (server: FollowServer): Promise<Opened> =>
  bind(await showFollowing(server));

async function bind(app: App): Promise<Opened> {
  await screen.unmount();
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const drawn = (title: string | null, medium?: string) => (
    <QueryClientProvider client={client}>
      <SyncProvider engine={app.engine}>
        <ToastProvider>
          <Front title={title} medium={medium} />
        </ToastProvider>
      </SyncProvider>
    </QueryClientProvider>
  );
  await render(drawn(null));
  const front = async (title: string | null, medium?: string) => {
    await screen.rerender(drawn(title, medium));
    await settle();
  };
  return { app, front };
}

/** Asks for the action of this title; what `run` told once it is over, null while it is not. */
async function does(title: string): Promise<{ done: boolean | null }> {
  const action = hook?.actions.find((one) => one.title === title);
  if (hook === null || action === undefined) {
    throw new Error(`The event does not offer « ${title} »`);
  }
  const { run } = hook;
  const asked: { done: boolean | null } = { done: null };
  await act(async () => {
    void run(action).then((done) => {
      asked.done = done;
    });
  });
  await settle();
  return asked;
}

async function undo(): Promise<void> {
  await pressUndo();
  await settle();
  await settle();
}

const titles = () => hook?.actions.map(({ title }) => title);
const waiting = async (app: App) => (await app.captures.all()).map(({ body }) => body);
const message = () => toastText()?.replaceAll('\u00a0', ' ') ?? null;

describe('« Annuler » undoes what its message names', () => {
  test('a keeping, once another event is in front', async () => {
    const { app, front } = await open(new NewsServer({ down: true }));
    await front('Corval');
    await does('Garder');
    await front('Arvenel');
    await does('Garder');
    expect(await waiting(app)).toHaveLength(2);

    await front('Corval');
    await undo();

    expect(await waiting(app)).toEqual([expect.objectContaining({ url: LA_DUNE })]);
    expect(titles()).toContain('Ne plus garder');
    await front('Arvenel');
    expect(titles()).toContain('Garder');
  });

  test('a follow, once another event is in front, then the stop of one', async () => {
    const { app, front } = await open(new NewsServer({ down: true }));
    await front('Corval');
    await does('Suivre');
    await front('Arvenel');
    await does('Suivre');
    const [corval, lorme] = (await app.follows.all()).map(({ followId }) => followId);
    const gestures = async () =>
      (await app.follows.all()).map(({ kind, followId }) => [kind, followId]).slice(2);

    await front('Corval');
    await undo();
    expect(await gestures()).toEqual([['stop', lorme]]);
    expect(titles()).toContain('Ne plus suivre');

    await does('Ne plus suivre');
    await front('Arvenel');
    await undo();
    expect(await gestures()).toEqual([
      ['stop', lorme],
      ['stop', corval],
      ['resume', corval],
    ]);
    expect(titles()).toContain('Suivre');
  });

  test('a dismissal, once another event is in front', async () => {
    const { app, front } = await open(new NewsServer({ down: true }));
    await front('Arvenel');
    await does('Pas pour moi');
    await front('Corval');
    await undo();

    const states = Object.values((await app.engine.shownEdition(DAY))?.states ?? {});
    expect(states).toEqual([
      { read: false, dismissed: false },
      { read: false, dismissed: false },
    ]);
  });

  test.each([
    ['another event is in front', 'Corval'],
    ['the screen is left', null],
  ])('a keeping whose capture is being sent, once %s', async (_case, next) => {
    const server = new NewsServer();
    const { app, front } = await open(server);
    await front('Arvenel');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Garder');
    expect(message()).toBe('Gardée : Octet, fiche la nuit prochaine.');

    await front(next);
    await undo();
    expect([toastText(), deletions(app)]).toEqual([null, []]);
    const item = aKeptItem();
    server.items.push(item);
    held.release(writeAnswers.created(item));
    await settle();
    await settle();
    await settle();

    // Once, and nothing said: the message is gone, its « Annuler » with it.
    expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
    expect(captured(app)).toHaveLength(1);
    expect(toastText()).toBeNull();
    await front('Arvenel');
    expect(titles()).toContain('Garder');
  });

  test('a keeping the network cut while it was sent removes its capture', async () => {
    const { app, front } = await open(new NewsServer());
    await front('Arvenel');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Garder');
    await front(null);
    await undo();
    expect(await waiting(app)).toHaveLength(1);

    held.release(writeAnswers.noAnswer());
    await settle();
    await settle();

    expect([await waiting(app), deletions(app)]).toEqual([[], []]);
  });

  test('a keeping whose capture leaves just as it is undone', async () => {
    const { app, front } = await open(new NewsServer({ down: true }));
    // As the engine answers once its sending has started; the hook takes it as it is mounted.
    const remove = jest.spyOn(app.engine, 'removeCapture').mockResolvedValueOnce(false);
    await front('Arvenel');
    await does('Garder');
    await undo();

    expect(remove).toHaveBeenCalledTimes(2);
    expect(await waiting(app)).toEqual([]);
  });

  test('a keeping that would now lose something says so, and asks nothing', async () => {
    const server = new NewsServer();
    const { app, front } = await open(server);
    await front('Arvenel');
    await does('Garder');
    // The sync that follows the keeping brings its item, already with its fiche.
    server.items = server.items.map((item) => ({
      ...item,
      status: 'analyzed',
      fiche: genericFiche('Le budget est voté.'),
    }));
    await act(() => app.engine.sync());
    await front('Corval');
    await undo();

    expect(message()).toBe("Rien à annuler ici : supprime l'élément depuis sa fiche.");
    expect(deletions(app)).toEqual([]);
  });

  test('a keeping already sent says so without network, once the app knows it', async () => {
    const server = new NewsServer();
    const { app, front } = await open(server);
    await front('Arvenel');
    await does('Garder');
    await settle();
    server.leave(app);
    await act(() => app.engine.sync());
    await front(null);
    await undo();

    expect(message()).toBe('Annulation impossible : serveur injoignable. Réessaie avec le réseau.');
    expect(deletions(app)).toEqual([]);
  });
});

test.each([
  ['a keeping', 'Garder', 'Gardée : La Dune, avec sa fiche. Partira au retour du réseau.'],
  ['another dismissal', 'Pas pour moi', 'Écartée. Les prochaines éditions en tiendront compte.'],
])('the message of %s stays when an event is put back', async (_case, title, said) => {
  const { front } = await open(new NewsServer({ down: true }));
  await front('Arvenel');
  await does('Pas pour moi');
  await front('Corval');
  await does(title);
  await front('Arvenel');
  await does('Remettre');

  expect(message()).toBe(said);
});

describe('« Annuler » tells which event it was touched for', () => {
  const keyOf = async (app: App, title: string) => {
    const edition = (await app.engine.shownEdition(DAY))!.edition;
    return storyKey(
      edition,
      storiesOf(edition).find((one) => one.title === title)!,
    );
  };

  test.each(['Garder', 'Suivre', 'Pas pour moi', 'Marquer lue'])(
    '« %s »: the event it was done to, never the one in front',
    async (title) => {
      const { app, front } = await open(new NewsServer({ down: true }));
      await front('Arvenel');
      await does(title);
      await front('Corval');
      expect(undone).toEqual([]);
      await undo();

      expect(undone).toEqual([
        { key: await keyOf(app, 'Arvenel'), front: await keyOf(app, 'Corval') },
      ]);
    },
  );

  test('nothing once the screen is left', async () => {
    const { app, front } = await open(new NewsServer({ down: true }));
    await front('Arvenel');
    await does('Garder');
    await front(null);
    await undo();

    expect(undone).toEqual([]);
    expect(await waiting(app)).toEqual([]);
  });
});

test('The second of a double touch does not undo: « Annuler » answers after 400 ms', async () => {
  const { front } = await open(new NewsServer({ down: true }));
  await front('Arvenel');
  const { actions, run } = hook!;
  await act(async () => void (await run(actions.find(({ key }) => key === 'keep')!)));
  const answers = () =>
    within(screen.getByTestId('toast')).getByRole('button', { name: 'Annuler' }).props
      .pointerEvents;
  await settle(350);
  expect(answers()).toBe('none');
  await settle(50);
  expect(answers()).toBe('auto');
});

test('« Ne plus garder » joins an « Annuler » that waits: one deletion, no alert', async () => {
  const server = new NewsServer();
  const { app, front } = await open(server);
  await front('Arvenel');
  const held = app.writes.hold();
  app.writes.answer(held.answer);
  await does('Garder');
  await front(null);
  await undo();
  // Another line of the same event, that knows nothing of the first one.
  await front('Arvenel');
  const asked = await does('Ne plus garder');
  expect(asked.done).toBeNull();

  const item = aKeptItem({ url: OCTET });
  server.items.push(item);
  held.release(writeAnswers.created(item));
  await settle();
  await settle();
  await settle();

  expect(asked.done).toBe(true);
  expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
  expect(alertsShown()).toEqual([]);

  // Nothing of it is left: kept again, it is undone again.
  await does('Garder');
  await settle();
  await does('Ne plus garder');
  await settle();
  expect(deletions(app)).toHaveLength(2);
});

test('« Ne plus garder » asked while the capture is being sent is done once it is answered', async () => {
  const server = new NewsServer();
  const { app, front } = await open(server);
  await front('Arvenel');
  const held = app.writes.hold();
  app.writes.answer(held.answer);
  await does('Garder');

  const asked = await does('Ne plus garder');
  expect(asked.done).toBeNull();
  const item = aKeptItem({ url: OCTET });
  server.items.push(item);
  held.release(writeAnswers.created(item));
  await settle();
  await settle();
  await settle();

  expect(asked.done).toBe(true);
  expect(message()).toBe('Plus gardée.');
  expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
});

describe('« Annuler » finds the follow of its event at the touch', () => {
  const sent = (app: App) =>
    followsSent(app).map(({ method, path, body }) =>
      method === 'POST'
        ? 'follow'
        : [path.split('/').at(-1), (body as { stopped: boolean }).stopped],
    );
  const originOf = (app: App) => {
    const { date, made_at, section, position } = followsSent(app)[0]?.body as Follow['origin'];
    return { date, made_at, section, position };
  };

  test('« Annuler » stops a follow the other iPhone had made', async () => {
    const server = new FollowServer();
    const { app, front } = await openFollows(server);
    await front('Lorme');
    const other = followOf(DAY, 1);
    server.follows.push(other);
    await does('Suivre');
    await settle();
    expect(message()).toBe('Suivie.');
    await undo();

    expect(sent(app)).toEqual(['follow', [other.id, true]]);
    expect(server.follows.map(({ id, stopped_by }) => [id, stopped_by])).toEqual([
      [other.id, 'user'],
    ]);
    expect(titles()).toContain('Suivre');
  });

  test('also one the server tells of once « Annuler » was touched, the screen left', async () => {
    const server = new FollowServer();
    const { app, front } = await openFollows(server);
    await front('Lorme');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Suivre');
    await front(null);
    await undo();
    expect(sent(app)).toEqual(['follow']);

    const other = followOf(DAY, 1);
    server.follows.push(other);
    held.release(writeAnswers.ok(followHeadOf(other)));
    await settle();
    await settle();
    await settle();

    expect(sent(app)).toEqual(['follow', [other.id, true]]);
    await front('Lorme');
    expect(titles()).toContain('Suivre');
  });

  test('one on its way is stopped once, and shown so at once', async () => {
    const server = new FollowServer();
    const { app, front } = await openFollows(server);
    await front('Lorme');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Suivre');
    await undo();
    expect(titles()).toContain('Suivre');

    const [ours] = await app.follows.all();
    const follow = aFollow({ id: ours!.followId, origin: originOf(app) });
    server.follows.push(follow);
    held.release(writeAnswers.created(followHeadOf(follow)));
    await settle();
    await settle();
    await settle();

    expect(sent(app)).toEqual(['follow', [follow.id, true]]);
    expect(titles()).toContain('Suivre');
  });

  test('one followed again meanwhile stays followed', async () => {
    const server = new FollowServer();
    const { app, front } = await openFollows(server);
    await front('Lorme');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Suivre');
    await undo();
    await does('Suivre');

    const other = followOf(DAY, 1);
    server.follows.push(other);
    held.release(writeAnswers.ok(followHeadOf(other)));
    await settle();
    await settle();
    await settle();

    expect(sent(app)).toEqual(['follow']);
    expect(titles()).toContain('Ne plus suivre');
  });

  test('« Annuler » of « Plus suivie. » follows again, stopped on the other iPhone too', async () => {
    const follow = followOf(DAY, 1);
    const server = new FollowServer({ follows: [follow] });
    const { app, front } = await openFollows(server);
    await front('Lorme');
    Object.assign(follow, { stopped_at: '2026-12-16T05:50:00Z', stopped_by: 'user' });
    await does('Ne plus suivre');
    await settle();
    expect(message()).toBe('Plus suivie.');
    await front('Corval');
    await undo();

    expect(sent(app)).toEqual([
      [follow.id, true],
      [follow.id, false],
    ]);
    expect(follow.stopped_at).toBeNull();
    await front('Lorme');
    expect(titles()).toContain('Ne plus suivre');
  });

  test('« Ne plus suivre » while the follow is on its way stops that of the other iPhone', async () => {
    const server = new FollowServer();
    const { app, front } = await openFollows(server);
    await front('Lorme');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Suivre');
    const asked = await does('Ne plus suivre');
    // At once, without waiting for the answer.
    expect([asked.done, message()]).toEqual([true, 'Plus suivie.']);
    expect(titles()).toContain('Suivre');

    const other = followOf(DAY, 1);
    server.follows.push(other);
    held.release(writeAnswers.ok(followHeadOf(other)));
    await settle();
    await settle();
    expect(sent(app)).toEqual(['follow', [other.id, true]]);
    expect(titles()).toContain('Suivre');

    await undo();
    expect(sent(app).slice(2)).toEqual([[other.id, false]]);
    expect(titles()).toContain('Ne plus suivre');
  });

  test.each([
    ['« Annuler »', undo],
    ['« Suivre »', () => does('Suivre')],
  ])('%s after it, before the answer: the event stays followed', async (_case, again) => {
    const server = new FollowServer();
    const { app, front } = await openFollows(server);
    await front('Lorme');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await does('Suivre');
    await does('Ne plus suivre');
    await again();
    expect(titles()).toContain('Ne plus suivre');

    const other = followOf(DAY, 1);
    server.follows.push(other);
    held.release(writeAnswers.ok(followHeadOf(other)));
    await settle();
    await settle();

    expect(sent(app)).toEqual(['follow']);
    expect(titles()).toContain('Ne plus suivre');
  });

  test('without network, followed then stopped: the follow of the other iPhone stays', async () => {
    const server = new FollowServer({ down: true });
    const { app, front } = await openFollows(server);
    await front('Lorme');
    await does('Suivre');
    await does('Ne plus suivre');
    const other = followOf(DAY, 1);
    server.follows.push(other);
    await server.up(app);

    expect(sent(app)).toEqual(['follow']);
    expect(other.stopped_at).toBeNull();
    expect(titles()).toContain('Ne plus suivre');
  });

  test('ten followed meanwhile leave no room to follow again, which is said', async () => {
    const others = Array.from({ length: 9 }, (_, i) => followOf('2026-12-10', i + 1));
    const server = new FollowServer({ follows: [followOf(DAY, 1), ...others] });
    const { app, front } = await openFollows(server);
    await front('Lorme');
    await does('Ne plus suivre');
    server.follows.push(followOf('2026-12-10', 10));
    await act(() => app.engine.sync());
    await settle();
    await undo();

    expect(message()).toBe('Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci.');
    expect(sent(app)).toHaveLength(1);
  });
});

describe('« Garder » keeps the medium chosen in « Autre média »', () => {
  const stories = () => [arvenel([accepts('Octet'), refuses('Orane')])];

  test('and says it, then « Annuler » undoes that one', async () => {
    const { app, front } = await open(new NewsServer({ down: true }), { stories: stories() });
    await front('Arvenel', 'Orane');
    await does('Garder');

    expect(await waiting(app)).toEqual([
      expect.objectContaining({ url: 'https://orane.example.com/a' }),
    ]);
    await undo();
    expect(await waiting(app)).toEqual([]);
  });

  test('the one proposed when none was chosen', async () => {
    const { app, front } = await open(new NewsServer({ down: true }), { stories: stories() });
    await front('Arvenel');
    await does('Garder');

    expect(await waiting(app)).toEqual([expect.objectContaining({ url: OCTET })]);
  });
});

test('a dismissed event is put back, still read, and its state says it alone', async () => {
  const { app, front } = await open(new NewsServer({ down: true }));
  await front('Arvenel');
  await does('Pas pour moi');
  await front('Corval');
  await front('Arvenel');
  expect(message()).toBe('Écartée. Les prochaines éditions en tiendront compte.');

  const back = await does('Remettre');

  expect(back.done).toBe(true);
  // What it said is no longer true.
  expect(message()).toBeNull();
  const states = Object.values((await app.engine.shownEdition(DAY))?.states ?? {});
  expect(states[0]).toEqual({ read: true, dismissed: false });
  expect(titles()).toContain('Pas pour moi');
});
