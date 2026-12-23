// The cover of a link where the app shows it (RG-147, item-covers design D9): the card of
// Aujourd'hui, the row of the Bibliothèque and the fiche, on the app's real routes, or a card and a
// row drawn alone from a real copy.
import { cleanup, fireEvent, screen } from 'expo-router/testing-library';
import { act, type ReactNode } from 'react';

import {
  anAnalysedItem,
  genericExample,
  openFiche,
  techArticleFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { setFontScale, showEntries } from '@/features/library/__fixtures__/entries';
import { ItemRow } from '@/features/library/ItemRow';
import {
  aCategory,
  aCover,
  anItem,
  beforeCovers,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import {
  answers,
  TEST_SERVER_URL,
  TEST_TOKEN,
  type FakeSyncServer,
} from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { LibraryEntry } from '@/features/offline/queries';
import { DEFAULT_GESTURES } from '@/features/offline/useGestures';
import { ItemCard } from '@/features/today/ItemCard';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  categoryIconIn,
  ficheProgress,
  goBack,
  inLibraryList,
  inTab,
  layOutFiche,
  openList,
  press,
  renderApp,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  within,
  type App,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

type Root = Parameters<typeof within>[0];

const { sizes } = tokens;
const DEV = aCategory(1, 'Dev');
const C1 = aCover('C1');
const TITLE = 'Spring Boot 4';
const IMAGE_MISSING = 'Image disponible avec le réseau';

/** The largest standard text size of iOS, then its first and last accessibility sizes. */
const LARGEST_STANDARD = 1.353;
const ACCESSIBILITY_SIZES = [1.786, 3.571];

/** Covers are hidden from VoiceOver, so from the queries too. */
const hidden = { includeHiddenElements: true };
const frameIn = (root: Root) => within(root).queryByTestId('cover', hidden);
const imageIn = (root: Root) => within(root).queryByTestId('cover-image', hidden);

function drawn<T>(found: T | null): T {
  if (found === null) {
    throw new Error('No cover is drawn');
  }
  return found;
}

/** The symbols drawn in the place of the image. */
const symbolsIn = (root: Root) =>
  drawn(frameIn(root))
    .queryAll((node) => /SymbolModule/.test(node.type))
    .map((node) => node.props.name);

const failToLoad = (root: Root) =>
  fireEvent(drawn(imageIn(root)), 'error', { nativeEvent: { error: 'offline' } });

const card = () => inTab('today').getByTestId('reading-card');
const row = () => inLibraryList().getByTestId('item-row');
const fiche = () => screen.getByTestId('fiche-scroll');

const drawCard = (entry: LibraryEntry) => (
  <ItemCard entry={entry} gestures={DEFAULT_GESTURES.item} reducedMotion />
);
const drawRow = (entry: LibraryEntry) => <ItemRow entry={entry} q="" />;

/** Draws one card, or one row, for each item of a new copy, instead of what was drawn. */
async function drawAlone(items: Item[], draw: (entry: LibraryEntry) => ReactNode): Promise<void> {
  await cleanup();
  await showEntries({ items, categories: [DEV] }, draw);
}

const offline = (server: FakeSyncServer) => {
  server.fallback = () => answers.noAnswer();
};

/** A sync that succeeds a minute after the last one: the clock of the tests stands still. */
async function syncsLater(app: App): Promise<void> {
  app.clock.ms += 60_000;
  await app.syncs({});
}

/** A sync the server fails, a minute after the last one. */
async function failsToSync(app: App): Promise<void> {
  app.clock.ms += 60_000;
  app.server.answer(answers.status(500));
  await act(() => app.engine.sync());
  await settle();
  expect(app.engine.getState().kind).toBe('failed');
}

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The app shows the cover where the item already stands', () => {
  const source = {
    uri: `${TEST_SERVER_URL}/api/assets/C1`,
    headers: { Authorization: `Bearer ${TEST_TOKEN}` },
    cache: 'force-cache',
  };

  test('A card shows the cover of its item', async () => {
    await renderApp({
      content: { items: [anItem({ title: TITLE, category_id: 1, cover: C1 })], categories: [DEV] },
    });

    expect(drawn(imageIn(card())).props.source).toEqual(source);
    expect(styleOf(drawn(frameIn(card())))).toMatchObject({ width: sizes.row, height: sizes.row });
    expect(within(card()).getByText('Dev')).toBeVisible();
    expect(categoryIconIn(card())?.symbol).toBe('folder');
  });

  test('A row shows the cover of its item', async () => {
    await drawAlone([anItem({ title: TITLE, category_id: 1, cover: C1 })], drawRow);

    const shown = screen.getByTestId('item-row');
    expect(drawn(imageIn(shown)).props.source).toEqual(source);
    expect(styleOf(drawn(frameIn(shown)))).toMatchObject({
      width: sizes.target,
      height: sizes.target,
    });
    const parts = within(shown)
      .getAllByTestId(/^(category-icon|row-texts|cover)$/, hidden)
      .map((part) => part.props.testID);
    expect(parts).toEqual(['category-icon', 'row-texts', 'cover']);
    expect(categoryIconIn(shown)?.symbol).toBe('folder');
  });

  test('The fiche of a link shows its cover on top', async () => {
    await openFiche([
      anAnalysedItem(techArticleFiche(), {
        title: TITLE,
        cover: aCover('C1', { width: 450, height: 800 }),
      }),
    ]);

    expect(drawn(imageIn(fiche())).props).toMatchObject({ source, resizeMode: 'cover' });
    expect(styleOf(drawn(frameIn(fiche()))).aspectRatio).toBe(16 / 9);
    const parts = within(fiche())
      .getAllByTestId(/^(cover|fiche-header)$/, hidden)
      .map((part) => part.props.testID);
    expect(parts).toEqual(['cover', 'fiche-header']);
    // Not a button: nothing is larger than what is shown.
    expect(within(fiche()).queryByRole('button', { name: "Agrandir l'image" })).toBeNull();
  });

  test('a cover wider than 16:9 is shown whole on the fiche', async () => {
    await openFiche([
      anAnalysedItem(techArticleFiche(), {
        title: TITLE,
        cover: aCover('C1', { width: 800, height: 400 }),
      }),
    ]);

    expect(styleOf(drawn(frameIn(fiche()))).aspectRatio).toBe(2);
  });

  test('An item without cover is shown as before', async () => {
    const without = anAnalysedItem(techArticleFiche(), { title: 'Sans image' });
    const older = beforeCovers(anAnalysedItem(techArticleFiche(), { title: 'Copié avant' }));
    const expectNone = () => {
      expect(screen.queryAllByTestId('cover', hidden)).toEqual([]);
      expect(screen.queryAllByTestId('cover-image', hidden)).toEqual([]);
    };

    await drawAlone([without, older], drawCard);
    expect(screen.getAllByTestId('reading-card')).toHaveLength(2);
    expectNone();
    await drawAlone([without, older], drawRow);
    expect(screen.getAllByTestId('item-row')).toHaveLength(2);
    expectNone();
    for (const item of [without, older]) {
      await openFiche([item]);
      expect(within(fiche()).getByRole('header', { name: item.title })).toBeVisible();
      expectNone();
    }
  });

  test('Thumbnails leave their room to the largest texts', async () => {
    const item = anAnalysedItem(techArticleFiche(), { title: TITLE, cover: C1 });
    for (const [draw, button] of [
      [drawCard, 'reading-card'],
      [drawRow, 'item-row'],
    ] as const) {
      await drawAlone([item], draw);
      await setFontScale(LARGEST_STANDARD);
      expect(frameIn(screen.getByTestId(button))).not.toBeNull();
      for (const size of ACCESSIBILITY_SIZES) {
        await setFontScale(size);
        expect(frameIn(screen.getByTestId(button))).toBeNull();
      }
      await setFontScale(1);
    }

    await openFiche([item]);
    for (const size of ACCESSIBILITY_SIZES) {
      await setFontScale(size);
      expect(imageIn(fiche())).not.toBeNull();
    }
  });
});

describe('A cover that is not loaded says nothing', () => {
  test('Offline, a cover never seen leaves an icon', async () => {
    await renderApp({
      content: { items: [anAnalysedItem(techArticleFiche(), { title: TITLE, cover: C1 })] },
      server: offline,
    });
    const expectAnIcon = async (shown: () => Root) => {
      const frame = styleOf(drawn(frameIn(shown())));
      await failToLoad(shown());

      expect(symbolsIn(shown())).toEqual(['link']);
      expect(imageIn(shown())).toBeNull();
      // The same place, the same size: nothing moves.
      expect(styleOf(drawn(frameIn(shown())))).toEqual(frame);
      expect(screen.queryByText(IMAGE_MISSING)).toBeNull();
    };

    await expectAnIcon(card);
    await openList({ kind: 'all' });
    await expectAnIcon(row);
    await press(row());
    await expectAnIcon(fiche);
  });

  test('A cover is asked again once the network is back', async () => {
    const app = await renderApp({
      content: { items: [anItem({ title: TITLE, cover: C1 })] },
      server: offline,
    });
    await failToLoad(card());
    expect(imageIn(card())).toBeNull();

    await syncsLater(app);

    expect(imageIn(card())).not.toBeNull();
  });

  test('A cover that failed while the app was not offline is asked again', async () => {
    const app = await renderApp({ content: { items: [anItem({ title: TITLE, cover: C1 })] } });
    expect(app.engine.getState().kind).toBe('upToDate');
    await failToLoad(card());
    expect(imageIn(card())).toBeNull();

    await syncsLater(app);

    expect(imageIn(card())).not.toBeNull();
  });

  test('a cover that failed after a 500 waits for a sync that succeeds', async () => {
    const app = await renderApp({ content: { items: [anItem({ title: TITLE, cover: C1 })] } });
    await failsToSync(app);
    await failToLoad(card());

    await failsToSync(app);
    expect(imageIn(card())).toBeNull();

    await syncsLater(app);
    expect(imageIn(card())).not.toBeNull();
  });

  test('a cover asked again that fails again is asked after the next sync', async () => {
    const app = await renderApp({ content: { items: [anItem({ title: TITLE, cover: C1 })] } });
    await failToLoad(card());
    await syncsLater(app);
    await failToLoad(card());
    expect(imageIn(card())).toBeNull();

    await syncsLater(app);

    expect(imageIn(card())).not.toBeNull();
  });

  test('VoiceOver reads a card as before', async () => {
    const link = { title: TITLE, url: 'https://example.com/spring' };
    const items = [anItem({ ...link, cover: C1 }), anItem(link)];
    for (const [draw, button] of [
      [drawCard, 'reading-card'],
      [drawRow, 'item-row'],
    ] as const) {
      await drawAlone(items, draw);

      const labels = screen
        .getAllByTestId(button)
        .map((shown) => String(shown.props.accessibilityLabel));
      expect(labels).toHaveLength(2);
      expect(new Set(labels).size).toBe(1);
      expect(screen.getAllByTestId('cover-image', hidden)).toHaveLength(1);
      // Without the hidden elements, what VoiceOver finds.
      expect(screen.queryByTestId('cover')).toBeNull();
      expect(screen.queryByTestId('cover-image')).toBeNull();
    }
  });
});

describe('A cover never moves what is read (RG-76)', () => {
  const reading = (overrides: Partial<Item> = {}) =>
    anAnalysedItem(genericExample(), {
      title: 'Conférence Go',
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-01T08:00:00Z',
      ...overrides,
    });
  const accepted = {
    writes: (writes: { fallback: unknown }) => {
      writes.fallback = () => writeAnswers.ok({});
    },
  };

  test('The reading position is restored under a cover that comes late', async () => {
    await openFiche([reading({ cover: C1 })], accepted);
    // Laid out before the image has come: its place is already there.
    const frame = styleOf(drawn(frameIn(fiche())));
    expect(frame.aspectRatio).toBe(16 / 9);
    await layOutFiche({ templateBottom: 3_000 });
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));
    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 0.4 * (3_000 - 800) })]);

    await fireEvent(drawn(imageIn(fiche())), 'load', { nativeEvent: {} });
    expect(styleOf(drawn(frameIn(fiche())))).toEqual(frame);
    expect(scrollCommands()).toEqual([]);
    expect(ficheProgress()).toBe(40);
  });

  test('A cover that comes during the reading waits for the next opening', async () => {
    const item = reading();
    const app = await openFiche([item], accepted);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);

    await app.syncs({ items: [{ ...item, cover: C1 }] });
    expect(frameIn(fiche())).toBeNull();

    await goBack();
    await press(row());
    expect(imageIn(fiche())).not.toBeNull();
  });

  test('a cover that came since the last opening of a fiche is shown at this one', async () => {
    const item = reading();
    const app = await openFiche([item], accepted);
    await goBack();
    // The answer of that opening is still held, and drawn first at this one.
    await app.syncs({ items: [{ ...item, cover: C1 }] });

    await press(row());

    expect(imageIn(fiche())).not.toBeNull();
  });

  test('A cover that comes before there is a fiche shows at once', async () => {
    const item = anItem({ title: 'Tout juste capturé', status: 'extracted' });
    const app = await openFiche([item]);
    expect(frameIn(fiche())).toBeNull();

    await app.syncs({ items: [{ ...item, cover: C1 }] });
    expect(imageIn(fiche())).not.toBeNull();

    // And it stays when the fiche comes.
    const analysed = { ...item, status: 'analyzed', cover: C1 } as const;
    await app.syncs({ items: [anAnalysedItem(genericExample(), analysed)] });
    expect(screen.getByTestId('fiche-template')).toBeVisible();
    expect(imageIn(fiche())).not.toBeNull();
  });
});
