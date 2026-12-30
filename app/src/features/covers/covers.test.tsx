// The cover of an item, or its ink pattern, where the app shows it (RG-147, art-direction design
// D7): the card of Aujourd'hui, the row of the Bibliothèque and the fiche, on the app's real routes,
// or a card and a row drawn alone from a real copy.
import { render } from '@testing-library/react-native';
import { cleanup, fireEvent, screen } from 'expo-router/testing-library';
import { act, type ReactNode } from 'react';
import { Dimensions, StyleSheet, useColorScheme, View } from 'react-native';

import {
  anAnalysedItem,
  genericExample,
  openFiche,
  techArticleFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { NO_GESTURES, setFontScale, showEntries } from '@/features/library/__fixtures__/entries';
import { ItemRow } from '@/features/library/ItemRow';
import {
  aCategory,
  aCover,
  anAsset,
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
import { ItemCard } from '@/features/today/ItemCard';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  categoryIconIn,
  chooseFromMenu,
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
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { hidden, pictureIn } from './__fixtures__/picture';
import { CoverImage } from './CoverImage';

type Root = Parameters<typeof within>[0];

const { sizes } = tokens;
const DEV = aCategory(1, 'Dev');
const C1 = aCover('C1');
const TITLE = 'Spring Boot 4';
/** The frame of a fiche without cover: lower than the 16:9 of a cover. */
const BAND = 5 / 2;
const WIDTH = Dimensions.get('window').width;
const IMAGE_MISSING = 'Image disponible avec le réseau';

/** The largest standard text size of iOS, then its first and last accessibility sizes. */
const LARGEST_STANDARD = 1.353;
const ACCESSIBILITY_SIZES = [1.786, 3.571];

const frameIn = (root: Root) => within(root).queryByTestId('cover', hidden);
const imageIn = (root: Root) => within(root).queryByTestId('cover-image', hidden);
const patternIn = (root: Root) => within(root).queryByTestId('ink-pattern-image', hidden);

function drawn<T>(found: T | null): T {
  if (found === null) {
    throw new Error('No cover is drawn');
  }
  return found;
}

const failToLoad = (root: Root) =>
  fireEvent(drawn(imageIn(root)), 'error', { nativeEvent: { error: 'offline' } });

const card = () => inTab('today').getByTestId('reading-card');
const row = () => inLibraryList().getByTestId('item-row');
const fiche = () => screen.getByTestId('fiche-scroll');

const drawCard = (entry: LibraryEntry) => (
  <ItemCard entry={entry} takesFocus={false} onAction={() => undefined} />
);
const drawRow = (entry: LibraryEntry) => <ItemRow entry={entry} q="" gestures={NO_GESTURES} />;

/** Draws one card, or one row, for each item of a new copy, instead of what was drawn. */
async function drawAlone(
  items: Item[],
  draw: (entry: LibraryEntry) => ReactNode,
  categories = [DEV],
): Promise<void> {
  await cleanup();
  await showEntries({ items, categories }, draw);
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

beforeEach(async () => {
  jest.mocked(useColorScheme).mockReturnValue('light');
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The app shows the cover, or the pattern of the item, in one place', () => {
  const source = {
    uri: `${TEST_SERVER_URL}/api/assets/C1`,
    headers: { Authorization: `Bearer ${TEST_TOKEN}` },
    cache: 'force-cache',
  };

  test('A card shows the cover of its item', async () => {
    const link = { title: TITLE, category_id: 1, cover: C1 };
    await renderApp({ content: { items: [anItem(link), anItem(link)], categories: [DEV] } });

    // The one in front, then the next, drawn already: each behind its title.
    const cards = inTab('today').getAllByTestId('reading-card', hidden);
    expect(cards).toHaveLength(2);
    for (const shown of cards) {
      expect(drawn(imageIn(shown)).props.source).toEqual(source);
      expect(styleOf(drawn(frameIn(shown)))).toMatchObject(StyleSheet.absoluteFill);
      expect(within(shown).getByText('Dev', hidden)).toBeTruthy();
      expect(categoryIconIn(shown)?.symbol).toBe('folder');
    }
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

  test.each(['light', 'dark'] as const)(
    'a cover the colour of what carries it is seen by its edge, in the %s theme',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      for (const cover of [C1, null]) {
        await drawAlone([anItem({ title: TITLE, category_id: 1, cover })], (entry) =>
          (['row', 'card', 'review'] as const).map((place) => (
            <CoverImage
              key={place}
              id={entry.summary.id}
              cover={cover}
              kind={entry.summary.kind}
              colour={entry.category?.color}
              place={place}
            />
          )),
        );

        const frames = screen.getAllByTestId('cover', hidden);
        expect(frames).toHaveLength(3);
        expect(screen.queryAllByTestId('cover-image', hidden)).toHaveLength(cover === null ? 0 : 3);
        for (const frame of frames) {
          expect(styleOf(frame)).toMatchObject({
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: tokens.colors[scheme].border,
          });
        }
      }
    },
  );

  test('The fiche of a link shows its cover on top', async () => {
    await openFiche([
      anAnalysedItem(techArticleFiche(), {
        title: TITLE,
        cover: aCover('C1', { width: 450, height: 800 }),
      }),
    ]);

    expect(drawn(imageIn(fiche())).props).toMatchObject({ source, resizeMode: 'cover' });
    expect(styleOf(drawn(frameIn(fiche()))).height).toBe(WIDTH / (16 / 9));
    const parts = within(fiche())
      .getAllByTestId(/^(cover|fiche-header)$/, hidden)
      .map((part) => part.props.testID);
    expect(parts).toEqual(['cover', 'fiche-header']);
    // In its place, but not in what cuts the image: the image passes behind it.
    expect(within(frameIn(fiche())!).getByTestId('ink-line', hidden)).toBeTruthy();
    const cut = within(fiche()).getByTestId('cover-frame', hidden);
    expect(within(cut).queryByTestId('ink-line', hidden)).toBeNull();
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

    expect(styleOf(drawn(frameIn(fiche()))).height).toBe(WIDTH / 2);
  });

  test('An item without cover shows its ink pattern', async () => {
    const dev = aCategory(1, 'Dev', { display_color: '#3F71D3' });
    const link = (title: string, overrides: Partial<Item> = {}) =>
      anAnalysedItem(techArticleFiche(), { title, category_id: 1, ...overrides });
    const items: [Item, string][] = [
      [link('Sans image'), 'link'],
      [beforeCovers(link('Copié avant')), 'link'],
      [link('Une note', { kind: 'note', url: null }), 'note.text'],
      [link('Réservé', { is_private: true }), 'link'],
    ];
    const onDev = { fill: '#34587C', curves: '#FFFFFF', icon: '#FFFFFF' };
    const layers = ['ink-pattern', 'icon'];
    const expectNoImage = () => {
      expect(screen.queryAllByTestId('cover-image', hidden)).toEqual([]);
    };

    for (const [draw, button, frame] of [
      [drawCard, 'reading-card', StyleSheet.absoluteFill],
      [drawRow, 'item-row', { width: sizes.target, height: sizes.target }],
    ] as const) {
      await drawAlone(
        items.map(([item]) => item),
        draw,
        [dev],
      );
      for (const [{ title }, symbol] of items) {
        const [shown] = screen
          .getAllByTestId(button)
          .filter((node) => String(node.props.accessibilityLabel).startsWith(title));
        expect(pictureIn(shown!)).toMatchObject({
          layers,
          drawing: { ...onDev, symbols: [symbol] },
        });
        expect(styleOf(drawn(frameIn(shown!)))).toMatchObject(frame);
      }
      expectNoImage();
    }
    for (const [item, symbol] of items) {
      await openFiche([item], { content: { categories: [dev] } });
      expect(within(fiche()).getByRole('header', { name: item.title })).toBeVisible();
      expect(pictureIn(fiche())).toMatchObject({
        layers,
        drawing: { ...onDev, symbols: [symbol] },
      });
      expect(styleOf(drawn(frameIn(fiche()))).height).toBe(WIDTH / BAND);
      expect(within(frameIn(fiche())!).getByTestId('ink-line', hidden)).toBeTruthy();
      expectNoImage();
    }
  });

  test('An item without category shows its pattern on teal', async () => {
    await drawAlone([anItem({ title: TITLE })], drawCard);

    const shown = pictureIn(screen.getByTestId('reading-card')).drawing;
    expect(shown).toMatchObject({ fill: tokens.colors.light.accent, symbols: ['link'] });
    expect(contrast(String(shown.icon), String(shown.fill))).toBeGreaterThanOrEqual(4.5);
  });

  const capturedImage = (overrides: Partial<Item>) =>
    anAnalysedItem(genericExample(), {
      title: 'Plan du métro',
      kind: 'image',
      url: null,
      category_id: 1,
      assets: [anAsset('A1')],
      ...overrides,
    });

  test('A captured image keeps its own image on its fiche', async () => {
    for (const cover of [C1, null]) {
      await openFiche([capturedImage({ cover })], { content: { categories: [DEV] } });

      const [shown, ...others] = within(fiche()).getAllByTestId('item-image');
      expect(others).toEqual([]);
      await fireEvent(shown!, 'load', {
        nativeEvent: { source: { uri: '', width: 100, height: 100 } },
      });
      expect(shown).toBeVisible();
      expect(shown!.props.source).toMatchObject({ uri: `${TEST_SERVER_URL}/api/assets/A1` });
      for (const testID of ['cover', 'cover-image', 'ink-pattern', 'ink-line']) {
        expect(within(fiche()).queryByTestId(testID, hidden)).toBeNull();
      }

      await goBack();
      const { layers, drawing } = pictureIn(row());
      expect(drawing).toMatchObject({ fill: DEV.display_color, symbols: ['photo'] });
      expect(layers.includes('cover-image')).toBe(cover !== null);
      expect(imageIn(row())?.props.source).toEqual(cover === null ? undefined : source);
    }
  });

  test('a card shows the cover of a captured image, never the image itself', async () => {
    const image = capturedImage({ cover: C1 });
    await renderApp({ content: { items: [image], categories: [DEV] } });

    expect(drawn(imageIn(card())).props.source).toEqual(source);
    expect(within(card()).queryByTestId('item-image', hidden)).toBeNull();
  });

  test('Thumbnails leave their room to the largest texts', async () => {
    const link = { title: TITLE, category_id: 1 };
    const items = [
      anAnalysedItem(techArticleFiche(), { ...link, cover: C1 }),
      anAnalysedItem(techArticleFiche(), link),
    ];
    const places = () => screen.queryAllByTestId(/^(cover|ink-pattern)$/, hidden).length;
    for (const draw of [drawCard, drawRow]) {
      await drawAlone(items, draw);
      await setFontScale(LARGEST_STANDARD);
      // The pattern is under the image too, until it comes.
      expect(places()).toBe(4);
      for (const size of ACCESSIBILITY_SIZES) {
        await setFontScale(size);
        expect(places()).toBe(0);
      }
      await setFontScale(1);
    }

    for (const item of items) {
      await openFiche([item]);
      for (const size of ACCESSIBILITY_SIZES) {
        await setFontScale(size);
        expect(imageIn(fiche()) !== null).toBe(item.cover !== null);
        expect(patternIn(fiche())).not.toBeNull();
      }
      await setFontScale(1);
    }
  });
});

describe('An item keeps its own ink pattern', () => {
  test('The same item has the same pattern everywhere', async () => {
    const item = anAnalysedItem(techArticleFiche(), { title: TITLE });
    const everywhere = async () => {
      const onCard = pictureIn(card()).drawing;
      await openList({ kind: 'all' });
      const onRow = pictureIn(row()).drawing;
      await press(row());
      const onFiche = pictureIn(fiche()).drawing;
      // As large on the large card; half in a small frame, which shows more of the curves.
      expect([onCard.width, onRow.width]).toEqual([onFiche.width, onFiche.width / 2]);
      return [onCard.pattern, onRow.pattern, onFiche.pattern];
    };
    const app = await renderApp({
      content: { items: [item] },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    const [first, ...others] = await everywhere();
    expect(others).toEqual([first, first]);

    // Opened, it is read: to read again, or it has no card any more.
    await settle();
    await chooseFromMenu('Marquer comme non lu');
    await settle();

    // Offline, on what the copy holds.
    await renderApp({ relaunch: app, server: offline });
    expect(await everywhere()).toEqual([first, first, first]);
  });

  test('a frame cuts its picture, and only a small one draws the curves half as large', async () => {
    const item = { id: 'I1', cover: null, kind: 'link', colour: null } as const;
    const places = ['card', 'row', 'review'] as const;
    await render(
      <>
        {places.map((place) => (
          <View key={place} testID={place}>
            <CoverImage {...item} place={place} />
          </View>
        ))}
      </>,
    );

    const widths = places.map((place) => {
      const shown = screen.getByTestId(place);
      expect(styleOf(drawn(frameIn(shown)))).toMatchObject({
        overflow: 'hidden',
        borderRadius: tokens.radius.tile,
      });
      return pictureIn(shown).drawing.width;
    });
    const [, , large] = widths;
    expect(widths).toEqual([large! / 2, large! / 2, large]);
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

      expect(pictureIn(shown()).drawing.symbols).toEqual(['link']);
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

  test('a cover stands over the drawing the item has without one, and leaves it when it fails', async () => {
    const without = anAnalysedItem(techArticleFiche(), { title: TITLE, category_id: 1 });
    const layers = ['ink-pattern', 'icon'];
    const expectTheSame = async (show: (item: Item) => Promise<unknown>, shown: () => Root) => {
      await show(without);
      const { drawing } = pictureIn(shown());

      await show({ ...without, cover: C1 });
      // The image goes last, over the whole of the frame.
      expect(pictureIn(shown())).toEqual({ layers: [...layers, 'cover-image'], drawing });
      expect(styleOf(drawn(imageIn(shown())))).toMatchObject(StyleSheet.absoluteFill);

      await failToLoad(shown());
      expect(pictureIn(shown())).toEqual({ layers, drawing });
    };

    await expectTheSame(
      (item) => drawAlone([item], drawCard),
      () => screen.getByTestId('reading-card'),
    );
    await expectTheSame(
      (item) => drawAlone([item], drawRow),
      () => screen.getByTestId('item-row'),
    );
    await expectTheSame((item) => openFiche([item], { content: { categories: [DEV] } }), fiche);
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
      expect(screen.getAllByTestId('ink-pattern', hidden)).toHaveLength(2);
      for (const testID of ['cover', 'cover-image', 'ink-pattern', 'ink-pattern-image']) {
        expect(screen.queryByTestId(testID)).toBeNull();
      }
    }
  });

  test('VoiceOver never meets what is on top of a fiche', async () => {
    const item = anAnalysedItem(techArticleFiche(), { title: TITLE });
    for (const cover of [C1, null]) {
      await openFiche([{ ...item, cover }]);

      expect(imageIn(fiche()) !== null).toBe(cover !== null);
      for (const testID of ['cover', 'cover-frame', 'cover-picture', 'cover-image', 'ink-line']) {
        expect(within(fiche()).queryByTestId(testID)).toBeNull();
      }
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
    expect(frame.height).toBe(WIDTH / (16 / 9));
    await layOutFiche({ templateBottom: 3_000 });
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));
    // « J'ai lu » floats over the bottom of what is seen: 52 points of it, and 16 under it.
    const seen = 800 - (52 + 16);
    expect(scrollCommands()).toEqual([
      expect.objectContaining({ y: expect.closeTo(0.4 * (3_000 - seen), 5) }),
    ]);

    await fireEvent(drawn(imageIn(fiche())), 'load', {
      nativeEvent: { source: { uri: '', width: 100, height: 100 } },
    });
    expect(styleOf(drawn(frameIn(fiche())))).toEqual(frame);
    expect(scrollCommands()).toEqual([]);
    expect(ficheProgress()).toBe(40);
  });

  test('A cover that comes during the reading waits for the next opening', async () => {
    const item = reading();
    const app = await openFiche([item], accepted);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    const band = styleOf(drawn(frameIn(fiche())));
    expect(band.height).toBe(WIDTH / BAND);

    await app.syncs({ items: [{ ...item, cover: C1 }] });
    expect(imageIn(fiche())).toBeNull();
    expect(patternIn(fiche())).not.toBeNull();
    expect(styleOf(drawn(frameIn(fiche())))).toEqual(band);

    await goBack();
    await press(row());
    expect(imageIn(fiche())).not.toBeNull();
    expect(styleOf(drawn(frameIn(fiche()))).height).toBe(WIDTH / (16 / 9));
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
    expect(imageIn(fiche())).toBeNull();

    await app.syncs({ items: [{ ...item, cover: C1 }] });
    expect(imageIn(fiche())).not.toBeNull();

    // And it stays when the fiche comes.
    const analysed = { ...item, status: 'analyzed', cover: C1 } as const;
    await app.syncs({ items: [anAnalysedItem(genericExample(), analysed)] });
    expect(screen.getByTestId('fiche-template')).toBeVisible();
    expect(imageIn(fiche())).not.toBeNull();
  });
});
