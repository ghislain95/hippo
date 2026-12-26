// The reading of a fiche (RG-75, RG-76, item-fiche design D12): what opening records, the position
// measured on the template only, recorded every five seconds, at 95 % and when leaving, and the
// offer to resume. On the app's real routes, the writes answered by FakeWrites.
import { act, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { busyCopy } from '@/features/classification/__fixtures__/followedItem';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { readingServer } from '@/testing/readingServer';
import {
  chooseFromMenu,
  ficheMenu,
  ficheProgress,
  goBack,
  inLibraryList,
  inTab,
  layOutFiche,
  listedUnder,
  openList,
  press,
  pressTab,
  renderApp,
  screenText,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

/** A template ending 3 000 points down, in a visible area of 800: 2 200 points to scroll. */
const TEMPLATE_BOTTOM = 3_000;
const SPAN = TEMPLATE_BOTTOM - 800;
const at = (position: number) => position * SPAN;

/** The fiche screen of an iPhone 18 Pro, measured on the simulator: 675 points show. */
const IPHONE = { height: 874, headerHeight: 116, tabBarHeight: 83 };
const IPHONE_VISIBLE = 874 - 116 - 83;

/** A visible area is 800 points high unless a test says otherwise (`layOutFiche`). */
const TEN_SCREENS = 8_000;

/**
 * The fiche of an iPhone pulled down at its top by a finger, its cover growing, then let go: iOS brings it
 * back to its rest by itself.
 */
async function pullDown(): Promise<void> {
  const { height, headerHeight } = IPHONE;
  await scrollFiche(-headerHeight - 20, { height });
  for (const pulled of [90, 30, 0]) {
    await scrollFiche(-headerHeight - pulled, { height, drag: false });
  }
}

/** Presses the offer and gives the offset it sends the fiche to. */
async function resume(label: string): Promise<number> {
  scrollCommands();
  await press(screen.getByRole('button', { name: label }));
  const [command] = scrollCommands() as { y: number }[];
  if (command === undefined) {
    throw new Error(`« ${label} » scrolled nothing`);
  }
  return command.y;
}

const progressBodies = (app: App) =>
  app.writes.requests
    .filter((request) => request.method === 'PUT' && request.path.endsWith('/progress'))
    .map((request) => request.body);

const queuedBodies = async (app: App) => (await app.queue.pending()).map(({ body }) => body);

/** The app goes to the background: the listeners still subscribed, as iOS would call them. */
async function goToBackground(): Promise<void> {
  const listen = jest.mocked(AppState.addEventListener);
  const live = listen.mock.calls.filter(
    ([event], index) =>
      event === 'change' &&
      jest.mocked(listen.mock.results[index]?.value.remove).mock.calls.length === 0,
  );
  await act(async () => {
    for (const [, listener] of live) {
      listener('background');
    }
  });
  await settle();
}

/** The row of an item in the library. */
const row = (title: string) =>
  inLibraryList().getByRole('button', { name: new RegExp(`^${title}, `) });

/**
 * The server accepts every write and, from the first sync after the launch on, answers `item`
 * as it then stands: what the real server would send back.
 */
function serverWith(item: Item | null, others: Item[] = []): Pick<AppOptions, 'server' | 'writes'> {
  return {
    server: (server) => {
      server.answer(answers.page(lastPage({}, 'T2')));
      if (item !== null) {
        server.fallback = () => answers.page(lastPage({ items: [item, ...others] }, 'T3'));
      }
    },
    writes: (writes) => {
      writes.fallback = () => writeAnswers.ok(item ?? {});
    },
  };
}

/** Neither the syncs nor the writes are answered: what is recorded stays in the queue. */
const unanswered: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const toRead = () => anAnalysedItem(genericExample(), { title: 'Conférence Go' });

const inProgress = (progress: number, overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Conférence Go',
    read_status: 'in_progress',
    read_progress: progress,
    read_progress_at: '2026-12-01T08:00:00Z',
    ...overrides,
  });

const resumeCard = () =>
  inTab('today').queryByRole('button', { name: /^Reprendre la lecture, Conférence Go, / });

/** Read, without a place to go back to: a check and a muted title, no percentage. */
function expectReadWithoutPlace() {
  const shown = row('Conférence Go');
  expect(shown.props.accessibilityLabel).toMatch(/, lu$/);
  expect(within(shown).getByLabelText('Lu')).toBeVisible();
  expect(within(shown).queryByText(/%/)).toBeNull();
  const { color } = styleOf(within(shown).getByText('Conférence Go'));
  expect(color).toBe(tokens.colors.light.textMuted);
}

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A fiche opened is read, and its place is kept', () => {
  test('A fiche opened and left at once is read', async () => {
    await openFiche([toRead()], unanswered);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });

    await goBack();
    await settle();

    expectReadWithoutPlace();
    expect(await listedUnder('À lire')).toEqual([]);
    expect(await listedUnder('Lu')).toEqual(['Conférence Go']);
    expect(await listedUnder('En cours')).toEqual([]);
    await pressTab('today');
    expect(resumeCard()).toBeNull();
  });

  test('A fiche is read even when the app is closed on it', async () => {
    const app = await openFiche([toRead()], unanswered);
    await settle();
    expect(app.pathname()).toMatch(/^\/item\//);

    await renderApp({ relaunch: app, ...unanswered });

    expect(inTab('today').queryByRole('button', { name: /Conférence Go/ })).toBeNull();
    await openList({ kind: 'all' });
    expectReadWithoutPlace();
  });

  test('A fiche left in the middle is read and keeps its place', async () => {
    await openFiche([toRead()], unanswered);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(0.45));
    await goBack();
    await settle();

    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/, lu, laissé à 45 %$/);
    await pressTab('today');
    expect(resumeCard()?.props.accessibilityLabel).toMatch(/, laissé à 45 %$/);
    await pressTab('library');
    await press(row('Conférence Go'));

    expect(screen.getByRole('button', { name: 'Reprendre à 45 %' })).toBeVisible();
  });

  test('The fiches opened before the update are read with their place', async () => {
    const before = await renderApp({
      content: { items: [inProgress(0.45), inProgress(0, { title: 'Ouverte' })] },
      ...unanswered,
    });

    const app = await renderApp({ relaunch: before, ...unanswered });
    await openList({ kind: 'all' });

    expect(await listedUnder('Lu')).toEqual(['Conférence Go', 'Ouverte']);
    expect(await listedUnder('En cours')).toEqual(['Conférence Go']);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('A fiche finished then opened again has no place to go back to', async () => {
    const finished = inProgress(1, { read_status: 'read', read_at: '2026-12-01T08:00:00Z' });
    await openFiche([finished], unanswered);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(1));
    await scrollFiche(at(0.3));
    await goBack();
    await settle();

    expectReadWithoutPlace();
    expect(await listedUnder('En cours')).toEqual([]);
    await pressTab('today');
    expect(resumeCard()).toBeNull();
  });

  test('Another analysis takes the place away, not the reading', async () => {
    const item = inProgress(0.45);
    const app = await renderApp({ content: { items: [item] } });
    expect(resumeCard()).toBeVisible();

    // Its fiche is a new one, read from its start (RG-62).
    await app.syncs({
      items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z', read_progress: 0 }],
    });

    expect(inTab('today').queryByRole('button', { name: /Conférence Go/ })).toBeNull();
    await openList({ kind: 'all' });
    expectReadWithoutPlace();
  });
});

describe('Opening a fiche to read starts its reading', () => {
  test('Opening a fiche to read puts it in progress', async () => {
    const item = anAnalysedItem(genericExample(), { title: 'Conférence Go' });
    const app = await openFiche(
      [item],
      serverWith({ ...item, read_status: 'in_progress', read_progress_at: '2026-12-03T09:00:00Z' }),
    );
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0 }]);
    await goBack();
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/, lu$/);
  });

  test('Opening a fiche in progress or read records nothing', async () => {
    const reading = inProgress(0.4);
    const read = anAnalysedItem(genericExample(), {
      title: 'Déjà lu',
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-11-25T08:00:00Z',
    });
    const app = await openFiche([reading, read], serverWith(null));
    await goBack();
    await press(row('Déjà lu'));
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
  });

  test('Opened again before the copy has its last position, the fiche keeps it', async () => {
    const item = anAnalysedItem(genericExample(), { title: 'Conférence Go' });
    const app = await openFiche([inProgress(0.4, { title: 'Une autre' }), item], {
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await goBack();
    const free = busyCopy(app);
    await press(row('Conférence Go'));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(0.5));
    await goBack();

    await press(row('Conférence Go'));
    await settle();

    expect((await app.queue.pendingFor(item.id)).map(({ body }) => body)).toEqual([
      { read_progress: 0.5 },
    ]);
    await free();
  });

  test('Opening an item without fiche records nothing', async () => {
    const item = anItem({ title: 'Sans fiche', status: 'extracted' });
    const app = await openFiche([item], serverWith(null));
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
    expect(row('Sans fiche').props.accessibilityLabel).not.toMatch(/, lu/);
  });
});

describe('The position is measured on the template only', () => {
  test('Scrolling to the end of the template is the whole fiche', async () => {
    await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });

    const shown: unknown[] = [];
    for (const y of [1_100, 2_200, 3_200]) {
      await scrollFiche(y);
      shown.push(ficheProgress());
    }

    expect(shown).toEqual([50, 100, 100]);
  });

  test('The progress bar stays under the native bar', async () => {
    await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM, ...IPHONE });
    // A bar drawn in the content leaves with it: jest moves nothing, so where it is drawn counts.
    const expectUnderTheBar = () => {
      const hidden = { includeHiddenElements: true };
      const content = within(screen.getByTestId('fiche-scroll'));
      expect(content.queryByTestId('fiche-progress', hidden)).toBeNull();
      // After the scroll view: the native screen finds it by its first child only.
      const order = screen.getAllByTestId(/^fiche-(scroll|progress)$/, hidden);
      expect(order.map((view) => view.props.testID)).toEqual(['fiche-scroll', 'fiche-progress']);
      expect(screen.getByTestId('fiche-progress', hidden)).toHaveStyle({
        position: 'absolute',
        top: IPHONE.headerHeight,
        left: 0,
        right: 0,
      });
    };
    expectUnderTheBar();

    await scrollFiche(1_000, { height: IPHONE.height });

    expectUnderTheBar();
  });
});

describe('What the native bars cover is not visible', () => {
  test('a fiche whose end is under the bars is not read when left without scrolling', async () => {
    const item = toRead();
    const app = await openFiche([item], serverWith({ ...item, read_status: 'in_progress' }));
    // The height of the recipe example, as laid out on the simulator.
    await layOutFiche({ templateBottom: 753, ...IPHONE });
    await scrollFiche(-116, { height: IPHONE.height, drag: false });

    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0 }]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/, lu$/);
  });

  test.each([
    ['just above what they cover', IPHONE_VISIBLE, [{ read_progress: 0 }, { read_progress: 1 }]],
    ['one point under it', IPHONE_VISIBLE + 1, [{ read_progress: 0 }]],
  ])('a fiche left without scrolling, its end %s', async (_name, templateBottom, bodies) => {
    const app = await openFiche([toRead()], serverWith(null));
    await layOutFiche({ templateBottom, ...IPHONE });

    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual(bodies);
  });

  test('the position goes from the top under the header to the end above what the bottom keeps', async () => {
    await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: IPHONE_VISIBLE + 2_000, ...IPHONE });

    const shown: unknown[] = [];
    for (const y of [884, 1_884, -116]) {
      await scrollFiche(y, { height: IPHONE.height });
      shown.push(ficheProgress());
    }

    expect(shown).toEqual([50, 100, 0]);
  });

  test('Reprendre may stop above the zero offset, under the header', async () => {
    await openFiche([inProgress(0.5)], serverWith(null));
    await layOutFiche({ templateBottom: IPHONE_VISIBLE + 100, ...IPHONE });
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Reprendre à 50 %' }));

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 50 - 116 })]);
    // Without it, React Native stops the command at zero: past the end of this fiche.
    expect(screen.getByTestId('fiche-scroll').props.scrollToOverflowEnabled).toBe(true);
  });

  test('Reprendre stays at the top of a fiche whose end now shows without scrolling', async () => {
    await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: 500, ...IPHONE });
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: -116 })]);
  });
});

describe('The position is recorded while reading and when leaving', () => {
  test('The position is recorded every five seconds while it changes', async () => {
    const app = await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });

    await scrollFiche(at(0.4));
    await settle(5_000);
    await settle(5_000);

    expect(progressBodies(app)).toEqual([{ read_progress: 0.4 }]);
  });

  test('The first lines scrolled keep the place at once', async () => {
    const held = readingServer(toRead());
    const app = await openFiche([held.item()], held.options);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await settle();
    const stopResuming = () => ficheMenu().queryByRole('button', { name: 'Ne plus reprendre' });
    expect(stopResuming()).toBeNull();

    await scrollFiche(at(0.03));
    await settle();
    expect(progressBodies(app)).toEqual([{ read_progress: 0 }, { read_progress: 0.03 }]);
    expect(stopResuming()).toBeVisible();

    // Once: what follows waits for the timer.
    await scrollFiche(at(0.1));
    await settle();
    expect(progressBodies(app)).toHaveLength(2);
  });

  test('A fiche left back at its very top has no place any more', async () => {
    const item = inProgress(0.2);
    const app = await renderApp({
      content: { items: [item] },
      ...serverWith({ ...item, read_progress: 0, read_progress_at: '2026-12-03T09:00:00Z' }),
    });
    await press(resumeCard()!);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });

    await scrollFiche(at(0.3));
    await scrollFiche(0);
    await goBack();
    await settle();

    expect(progressBodies(app).at(-1)).toEqual({ read_progress: 0 });
    expect(resumeCard()).toBeNull();
  });

  // Less than what is recorded otherwise: without it, the place would stay at 1 %.
  test('a few lines read, then left back at the top, keep no place either', async () => {
    const app = await openFiche([toRead()], unanswered);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await settle();
    await scrollFiche(at(0.007));
    await scrollFiche(at(0.001));
    await goBack();
    await settle();

    expect(await queuedBodies(app)).toEqual([{ read_progress: 0.001 }]);
    expectReadWithoutPlace();
    await pressTab('today');
    expect(resumeCard()).toBeNull();
  });

  test('A place is kept while its fiche shows its top, until it is left', async () => {
    const app = await renderApp({ content: { items: [inProgress(0.45)] }, ...unanswered });
    await press(resumeCard()!);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });

    await scrollFiche(at(0.003));
    await settle(10_000);
    expect(await app.queue.pending()).toEqual([]);
    await goBack();
    await settle();

    expect(await queuedBodies(app)).toEqual([{ read_progress: 0.003 }]);
    expect(resumeCard()).toBeNull();
  });

  // What the timer or the background recorded, without telling the screens around, they are told then.
  test('Left without network after a pause, the place shown is the last one', async () => {
    const app = await openFiche([toRead()], unanswered);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await settle();
    for (const position of [0.01, 0.1, 0.45]) {
      await scrollFiche(at(position));
    }
    await settle(5_000);
    await goBack();
    await settle();

    expect(await queuedBodies(app)).toEqual([{ read_progress: 0.45 }]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/, lu, laissé à 45 %$/);
    await press(row('Conférence Go'));
    expect(screen.getByRole('button', { name: 'Reprendre à 45 %' })).toBeVisible();
  });

  test.each([
    { back: 'at its very top', to: 0, told: /, lu$/ },
    { back: 'further', to: 0.6, told: /, lu, laissé à 60 %$/ },
  ])('left without network after the background, $back, it is told too', async ({ to, told }) => {
    await openFiche([inProgress(0.2)], unanswered);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(0.3));
    await scrollFiche(at(to));
    await goToBackground();
    await goBack();
    await settle();

    expect(row('Conférence Go').props.accessibilityLabel).toMatch(told);
  });

  // What this fiche recorded is told when it is left, never recorded again: the copy may have changed since.
  test.each([
    {
      other: 'read further',
      now: { read_progress: 0.8, read_progress_at: '2026-12-03T09:00:00Z' },
      told: /, lu, laissé à 80 %$/,
    },
    {
      other: 'put back to read',
      now: { read_status: 'to_read', read_progress: 0, read_progress_at: null } as const,
      told: /^(?!.*, lu)/,
    },
  ])('Leaving a fiche $other on the other iPhone meanwhile changes nothing', async (meanwhile) => {
    const item = inProgress(0.1);
    const app = await openFiche([item], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(0.45));
    await settle(5_000);
    await app.syncs({ items: [{ ...item, ...meanwhile.now }] });

    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0.45 }]);
    expect(await app.queue.pending()).toEqual([]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(meanwhile.told);
  });

  test('a short fiche left without network after the background has no place', async () => {
    await openFiche([inProgress(0.2)], unanswered);
    await layOutFiche({ templateBottom: 400 });
    await goToBackground();
    await goBack();
    await settle();

    expectReadWithoutPlace();
    await pressTab('today');
    expect(resumeCard()).toBeNull();
  });

  test('Leaving the fiche records its position', async () => {
    const item = inProgress(0.1);
    const app = await openFiche(
      [item],
      serverWith({ ...item, read_progress: 0.62, read_progress_at: '2026-12-03T09:00:00Z' }),
    );
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });

    await scrollFiche(at(0.62));
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0.62 }]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/lu, laissé à 62 %$/);
    expect(within(row('Conférence Go')).getByText('62 %')).toBeVisible();
    expect(within(row('Conférence Go')).getByLabelText('Lu')).toBeVisible();
  });

  test('Reaching 95 % reads the fiche at once', async () => {
    const app = await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    expect(screen.queryByText('Lu ✓')).toBeNull();

    await scrollFiche(at(0.96));

    expect(progressBodies(app)).toEqual([{ read_progress: 0.96 }]);
    expect(screen.getByText('Lu ✓')).toBeVisible();
  });

  test('A fiche whose end shows without scrolling is read when left', async () => {
    const item = anAnalysedItem(genericExample(), { title: 'Conférence Go' });
    const app = await openFiche(
      [item],
      serverWith({
        ...item,
        read_status: 'read',
        read_progress: 1,
        read_at: '2026-12-03T09:00:00Z',
      }),
    );
    await layOutFiche({ templateBottom: 500 });

    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0 }, { read_progress: 1 }]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/, lu$/);
  });

  test('a position measured on a fiche replaced by a sync is never sent with the new one', async () => {
    const item = inProgress(0.1);
    const app = await openFiche([item], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(0.4));

    // A sync brings the item analysed again: another fiche, read from its start (RG-62).
    await app.syncs({
      items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z', read_progress: 0 }],
    });
    await settle(5_000);
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
  });

  test('opening a sheet of the fiche is not leaving it', async () => {
    const item = anAnalysedItem(genericExample(), { title: 'Conférence Go' });
    const app = await openFiche([item], serverWith(null));
    await layOutFiche({ templateBottom: 500 });

    await chooseFromMenu('Corriger…');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    // From its header: its categories, then its type.
    for (const name of [/^Ranger, /, /^Type, /]) {
      await press(within(screen.getByTestId('fiche-header')).getByRole('button', { name }));
      expect(app.pathname()).toBe(`/filing/${item.id}`);
      await press(screen.getByRole('button', { name: 'Annuler' }));
    }
    await chooseFromMenu('Annoter');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(progressBodies(app)).toEqual([{ read_progress: 0 }]);

    await goBack();
    await settle();
    expect(progressBodies(app)).toEqual([{ read_progress: 0 }, { read_progress: 1 }]);
  });

  test('going to the background while a sheet of the fiche is shown records the position', async () => {
    const app = await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(0.4));
    await chooseFromMenu('Corriger…');

    await goToBackground();

    expect(progressBodies(app)).toEqual([{ read_progress: 0.4 }]);
  });

  test('A read item stays read when scrolled back', async () => {
    const item = anAnalysedItem(genericExample(), {
      title: 'Conférence Go',
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-11-25T08:00:00Z',
    });
    const app = await openFiche([item], serverWith({ ...item, read_progress: 0.3 }));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await scrollFiche(at(1));

    await scrollFiche(at(0.3));
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0.3 }]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/, lu$/);
  });
});

describe('Reopening a fiche in progress offers to resume', () => {
  test('Reprendre scrolls to the position', async () => {
    await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: at(0.4) })]);
    expect(screen.queryByRole('button', { name: 'Reprendre à 40 %' })).toBeNull();
  });

  // The offer is over the content: the template keeps its place whatever its height.
  test('The height of the offer does not move the position resumed', async () => {
    await openFiche([inProgress(0.5)], serverWith(null));
    await layOutFiche({ templateBottom: IPHONE_VISIBLE + 100, ...IPHONE });

    const y = await resume('Reprendre à 50 %');
    expect(screen.queryByTestId('fiche-resume')).toBeNull();
    await scrollFiche(y, { height: IPHONE.height, drag: false });

    expect(y).toBe(50 - IPHONE.headerHeight);
    expect(ficheProgress()).toBe(50);
  });

  test('Nothing moves when the offer leaves', async () => {
    await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    const scroll = () => screen.getByTestId('fiche-scroll');
    const content = () => ({
      parts: screenText(scroll()),
      style: styleOf({ props: { style: scroll().props.contentContainerStyle } } as never),
    });
    // Laid over the fiche, not in it: nothing of the content depends on it.
    expect(screen.getByTestId('fiche-resume')).toBeVisible();
    expect(within(scroll()).queryByTestId('fiche-resume')).toBeNull();
    const before = content();

    await scrollFiche(12);

    expect(screen.queryByTestId('fiche-resume')).toBeNull();
    expect(content()).toEqual(before);
  });

  test('Resuming near the end does not read the fiche', async () => {
    const app = await openFiche([inProgress(0.946)], serverWith(null));
    await layOutFiche({ templateBottom: IPHONE_VISIBLE + 100, ...IPHONE });

    const y = await resume('Reprendre à 95 %');
    await scrollFiche(y, { height: IPHONE.height, drag: false });
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/lu, laissé à 95 %$/);
  });

  test('Leaving while the fiche goes back keeps the position', async () => {
    const app = await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    await resume('Reprendre à 40 %');

    // On its way there, moved by the app.
    await scrollFiche(at(0.05), { drag: false });
    expect(ficheProgress()).toBe(40);
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
    expect(row('Conférence Go').props.accessibilityLabel).toMatch(/lu, laissé à 40 %$/);
  });

  test('A finger that stops the way back reads from there after a screen', async () => {
    await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: TEN_SCREENS });
    const span = TEN_SCREENS - 800;
    await resume('Reprendre à 40 %');
    await scrollFiche(0.04 * span, { drag: false });

    // The finger stops it there, then goes on by less than a screen, then by the whole of it.
    await scrollFiche(0.06 * span);
    await scrollFiche(0.06 * span + 600);
    expect(ficheProgress()).toBe(40);
    await scrollFiche(0.04 * span + 800);

    expect(ficheProgress()).toBe(Math.round((0.04 + 800 / span) * 100));
  });

  test('the reading counts again once the fiche is back at its position', async () => {
    await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    const y = await resume('Reprendre à 40 %');
    await scrollFiche(at(0.05), { drag: false });
    await scrollFiche(y, { drag: false });

    await scrollFiche(at(0.42));

    expect(ficheProgress()).toBe(42);
  });

  test('The offer goes with its ✕ or a scroll', async () => {
    await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Fermer la reprise' }));
    expect(screen.queryByRole('button', { name: 'Reprendre à 40 %' })).toBeNull();
    await goBack();

    await press(row('Conférence Go'));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();
    await scrollFiche(100);
    expect(screen.queryByRole('button', { name: 'Reprendre à 40 %' })).toBeNull();

    expect(scrollCommands()).not.toContainEqual(expect.objectContaining({ y: at(0.4) }));
  });

  test('A fiche pulled down at its top keeps its place and the offer', async () => {
    const app = await renderApp({ content: { items: [inProgress(0.85)] }, ...serverWith(null) });
    await press(resumeCard()!);
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM, ...IPHONE });

    await pullDown();
    await pullDown();
    expect(screen.getByRole('button', { name: 'Reprendre à 85 %' })).toBeVisible();
    expect(ficheProgress()).toBe(85);
    await settle(10_000);
    await goToBackground();
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
    expect(resumeCard()).toBeVisible();
  });

  test('A fiche pulled down, then scrolled, is read from there', async () => {
    const app = await openFiche([inProgress(0.85)], serverWith(null));
    await layOutFiche({ templateBottom: IPHONE_VISIBLE + 2_000, ...IPHONE });

    await pullDown();
    // The same finger, or another: iOS tells no other start for the first.
    await scrollFiche(600 - IPHONE.headerHeight, { height: IPHONE.height, drag: false });
    expect(screen.queryByRole('button', { name: 'Reprendre à 85 %' })).toBeNull();
    expect(ficheProgress()).toBe(30);
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: 0.3 }]);
  });

  test('a fiche scrolled, then pulled down at its top, has no place any more', async () => {
    const app = await renderApp({ content: { items: [inProgress(0.85)] }, ...unanswered });
    await press(resumeCard()!);
    await layOutFiche({ templateBottom: IPHONE_VISIBLE + 2_000, ...IPHONE });

    await scrollFiche(600 - IPHONE.headerHeight, { height: IPHONE.height });
    await pullDown();
    await goBack();
    await settle();

    expect(await queuedBodies(app)).toEqual([{ read_progress: 0 }]);
    expect(resumeCard()).toBeNull();
  });

  test('a fiche whose end shows without scrolling keeps the offer when pulled down', async () => {
    const app = await openFiche([inProgress(0.4)], serverWith(null));
    await layOutFiche({ templateBottom: 500, ...IPHONE });

    await pullDown();
    expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();
    await goBack();
    await settle();

    // Its end was seen (RG-76).
    expect(progressBodies(app)).toEqual([{ read_progress: 1 }]);
  });

  test('The offer goes when the fiche is analysed again', async () => {
    const item = inProgress(0.4);
    const app = await openFiche([item], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();

    // Another analysis, its position back to the start (RG-62).
    await app.syncs({
      items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z', read_progress: 0 }],
    });

    expect(screen.queryByRole('button', { name: /^Reprendre à/ })).toBeNull();
    expect(ficheProgress()).toBe(0);
    await goBack();
    await settle();
    expect(progressBodies(app)).toEqual([]);
  });

  test.each(['Ne plus reprendre', 'Marquer comme non lu'])(
    'The offer goes once the place is no longer kept: « %s »',
    async (action) => {
      await openFiche([inProgress(0.4)], unanswered);
      await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
      expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();

      await chooseFromMenu(action);
      await settle();

      expect(screen.queryByRole('button', { name: /^Reprendre à/ })).toBeNull();
    },
  );

  test('a position of the timer tells the screens around only when the status changes', async () => {
    const app = await openFiche([inProgress(0.1)], serverWith(null));
    await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
    app.writes.networkOff = true;
    let told = 0;
    const stop = app.engine.onApplied(() => {
      told += 1;
    });

    await scrollFiche(at(0.4));
    await settle(5_000);
    expect(told).toBe(0);
    expect((await app.queue.pending()).map((write) => write.body)).toEqual([
      { read_progress: 0.4 },
    ]);

    await scrollFiche(at(0.96));
    expect(told).toBeGreaterThan(0);
    stop();
  });
});
