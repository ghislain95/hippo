// The fiche screen: what an item is, its notices, why it has no fiche, its image, its notes and
// its original (item-fiche, library), on the app's real routes (item-fiche design D17).
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { hidden } from '@/features/covers/__fixtures__/picture';
import {
  anAnalysedItem,
  genericExample,
  openFiche,
  READ_PREVIEW,
  techArticleFiche,
  UNREAD_PREVIEW,
} from '@/features/fiche/__fixtures__/fiche';
import { NO_BREAK_SPACE } from '@/features/fiche/texts';
import {
  aCategory,
  aContentType,
  aCover,
  anAsset,
  anItem,
  aTag,
  lastPage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { pressNext } from '@/features/today/__fixtures__/reading';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  chooseFromMenu,
  ficheMenu,
  goBack,
  inLibraryList,
  inTab,
  inTop,
  openList,
  layOutFiche,
  listedTitles,
  press,
  pressTab,
  renderApp,
  scrollCommands,
  scrollFiche,
  settle,
  textOf,
  topTitle,
  typeSearch,
  within,
  styleOf,
  type App,
} from '@/testing/renderApp';
import { movements } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';

/** Two presses in a row, before the app has drawn anything, as a finger does. */
const pressEvent = { stopPropagation: () => undefined, nativeEvent: {} };

const GONE = "Cet élément n'est plus dans ta bibliothèque.";

const redditPost = {
  title: 'Tuning sqlite',
  url: 'https://www.reddit.com/r/example/comments/abc123/tuning_sqlite/',
  site_name: 'Reddit · r/example',
  extraction_mode: 'fallback',
} as const;

const fiche = () => within(screen.getByTestId('fiche-scroll'));
const imageItem = () =>
  anItem({
    title: 'Capture d’écran',
    kind: 'image',
    url: null,
    site_name: null,
    assets: [anAsset('A1')],
  });
const original = () => screen.queryByRole('button', { name: "Ouvrir l'original" });

beforeEach(() => {
  // React Native's jest setup replaces Linking by functions that keep their calls between tests.
  jest.mocked(Linking.openURL).mockReset();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The fiche shows what the item is', () => {
  test('The header tells what the item is', async () => {
    const item = anAnalysedItem(techArticleFiche(), {
      title: 'Spring Boot 3.2 et les virtual threads',
      site_name: 'spring.io',
      category_id: 2,
      content_type: 'tech_article',
      reading_minutes: 8,
      tag_ids: [1, 2],
      is_pinned: true,
      read_status: 'read',
    });
    const app = await openFiche([item], {
      content: {
        categories: [aCategory(1, 'Dev'), aCategory(2, 'Java & Spring', { parent_id: 1 })],
        contentTypes: [aContentType('tech_article', 'Article technique')],
        tags: [aTag(1, 'java'), aTag(2, 'spring-boot')],
      },
    });

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('Dev › Java & Spring')).toBeVisible();
    expect(fiche().getByRole('header', { name: item.title })).toBeVisible();
    expect(fiche().getByText('spring.io · Article technique · 8 min')).toBeVisible();
    expect(fiche().getByText('java')).toBeVisible();
    expect(fiche().getByText('spring-boot')).toBeVisible();
    expect(fiche().getByText('Épinglé')).toBeVisible();
    expect(fiche().queryByText('Privé')).toBeNull();
  });

  test('The header shows the whole path of a category at any level', async () => {
    await openFiche([anAnalysedItem(techArticleFiche(), { category_id: 3 })], {
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Java & Spring', { parent_id: 1 }),
          aCategory(3, 'Spring Boot', { parent_id: 2 }),
        ],
      },
    });

    expect(fiche().getByText('Tech › Dev › Java & Spring › Spring Boot')).toBeVisible();
  });

  test('The header names the other categories', async () => {
    const item = anAnalysedItem(techArticleFiche(), {
      category_id: 2,
      secondary_category_ids: [3, 4],
    });
    await openFiche([item], {
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(2, 'IA', { parent_id: 9 }),
          aCategory(3, 'Dev', { parent_id: 9, position: 2 }),
          aCategory(4, 'Infra', { parent_id: 9, position: 1 }),
        ],
      },
    });

    expect(fiche().getByText('Tech › IA')).toBeVisible();
    expect(fiche().getByText('Aussi dans Infra, Dev')).toBeVisible();
  });

  test('the two lines of the header that open a sheet are 44 points high', async () => {
    const item = anAnalysedItem(techArticleFiche(), { category_id: 2, content_type: null });
    await openFiche([item], { content: { categories: [aCategory(2, 'IA')] } });

    for (const name of [/^Ranger, /, /^Type, /]) {
      const { minHeight } = styleOf(fiche().getByRole('button', { name }));
      expect(Number(minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
  });

  test('A private item shows its lock', async () => {
    await openFiche([
      anAnalysedItem(genericExample(), {
        title: 'Idée privée',
        kind: 'note',
        url: null,
        is_private: true,
        read_status: 'read',
      }),
    ]);

    expect(fiche().getByText('Privé')).toBeVisible();
    expect(fiche().queryByText('Épinglé')).toBeNull();
  });
});

describe('An item without category says it is to sort', () => {
  test('a failed item without category shows À trier above its title', async () => {
    await openFiche([
      anItem({ title: 'En échec', status: 'failed', last_error: 'too_long', category_id: null }),
    ]);

    expect(fiche().getByText('À trier')).toBeVisible();
  });

  test('an item with a category or still waiting for tonight shows no À trier', async () => {
    await openFiche([anItem({ title: 'Ce soir', status: 'extracted', category_id: null })]);
    expect(fiche().queryByText('À trier')).toBeNull();

    await openFiche([readyItemInCategory()], {
      content: { categories: [aCategory(1, 'Dev')] },
    });
    expect(fiche().getByText('Dev')).toBeVisible();
    expect(fiche().queryByText('À trier')).toBeNull();
  });
});

const readyItemInCategory = () =>
  anAnalysedItem(genericExample(), { title: 'Rangé', category_id: 1, read_status: 'read' });

describe('The fiche shows its notices', () => {
  const opened = (overrides: Partial<Item>) =>
    openFiche([anAnalysedItem(genericExample(), { read_status: 'read', ...overrides })]);

  test('A partial content is said with its reason', async () => {
    await opened({ content_ok: false, content_issue: "Seule l'introduction était lisible." });

    expect(fiche().getByText('Contenu partiel')).toBeVisible();
    expect(fiche().getByText("Seule l'introduction était lisible.")).toBeVisible();
    expect(fiche().getByText("Ouvre l'original pour la suite.")).toBeVisible();
  });

  test('A partial post of Reddit advises a screenshot', async () => {
    const partial = {
      extraction_mode: 'fallback',
      content_ok: false,
      content_issue: "Seule l'adresse était connue.",
    } as const;
    const advice = /partage une capture d'écran/;

    await opened({ ...partial, site_name: 'Reddit · r/example' });
    expect(fiche().getByText("Seule l'adresse était connue.")).toBeVisible();
    expect(fiche().getByText("Ouvre l'original pour la suite.")).toBeVisible();
    expect(textOf(fiche().getByText(advice))).toBe(
      `Hippo ne lit pas Reddit${NO_BREAK_SPACE}: partage une capture d'écran de la publication pour une fiche plus complète.`,
    );
    await tearDown();

    await opened({ ...partial, site_name: 'Reddit · r/example', assets: [READ_PREVIEW] });
    expect(fiche().getByText("Ouvre l'original pour la suite.")).toBeVisible();
    expect(textOf(fiche().getByText(advice))).toBe(
      `Hippo n'a que l'aperçu de cette publication${NO_BREAK_SPACE}: partage une capture d'écran pour une fiche plus complète.`,
    );
    await tearDown();

    await opened({ ...partial, site_name: 'example.com' });
    expect(fiche().getByText("Ouvre l'original pour la suite.")).toBeVisible();
    expect(fiche().queryByText(advice)).toBeNull();
  });

  test('A truncated content is said', async () => {
    await opened({ content_truncated: true });

    expect(fiche().getByText('Contenu tronqué')).toBeVisible();
    expect(fiche().getByText("La page était trop longue : sa fin n'a pas été lue.")).toBeVisible();
  });

  test('A queued reanalysis keeps the fiche and says so', async () => {
    await opened({ status: 'extracted' });

    expect(fiche().getByText(genericExample().summary)).toBeVisible();
    expect(fiche().getByText('Réanalyse prévue cette nuit')).toBeVisible();
    expect(fiche().getByText('Cette fiche reste affichée jusque-là.')).toBeVisible();
  });

  test('A private item with a fiche says it is never sent', async () => {
    await opened({ is_private: true });

    expect(fiche().getByText(genericExample().summary)).toBeVisible();
    expect(fiche().getByText("Privé · jamais envoyé à l'IA")).toBeVisible();
  });
});

describe('An item without fiche says why', () => {
  test('Each pending status says why there is no fiche', async () => {
    const said: Record<string, string[]> = {
      extracted: [
        'Fiche prévue cette nuit',
        'Hippo analyse les éléments capturés pendant la nuit.',
      ],
      queued: ['Lecture de la page en cours…'],
      submitted: ['Analyse en cours cette nuit'],
    };
    for (const [status, texts] of Object.entries(said)) {
      await openFiche([
        anItem({ title: `En attente ${status}`, status: status as Item['status'] }),
      ]);
      for (const text of texts) {
        expect(fiche().getByText(text)).toBeVisible();
      }
      expect(screen.queryByTestId('fiche-template')).toBeNull();
    }
  });

  test('A private item without fiche says it will have none', async () => {
    await openFiche([anItem({ title: 'Lien privé', is_private: true, status: 'extracted' })]);

    expect(fiche().getByText("Privé · jamais envoyé à l'IA")).toBeVisible();
    expect(
      fiche().getByText("Cet élément n'aura pas de fiche : il reste lisible et cherchable."),
    ).toBeVisible();
  });

  test('A link-only item offers its original and no analysis', async () => {
    const linkOnly = { status: 'extracted', content_ok: null, link_only: true } as const;
    for (const isPrivate of [false, true]) {
      await openFiche([anItem({ title: 'Les dockers', ...linkOnly, is_private: isPrivate })]);

      expect(fiche().getByText('Pas de fiche')).toBeVisible();
      expect(
        fiche().getByText(
          "Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés.",
        ),
      ).toBeVisible();
      expect(original()).toBeVisible();
      expect(fiche().queryByText(/cette nuit|jamais envoyé/)).toBeNull();
      expect(ficheMenu().getByRole('button', { name: 'Corriger…' })).toBeVisible();
      expect(screen.queryByRole('button', { name: /nalyser|Relancer/ })).toBeNull();
    }
  });

  test('A failed item says its reason', async () => {
    const reasons = {
      too_long: 'Fiche trop longue',
      invalid_response: "Réponse de l'IA refusée",
      request_errored: "Erreur du service d'analyse",
      storage_failed: 'Enregistrement impossible',
    } as const;
    for (const [error, reason] of Object.entries(reasons)) {
      await openFiche([
        anItem({
          title: `Échec ${error}`,
          status: 'failed',
          last_error: error as Item['last_error'],
        }),
      ]);
      expect(fiche().getByText('Analyse en échec')).toBeVisible();
      expect(fiche().getByText(reason)).toBeVisible();
    }
  });
});

describe('An image item shows its image, loaded on demand', () => {
  const MISSING = 'Image disponible avec le réseau';
  const failToLoad = async () => {
    await fireEvent(fiche().getByTestId('item-image'), 'error', { nativeEvent: {} });
    expect(fiche().getByText(MISSING)).toBeVisible();
  };
  /** It is there, and seen once it is loaded. */
  const loads = async () => {
    await fireEvent(fiche().getByTestId('item-image'), 'load', {
      nativeEvent: { source: { uri: '', width: 100, height: 100 } },
    });
    expect(fiche().getByTestId('item-image')).toBeVisible();
  };
  /** A sync that succeeds a minute after the last one: the clock of the tests stands still. */
  const syncsLater = async (app: App) => {
    app.clock.ms += 60_000;
    await app.syncs({});
  };
  const failsToSync = async (app: App) => {
    app.clock.ms += 60_000;
    app.server.answer(answers.status(500));
    await act(() => app.engine.sync());
    await settle();
    expect(app.engine.getState().kind).toBe('failed');
  };

  test('The image is asked with the token', async () => {
    await openFiche([imageItem()]);

    expect(fiche().getByTestId('item-image').props.source).toEqual({
      uri: `${TEST_SERVER_URL}/api/assets/A1`,
      headers: { Authorization: `Bearer ${TEST_TOKEN}` },
      cache: 'force-cache',
    });
  });

  test('An image that does not load says so', async () => {
    await openFiche([imageItem()]);

    await failToLoad();
  });

  test.each([
    ['a square', { width: 1024, height: 1024 }, 1, 1],
    ['wide', { width: 1024, height: 576 }, 1024 / 576, 1024 / 576],
    ['its size unknown', { width: null, height: null }, 4 / 3, 4 / 3],
    // Its place is a square at most: the text stays near, offline.
    ['tall', { width: 1206, height: 2622 }, 1206 / 2622, 1],
  ])(
    'an image that does not load keeps its place for the one that comes back, %s',
    async (_name, size, ratio, kept) => {
      await openFiche([{ ...imageItem(), assets: [anAsset('A1', size)] }]);
      const image = styleOf(fiche().getByTestId('item-image'));
      expect(image).toMatchObject({ width: '100%', aspectRatio: ratio });

      await failToLoad();

      const place = fiche().getByTestId('item-image-place');
      expect(styleOf(place)).toEqual({ width: '100%', aspectRatio: kept });
      // Beside what is said, over it: the box is as high as the higher of the two, and cuts nothing.
      const [box, said] = [place.parent!, fiche().getByTestId('item-image-missing')];
      expect(within(box).getByText(MISSING)).toBeVisible();
      expect(styleOf(box)).toMatchObject({ flexDirection: 'row', alignItems: 'center' });
      for (const cut of ['height', 'maxHeight', 'aspectRatio', 'overflow']) {
        expect(styleOf(box)).not.toHaveProperty(cut);
        expect(styleOf(said)).not.toHaveProperty(cut);
      }
      expect(styleOf(said)).toMatchObject({ width: '100%', marginLeft: '-100%' });
    },
  );

  test('an image that did not load offline is asked again once the network is back', async () => {
    const item = imageItem();
    const app = await openFiche([item], {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });
    await failToLoad();

    await syncsLater(app);

    await loads();
    expect(fiche().queryByText(MISSING)).toBeNull();
  });

  test('an image that failed while the app was not offline is asked again', async () => {
    const app = await openFiche([imageItem()]);
    expect(app.engine.getState().kind).toBe('upToDate');
    await failToLoad();

    await syncsLater(app);

    await loads();
  });

  test('an image that failed after a 500 waits for a sync that succeeds', async () => {
    const app = await openFiche([imageItem()]);
    await failsToSync(app);
    await failToLoad();

    await failsToSync(app);
    expect(fiche().getByText(MISSING)).toBeVisible();

    await syncsLater(app);
    await loads();
  });

  test('an image asked again that fails again is asked after the next sync', async () => {
    const app = await openFiche([imageItem()]);
    await failToLoad();
    await syncsLater(app);
    await failToLoad();

    await syncsLater(app);

    await loads();
  });

  test('Pressing the image shows it full screen', async () => {
    await openFiche([imageItem()]);

    await press(fiche().getByRole('button', { name: "Agrandir l'image" }));
    const viewer = within(screen.getByTestId('image-viewer'));
    expect(viewer.getByTestId('item-image-full').props.source.uri).toBe(
      `${TEST_SERVER_URL}/api/assets/A1`,
    );
    // That it is seen as it grows: `ImageViewer.test.tsx`, with the real engine.
    expect(viewer.getByRole('image', { name: 'Capture d’écran' })).toBeOnTheScreen();

    await press(viewer.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByTestId('image-viewer')).toBeNull();
    await loads();
  });
});

describe('An image full screen takes the place of the one of the page', () => {
  const load = (view: Parameters<typeof fireEvent>[0], width: number, height: number) =>
    fireEvent(view, 'load', { nativeEvent: { source: { uri: '', width, height } } });
  const full = () => screen.getByTestId('item-image-full', hidden);
  const ratioOf = () => Number(styleOf(full()).width) / Number(styleOf(full()).height);
  const enlarge = () => press(fiche().getByRole('button', { name: "Agrandir l'image" }));
  /** As a HEIC or a WebP: the server does not know its size. */
  const unsized = (id: string) => ({
    ...imageItem(),
    assets: [anAsset(id, { width: null, height: null })],
  });

  test('in the ratio told by the image, whose place on the page does not move', async () => {
    await openFiche([unsized('A8')]);
    await load(fiche().getByTestId('item-image'), 750, 1_000);
    expect(styleOf(fiche().getByTestId('item-image')).aspectRatio).toBe(4 / 3);

    await enlarge();
    expect(ratioOf()).toBeCloseTo(0.75);
  });

  test('told by its own image when the page had none yet', async () => {
    await openFiche([unsized('A9')]);
    await enlarge();
    expect(ratioOf()).not.toBeCloseTo(0.75);
    await load(full(), 750, 1_000);
    expect(ratioOf()).toBeCloseTo(0.75);
  });

  test('once it is loaded, and gives it back at once', async () => {
    await openFiche([{ ...imageItem(), assets: [anAsset('A10', { width: 100, height: 100 })] }]);
    const onPage = () => styleOf(fiche().getByTestId('item-image', hidden));
    // Waited for: it fades in.
    await settle(400);
    await load(fiche().getByTestId('item-image', hidden), 100, 100);
    expect(onPage()).toMatchObject({ opacity: 1, transitionProperty: 'opacity' });
    await settle(movements.turn.duration);
    await enlarge();
    expect(onPage().opacity ?? 1).toBe(1);
    await load(full(), 100, 100);
    expect(onPage().opacity).toBe(0);

    await press(screen.getByRole('button', { name: 'Fermer' }));
    expect(onPage().opacity ?? 1).toBe(1);
    expect(onPage()).not.toHaveProperty('transitionProperty');
  });

  test('and keeps it on the page when its file comes once it is closed', async () => {
    await openFiche([{ ...imageItem(), assets: [anAsset('A11', { width: 100, height: 100 })] }]);
    await load(fiche().getByTestId('item-image', hidden), 100, 100);
    await enlarge();
    const { onLoad } = full().props as { onLoad: (event: unknown) => void };
    await press(screen.getByRole('button', { name: 'Fermer' }));
    await act(async () => {
      onLoad({ nativeEvent: { source: { uri: '', width: 100, height: 100 } } });
    });

    expect(styleOf(fiche().getByTestId('item-image', hidden)).opacity ?? 1).toBe(1);
  });
});

describe('A link shows its shared preview', () => {
  const analysed = (overrides: Partial<Item> = {}) =>
    anAnalysedItem(genericExample(), { ...redditPost, ...overrides });
  const image = () => fiche().queryByTestId('item-image');
  const cover = () => fiche().queryByTestId('cover', hidden);
  /** It is there, and seen once it is loaded. */
  const shown = async () => {
    await fireEvent(image()!, 'load', {
      nativeEvent: { source: { uri: '', width: 100, height: 100 } },
    });
    expect(image()).toBeVisible();
  };

  test('The preview takes the place of the cover', async () => {
    await openFiche([analysed({ assets: [READ_PREVIEW], cover: aCover('C1') })]);

    await shown();
    expect(image()!.props).toMatchObject({
      source: {
        uri: `${TEST_SERVER_URL}/api/assets/P1`,
        headers: { Authorization: `Bearer ${TEST_TOKEN}` },
      },
      resizeMode: 'contain',
    });
    // Whole: a square, as it came.
    expect(styleOf(image()!).aspectRatio).toBe(1);
    expect(cover()).toBeNull();

    await press(fiche().getByRole('button', { name: "Agrandir l'image" }));
    const viewer = within(screen.getByTestId('image-viewer'));
    expect(viewer.getByRole('image', { name: 'Tuning sqlite' }).props.source.uri).toBe(
      `${TEST_SERVER_URL}/api/assets/P1`,
    );
    await tearDown();

    await openFiche([anAnalysedItem(techArticleFiche(), { cover: aCover('C1') })]);
    expect(cover()).not.toBeNull();
    expect(image()).toBeNull();
  });

  test('A preview that comes while reading waits', async () => {
    const item = analysed({ read_status: 'in_progress', read_progress: 0.4 });
    const app = await openFiche([item], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok({});
      },
    });
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    const frame = styleOf(cover()!);
    scrollCommands();

    // Shared again: the server keeps its preview, makes its cover, and queues it for the night.
    const shared: Item = {
      ...item,
      assets: [UNREAD_PREVIEW],
      cover: aCover('C1'),
      status: 'extracted',
    };
    await app.syncs({ items: [shared] });

    expect(image()).toBeNull();
    expect(styleOf(cover()!)).toEqual(frame);
    expect(scrollCommands()).toEqual([]);

    await goBack();
    await press(inLibraryList().getByTestId('item-row'));
    await shown();
    expect(cover()).toBeNull();
  });

  test('A post waiting for the night shows its preview', async () => {
    const item = anItem({ ...redditPost, status: 'extracted' });
    await openFiche([{ ...item, assets: [UNREAD_PREVIEW] }]);
    await shown();
    expect(cover()).toBeNull();
    await tearDown();

    // There is nothing to read yet: one that comes shows at once.
    const app = await openFiche([item]);
    expect(image()).toBeNull();
    await app.syncs({ items: [{ ...item, assets: [UNREAD_PREVIEW] }] });
    await shown();
  });

  test('a preview that does not load says so', async () => {
    await openFiche([analysed({ assets: [READ_PREVIEW], cover: aCover('C1') })]);

    await fireEvent(image()!, 'error', { nativeEvent: {} });

    expect(fiche().getByText('Image disponible avec le réseau')).toBeVisible();
    expect(cover()).toBeNull();
  });
});

describe('The fiche shows the capture note and the text of a note whole', () => {
  test('A capture note is shown', async () => {
    await openFiche([
      anItem({ title: 'Spring Boot 4', user_note: 'À comparer avec notre version.' }),
    ]);

    expect(fiche().getByText('Note de capture')).toBeVisible();
    expect(fiche().getByText('À comparer avec notre version.')).toBeVisible();
    expect(fiche().queryByText('Texte de la note')).toBeNull();
  });

  test('A long note is shown whole', async () => {
    const note = `${'a'.repeat(24_990)}👩 et la fin`;
    await openFiche([
      anItem({ title: 'Idée', kind: 'note', url: null, site_name: null, user_note: note }),
    ]);

    expect(fiche().getByText('Texte de la note')).toBeVisible();
    expect(fiche().getByText(note).props.selectable).toBe(true);
    expect(fiche().queryByText('Note de capture')).toBeNull();
    expect(original()).toBeNull();
  });
});

describe('The title moves to the bar once the header is scrolled past', () => {
  /** The bars of an iPhone 18 Pro, and a header ending 300 points down the content. */
  const layout = { height: 874, headerHeight: 116, tabBarHeight: 83, titleBottom: 300 };
  const openLongFiche = async () => {
    await openFiche([anAnalysedItem(genericExample(), { title: 'Conférence Go' })]);
    await layOutFiche({ templateBottom: 3_000, ...layout });
  };

  test('The title comes to the bar when the header goes under it', async () => {
    await openLongFiche();

    await scrollFiche(300 - 116, { height: layout.height });
    expect(topTitle('library')).toBe('');
    await scrollFiche(301 - 116, { height: layout.height });
    expect(topTitle('library')).toBe('Conférence Go');
  });

  test('The title leaves the bar when the header comes back', async () => {
    await openLongFiche();
    await scrollFiche(1_000, { height: layout.height });
    expect(topTitle('library')).toBe('Conférence Go');

    await scrollFiche(-116, { height: layout.height });
    expect(topTitle('library')).toBe('');
  });
});

describe('A fiche that is not in the copy says so', () => {
  test('An item removed while open says so', async () => {
    const item = anAnalysedItem(genericExample(), {
      title: 'Tarte tatin',
      user_note: 'Pour dimanche',
      read_status: 'in_progress',
      read_progress: 0.1,
    });
    const app = await openFiche([item]);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    expect(fiche().getByText('Pour dimanche')).toBeVisible();

    await app.syncs({ deletedItems: [item.id] });
    expect(fiche().getByText(GONE)).toBeVisible();
    expect(fiche().queryByText('Pour dimanche')).toBeNull();
    await goBack();
    await app.engine.idle();

    expect(app.writes.requests.filter((request) => request.path.endsWith('/progress'))).toEqual([]);
  });

  test('An unknown item says so', async () => {
    await renderApp({ content: {}, initialUrl: '/item/01JB8Z6Q4M1X2Y3Z4A99999999' });

    expect(screen.getByText(GONE)).toBeVisible();
  });

  test('an item is not said removed before anything was copied', async () => {
    await renderApp({
      initialUrl: '/item/01JB8Z6Q4M1X2Y3Z4A99999999',
      server: (server) => server.answer(answers.never()),
    });

    expect(screen.queryByText(GONE)).toBeNull();
    expect(screen.getAllByText('Première synchronisation').length).toBeGreaterThan(0);
  });
});

describe("A card opens the item's fiche", () => {
  test('A card opens the fiche of its item', async () => {
    const item = anAnalysedItem(techArticleFiche(), { title: 'Virtual threads' });
    await openFiche([item], {
      server: (server) => {
        server.answer(answers.page(lastPage({}, 'T2')));
        // The server's item once the opening's position is written.
        server.fallback = () =>
          answers.page(
            lastPage(
              {
                items: [
                  {
                    ...item,
                    read_status: 'in_progress',
                    read_progress: 0,
                    read_progress_at: '2026-12-03T09:00:00Z',
                  },
                ],
              },
              'T3',
            ),
          );
      },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok(item);
      },
    });

    expect(fiche().getByText(/^Exemple fictif\. Spring Boot 3\.2/)).toBeVisible();
    await goBack();

    expect(
      inTab('library').getByRole('button', { name: /^Virtual threads, .*, lu$/ }),
    ).toBeVisible();
  });

  test('a double press opens an item once, and two items open one after the other', async () => {
    const [first, second] = [anItem({ title: 'Tarte' }), anItem({ title: 'Soupe' })];
    const app = await renderApp({ content: { items: [first, second] } });
    const back = async () => {
      await act(async () => router.back());
      await settle(50);
    };
    for (const tab of ['library', 'today'] as const) {
      const list = tab === 'library' ? '/list' : '/';
      if (tab === 'library') {
        await openList({ kind: 'all' });
      } else {
        await pressTab(tab);
      }
      // In the pile of « À lire », the newest is in front.
      for (const item of tab === 'library' ? [first, second] : [second, first]) {
        if (tab === 'today' && item === first) {
          await pressNext();
        }
        const card = inTop(tab).getByRole('button', { name: new RegExp(`^${item.title}`) });
        await act(async () => {
          card.props.onClick(pressEvent);
          card.props.onClick(pressEvent);
        });
        await settle(50);
        expect(app.pathname()).toBe(`/item/${item.id}`);
        await back();
        expect(app.pathname()).toBe(list);
      }
    }
  });
});

describe('The original opens outside the app', () => {
  test('The original opens in the browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openFiche([anItem({ title: 'Tarte', url: 'https://example.com/a' })]);

    await press(screen.getByRole('button', { name: "Ouvrir l'original" }));

    expect(openURL.mock.calls).toEqual([['https://example.com/a']]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('Another scheme is never opened', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    for (const url of [null, 'javascript:alert(1)', 'file:///etc/hosts']) {
      await openFiche([anItem({ title: 'Tarte', url, user_note: 'Ouvert' })]);
      expect(fiche().getByText('Ouvert')).toBeVisible();
      expect(original()).toBeNull();
    }
    expect(openURL).not.toHaveBeenCalled();
  });

  test('An original that does not open is said', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('Cannot open'));
    await openFiche([anItem({ title: 'Tarte', url: 'https://example.com/a' })]);

    await press(screen.getByRole('button', { name: "Ouvrir l'original" }));

    expect(screen.getByText("Impossible d'ouvrir l'original.")).toBeVisible();
  });
});

describe('The fiche ends with what its item has cost', () => {
  const COST = /^Coût de l'analyse/;
  /** An item as a server without costs answers it: the member itself is missing. */
  const withoutCostMember = (item: Item): Item => {
    const older: Partial<Item> = { ...item };
    delete older.analysis_cost_micro_usd;
    return older as Item;
  };

  test('The cost closes the fiche', async () => {
    await openFiche([
      anAnalysedItem(genericExample(), {
        title: 'Conférence Go',
        user_note: 'À revoir',
        analysis_cost_micro_usd: 1_400,
      }),
    ]);

    expect(fiche().getByText("Coût de l'analyse : 0,0014 $")).toBeVisible();
    expect(allTexts(screen.getByTestId('fiche-scroll')).slice(-7).map(textOf)).toEqual([
      "Ouvrir l'original",
      'Et maintenant ?',
      "J'ai lu",
      'Épingler',
      'Annoter',
      'Garder à lire',
      `Coût de l'analyse${NO_BREAK_SPACE}: 0,0014${NO_BREAK_SPACE}$`,
    ]);
  });

  test('An item without cost shows no line', async () => {
    const nothingCounted = anAnalysedItem(genericExample(), { title: 'Rien de compté' });
    const olderServer = withoutCostMember(
      anAnalysedItem(genericExample(), { title: 'Ancien serveur' }),
    );

    for (const item of [nothingCounted, olderServer]) {
      await openFiche([item]);
      expect(fiche().getByRole('header', { name: item.title })).toBeVisible();
      expect(original()).toBeVisible();
      expect(fiche().queryByText(COST)).toBeNull();
    }
  });

  test('An item in failure shows what it cost', async () => {
    await openFiche([
      anItem({
        title: 'En échec',
        status: 'failed',
        last_error: 'invalid_response',
        attempts: 3,
        analysis_cost_micro_usd: 4_200,
      }),
    ]);

    expect(screen.queryByTestId('fiche-template')).toBeNull();
    expect(fiche().getByText('Analyse en échec')).toBeVisible();
    expect(fiche().getByText("Coût de l'analyse : 0,0042 $")).toBeVisible();
  });

  test('VoiceOver reads the cost in one piece', async () => {
    await openFiche([
      anAnalysedItem(genericExample(), { title: 'Conférence Go', analysis_cost_micro_usd: 1_400 }),
    ]);

    const labelled = fiche().getAllByLabelText(COST);
    expect(labelled.map((element) => element.props.accessibilityLabel)).toEqual([
      "Coût de l'analyse : 0,0014 $",
    ]);
  });

  test('The cost is shown offline', async () => {
    await openFiche(
      [
        anAnalysedItem(genericExample(), {
          title: 'Conférence Go',
          read_status: 'read',
          analysis_cost_micro_usd: 1_400,
        }),
      ],
      {
        server: (server) => {
          server.fallback = () => answers.noAnswer();
        },
        writes: (writes) => {
          writes.networkOff = true;
        },
      },
    );
    // A write that waits shows that the fiche knows there is no network.
    await chooseFromMenu('Épingler');
    await settle();

    expect(fiche().getByText('Hors ligne · 1 modification en attente')).toBeVisible();
    expect(fiche().getByText("Coût de l'analyse : 0,0014 $")).toBeVisible();
  });
});

describe('The screens log nothing', () => {
  test('Screens log no content', async () => {
    const printed = captureConsole();
    const url = 'https://marker.example.com/a';
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error(`Unable to open URL: ${url}`));
    await renderApp({ content: { items: [anItem({ title: 'Tarte tatin', url })] } });
    await pressTab('library');

    await typeSearch('tatin');
    await settle(50);
    expect(listedTitles()).toEqual(['Tarte tatin']);
    await press(inTab('library').getByRole('button', { name: /^Tarte tatin/ }));
    await press(screen.getByRole('button', { name: "Ouvrir l'original" }));
    expect(screen.getByText("Impossible d'ouvrir l'original.")).toBeVisible();

    expect(printed()).not.toMatch(/tatin/i);
    expect(printed()).not.toContain('marker.example.com');
  });
});

describe('A sheet of the fiche opens once', () => {
  test.each([
    ['Ranger', /^Ranger, /, '/filing/', 'fiche-scroll'],
    ['the type', /^Type, /, '/filing/', 'fiche-scroll'],
    ['the annotations', 'Ajouter une annotation', '/annotations/', 'fiche-scroll'],
    ['Annoter in the menu', 'Annoter', '/annotations/', 'fiche-menu'],
    ['Annoter under « Et maintenant ? »', 'Annoter', '/annotations/', 'next-block'],
    ['the capture note', 'Modifier la note de capture', '/note/', 'fiche-scroll'],
    ['Ma note in the menu', 'Ma note', '/note/', 'fiche-menu'],
    ['Corriger in the menu', 'Corriger…', '/filing/', 'fiche-menu'],
  ])('two presses in a row on %s open one sheet', async (_sheet, name, path, place) => {
    const item = anAnalysedItem(genericExample(), {
      category_id: 1,
      content_type: 'note',
      user_note: 'À lire.',
    });
    const app = await openFiche([item], {
      content: { categories: [aCategory(1, 'Dev')], contentTypes: [aContentType('note', 'Note')] },
    });
    const opener = within(screen.getByTestId(place)).getByRole('button', { name });

    await act(async () => {
      opener.props.onClick(pressEvent);
      opener.props.onClick(pressEvent);
    });
    await settle();
    expect(app.pathname()).toContain(path);
    await goBack();

    expect(app.pathname()).toBe(`/item/${item.id}`);
  });
});
