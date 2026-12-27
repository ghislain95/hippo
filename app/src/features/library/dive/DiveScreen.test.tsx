// « Plonger » (dive delta, design D2, D3, D9), on the app's real routes: what each stop shows, and what
// opens from it. Its menu, its bar and its large texts are in `periods.test.tsx`.
import { useColorScheme } from 'react-native';

import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import {
  aCategory,
  aCover,
  anItem,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  chooseFromMenu,
  endOpening,
  goBack,
  inLibraryList,
  inTab,
  inTop,
  layOutFiche,
  listedTitles,
  press,
  pressAlertButton,
  renderApp,
  scrollCommands,
  scrollDown,
  scrollFiche,
  settle,
  shownTab,
  statusBar,
  styleOf,
  topBar,
  topBarItems,
  topScrollEdge,
  topTitle,
  within,
} from '@/testing/renderApp';
import { writeAnswers } from '@/testing/fakeWrites';
import { INK } from '@/ui/onPicture';
import tokens from '@/ui/theme/tokens.json';

import {
  BAR,
  captured,
  cardNamed,
  diveList,
  drawnStopHosts,
  drawnStops,
  scrollDive,
  setWindow,
  several,
  showDive,
  stopNamed,
  WEDNESDAY,
  WINDOW,
  writtenOn,
} from './__fixtures__/dive';
import { NIGHT, waterOf } from './light';
import { partsOf, placesOf } from './places';
import type { DiveStop } from './stops';

beforeEach(() => {
  jest.mocked(useColorScheme).mockReturnValue('light');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow();
  await tearDown();
});

const PENDING = { status: 'queued', content_ok: null } as const;
const ARCHITECTURE = aCategory(4, 'Architecture');
const page = () => inTop('library');
const hidden = { includeHiddenElements: true };
const OCTOBER = '2025-10-31T09:00:00';

const aStop = (shown: number, count: number, n = 0): DiveStop => ({
  key: `${n}`,
  title: '',
  period: { from: 0, before: null },
  count,
  monthsAgo: n,
  shown: Array.from({ length: shown }, () => ''),
});

/** Where the stops of a library are, by the number of items each shows and holds. */
const placesFor = (...stops: [shown: number, count: number][]) =>
  placesOf(
    stops.map(([shown, count], n) => aStop(shown, count, n)),
    WINDOW,
    1,
    BAR,
  );

describe('Plonger goes down through time by stops', () => {
  test('its stops follow the calendar, on the water, and it is a screen of the library', async () => {
    const app = await showDive({
      content: {
        items: [
          captured('2026-10-02T10:00:00', { title: 'Octobre', is_pinned: true }),
          captured('2026-12-14T00:00:00', { title: 'Lundi' }),
          captured('2026-12-13T23:59:00', { title: 'Dimanche' }),
          captured('2025-12-24T10:00:00', { title: 'Réveillon' }),
          captured('2026-11-20T10:00:00', { title: 'En file', ...PENDING }),
        ],
      },
    });

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/dive');
    expect(topTitle('library')).toBe('Plonger');
    expect(drawnStops().map(({ heading, cards }) => [heading, cards])).toEqual([
      ['Cette semaine, 1 élément', [expect.stringMatching(/^Lundi, /)]],
      ['Plus tôt en décembre, 1 élément', [expect.stringMatching(/^Dimanche, /)]],
      ['Octobre, 1 élément', [expect.stringMatching(/^Octobre, /)]],
      ['Décembre 2025, 1 élément', [expect.stringMatching(/^Réveillon, /)]],
    ]);
  });

  test('The first day has one stop and the bottom', async () => {
    await showDive({ content: { items: several(4, '2026-12-16T09:00:00') } });

    expect(drawnStops()).toEqual([
      {
        heading: 'Cette semaine, 4 éléments',
        cards: [expect.any(String), expect.any(String), expect.any(String)],
        more: 'Tout voir, Cette semaine',
      },
    ]);
    expect(page().getByText('Le fond de ta mémoire')).toBeVisible();
    // Neither the menu of the periods, nor « Capturer » and « Réglages ».
    expect(topBarItems('library')).toEqual([]);
  });

  test('the stops follow a sync and the day', async () => {
    const app = await showDive({
      now: '2026-12-20T23:58:30',
      content: { items: [captured('2026-12-18T10:00:00', { title: 'Vendredi' })] },
    });
    expect(drawnStops().map(({ heading }) => heading)).toEqual(['Cette semaine, 1 élément']);

    await settle(90_000);
    await settle();
    expect(drawnStops().map(({ heading }) => heading)).toEqual(['Plus tôt en décembre, 1 élément']);

    await app.syncs({ items: [captured('2026-12-21T00:00:10', { title: 'Lundi' })] });
    expect(drawnStops().map(({ heading }) => heading)).toEqual([
      'Cette semaine, 1 élément',
      'Plus tôt en décembre, 1 élément',
    ]);
  });

  test('only the stops around what is seen are mounted, whatever the library holds', async () => {
    // 1 000 items over four years.
    const items = Array.from({ length: 1_000 }, (_, n) =>
      captured(new Date(Date.parse(WEDNESDAY) - n * 35 * 3_600_000).toISOString()),
    );
    await showDive({
      server: (server) =>
        server.answer(
          ...Array.from({ length: 5 }, (_, p) => {
            const content = { items: items.slice(p * 200, (p + 1) * 200) };
            return answers.page(p === 4 ? lastPage(content, 'T1') : middlePage(content, `C${p}`));
          }),
        ),
    });
    expect(drawnStops()[0]?.heading).toBe('Cette semaine, 2 éléments');
    expect(drawnStopHosts().length).toBeLessThan(10);

    // Far below, by a hard throw: the stops there, not those on the way.
    await scrollDive(24 * 776);

    expect(drawnStopHosts().length).toBeLessThan(14);
    expect(drawnStops().at(-1)?.heading).toMatch(/2024|2025/);
  }, 60_000);
});

describe('What is announced in advance is what is drawn', () => {
  // The jumps, the light, the line and the mascot lean on these heights: nothing is measured.
  test.each([0.823, 1, 1.353])('at %s times the usual text size', async (fontScale) => {
    await showDive(
      { content: { items: several(9, '2026-12-16T09:00:00') } },
      { width: WINDOW.width, fontScale },
    );
    const parts = partsOf(WINDOW.width, fontScale);
    const number = (value: unknown) => Number(value ?? 0);

    // The first stop starts right under the bar, and iOS adds nothing above it.
    expect(diveList().props.contentInsetAdjustmentBehavior).toBe('never');
    expect(diveList().props.contentContainerStyle).toEqual({ paddingTop: BAR });

    const [stop] = drawnStopHosts();
    const [heading, first, second, third, more] = (
      stop!.children as ReturnType<typeof drawnStopHosts>
    ).map(styleOf);
    expect(heading).toMatchObject({ height: parts.heading });
    expect([first, second, third]).toEqual(
      [0, parts.betweenCards, parts.betweenCards].map((marginTop) =>
        expect.objectContaining({ ...parts.card, marginTop }),
      ),
    );
    // The mascot is beside the title: on one line, smaller rather than cut.
    const title = page().getByText('Cette semaine');
    expect(title.props).toMatchObject({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.7,
    });
    expect(styleOf(title).maxWidth).toBe(parts.title.width);

    const button = styleOf(page().getByRole('button', { name: 'Tout voir, Cette semaine' }));
    const words = styleOf(page().getByText('Tout voir'));
    // The line that iOS gives to a text of this size.
    const line = 1.2 * number(words.fontSize) * fontScale;
    const high = Math.max(number(button.minHeight), 2 * number(button.paddingVertical) + line);
    const room = number(more!.paddingTop) + number(button.marginTop) + high;
    expect(Math.abs(room - parts.more)).toBeLessThan(1);

    // The stop is the sum of its parts, its margins at the bottom and on its sides aside.
    const { stops } = placesOf([aStop(3, 9)], WINDOW, fontScale, BAR);
    expect(styleOf(stop!)).toEqual({ height: stops[0]!.height, paddingHorizontal: 16 });
    expect(stops[0]!.height).toBeCloseTo(
      parts.heading + 3 * parts.card.height + 2 * parts.betweenCards + parts.more + parts.end,
      5,
    );
  });
});

test('a card fills its place, and takes the space above it once', async () => {
  await showDive({ content: { items: several(9, '2026-12-16T09:00:00') } });
  const parts = partsOf(WINDOW.width, 1);
  const [stop] = drawnStopHosts();

  const cards = within(stop!)
    .getAllByTestId('landing')
    .map((place) => {
      const [card] = within(place).getAllByRole('button');
      const { width, height, marginTop } = styleOf(card!);
      return [styleOf(place).marginTop, { width, height, marginTop }];
    });

  const inPlace = { ...parts.card, marginTop: 0 };
  expect(cards).toEqual(
    [0, parts.betweenCards, parts.betweenCards].map((above) => [above, inPlace]),
  );
});

describe('A card shows the item and opens its fiche', () => {
  test('A card says where its item stands', async () => {
    await showDive({
      content: {
        categories: [ARCHITECTURE],
        items: [
          captured('2026-12-16T09:00:00', { title: 'Les ponts', category_id: 4 }),
          captured('2026-12-15T09:00:00', {
            title: 'Les voûtes',
            category_id: 4,
            read_status: 'in_progress',
            read_progress: 0.45,
          }),
          captured('2026-12-14T09:00:00', {
            title: 'Les dômes',
            category_id: 4,
            read_status: 'read',
            is_pinned: true,
          }),
        ],
      },
    });

    expect(writtenOn(cardNamed('Les ponts'))).toBe('Architecture · À lireLes ponts');
    expect(writtenOn(cardNamed('Les voûtes'))).toBe(
      'Architecture · Lu, laissé à 45\u00a0%Les voûtes',
    );
    expect(writtenOn(cardNamed('Les dômes'))).toBe('Architecture · LuLes dômes');
    const pinned = (title: string) =>
      within(cardNamed(title)).queryAllByLabelText('Épinglé', hidden).length;
    expect(['Les ponts', 'Les voûtes', 'Les dômes'].map(pinned)).toEqual([0, 0, 1]);
    expect(drawnStops()[0]?.cards).toEqual([
      'Les ponts, Architecture, à lire',
      'Les voûtes, Architecture, lu, laissé à 45 %',
      'Les dômes, Architecture, épinglé, lu',
    ]);
  });

  test('an item without a category says it is to file, and the whole path is for VoiceOver', async () => {
    await showDive({
      content: {
        categories: [aCategory(1, 'Tech'), aCategory(2, 'Dev', { parent_id: 1 })],
        items: [
          captured('2026-12-16T09:00:00', { title: 'Go', category_id: 2 }),
          captured('2026-12-15T09:00:00', { title: 'Sans place' }),
        ],
      },
    });

    expect(writtenOn(cardNamed('Go'))).toBe('Dev · À lireGo');
    expect(writtenOn(cardNamed('Sans place'))).toBe('À trier · À lireSans place');
    expect(drawnStops()[0]?.cards).toEqual([
      'Go, Tech › Dev, à lire',
      'Sans place, À trier, à lire',
    ]);
  });

  // iOS draws the background of the card where the screen still covers more than it. The light theme
  // shows the band; in the dark one the surface is that same ink, and has to stay so.
  test.each(['light', 'dark'] as const)(
    'A fiche goes back into a card without a white band, %s theme',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      await showDive({ content: { items: [captured('2026-12-16T09:00:00', { title: 'Go' })] } });

      expect(styleOf(cardNamed('Go')).backgroundColor).toBe(INK.slice(0, 7));
    },
  );

  test('at the accessibility sizes, the words are on the card itself, without a picture', async () => {
    await showDive(
      { content: { items: [captured('2026-12-16T09:00:00', { title: 'Go' })] } },
      { fontScale: 2 },
    );

    expect(styleOf(cardNamed('Go')).backgroundColor).toBe(tokens.colors.light.surface);
  });

  test('a long category gives way before the state', async () => {
    const name = 'Randonnées et voyages lointains';
    await showDive({
      content: {
        categories: [aCategory(4, name)],
        items: [captured('2026-12-16T09:00:00', { category_id: 4 })],
      },
    });

    const category = page().getByText(name);
    expect(category.props.numberOfLines).toBe(1);
    expect(styleOf(category).flexShrink).toBe(1);
    expect(styleOf(category.parent!).flexShrink).toBe(1);
    expect(styleOf(page().getByText(/· À lire$/)).flexShrink).toBeUndefined();
  });

  test('A private item is shown with its lock and stays on the iPhone', async () => {
    const app = await showDive({
      content: {
        items: [
          captured('2026-11-10T10:00:00', {
            title: 'Bilan de santé',
            is_private: true,
            cover: aCover('C1'),
          }),
        ],
      },
    });
    const sent = app.server.requests.length;

    expect(drawnStops().map(({ cards }) => cards)).toEqual([
      ['Bilan de santé, À trier, privé, à lire'],
    ]);
    const card = within(cardNamed('Bilan de santé'));
    expect(card.getByLabelText('Privé', hidden)).toBeTruthy();
    // The one request about it is iOS's own, for its cover, to the NAS.
    expect(card.getByTestId('cover-image', hidden).props.source.uri).toMatch(/\/api\/assets\/C1$/);
    await settle(5_000);
    expect(app.server.requests).toHaveLength(sent);
    expect(app.writes.requests).toEqual([]);
  });

  test('A card opens its fiche and is found again', async () => {
    const months = Array.from({ length: 12 }, (_, n) =>
      captured(new Date(2026, 11 - n, 10, 12).toISOString(), { title: `Fiche ${n + 1}` }),
    );
    const app = await showDive({ content: { items: months } });
    const { stops } = placesFor(...months.map((): [number, number] => [1, 1]));
    await scrollDive(stops[9]!.y);
    const before = drawnStops();
    expect(before.map(({ heading }) => heading)).toContain('Mars, 1 élément');

    await press(cardNamed('Fiche 10'));

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe(`/item/${months[9]!.id}`);
    await goBack();
    expect(app.pathname()).toBe('/dive');
    expect(drawnStops()).toEqual(before);
    // The list was never told to move.
    expect(scrollCommands()).toEqual([]);
  });

  test('An item opened keeps its place', async () => {
    const items = ['09', '08', '07'].map((hour, n) =>
      anAnalysedItem(genericExample(), {
        title: `Élément ${n + 1}`,
        created_at: `2026-12-16T${hour}:00:00Z`,
      }),
    );
    const read = {
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-12-16T09:30:00Z',
    } as const;
    const app = await showDive({
      content: { items },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok({});
      },
    });
    const titles = () => drawnStops()[0]?.cards.map((label) => label.split(',')[0]);
    expect(titles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    const covered = () => inTab('library').getByRole('button', { name: /^Élément 2, /, ...hidden });
    const before = writtenOn(covered());

    // What the server answers once the reading was sent to it.
    app.server.fallback = () =>
      answers.page(lastPage({ items: [{ ...items[1]!, ...read }] }, 'T2'));
    await press(cardNamed('Élément 2'));
    await settle();
    // Its card says what it has become only once the fiche covers it.
    expect(writtenOn(covered())).toBe(before);
    await endOpening();
    expect(writtenOn(covered())).not.toBe(before);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(2_200);
    await settle();
    await goBack();
    await settle();

    expect(titles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    expect(writtenOn(cardNamed('Élément 2'))).toMatch(/ · Lu/);
  });

  test('An item deleted gives its place to one other, and the screen keeps its place', async () => {
    const app = await showDive({ content: { items: several(5, OCTOBER) } });
    app.writes.answer(writeAnswers.noContent());
    app.server.answer(answers.page(lastPage({}, 'T2')));
    await scrollDive(60);
    const titles = () => drawnStops()[0]!.cards.map((label) => label.split(',')[0]!);
    const [first, second, third] = titles();

    await press(cardNamed(second!));
    await chooseFromMenu('Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(app.pathname()).toBe('/dive');
    expect(titles()).toHaveLength(3);
    expect(titles()).not.toContain(second);
    expect(titles()).toEqual(expect.arrayContaining([first, third]));
    expect(drawnStops()[0]!.heading).toBe('Octobre 2025, 4 éléments');
    expect(scrollCommands()).toEqual([]);
  });

  test('a cover that comes, or does not, moves nothing', async () => {
    await showDive({
      content: {
        items: [
          captured('2026-12-16T09:00:00', { title: 'Avec image', cover: aCover('C1') }),
          captured('2026-12-15T09:00:00', { title: 'Sans image' }),
        ],
      },
    });

    const sizes = ['Avec image', 'Sans image'].map((title) => {
      const { width, height } = styleOf(cardNamed(title));
      return [width, height];
    });
    expect(sizes[0]).toEqual(sizes[1]);
    // 66 % of the width between the margins, 188 points high at the usual text size.
    expect(sizes[0]).toEqual([expect.closeTo(238.26, 2), 188]);
    expect(styleOf(drawnStopHosts()[0]!).height).toBe(placesFor([2, 2]).stops[0]!.height);
  });
});

describe('« Tout voir » opens the whole period', () => {
  test('The list of a period holds what the stop counted', async () => {
    const items = [
      ...several(32, OCTOBER),
      ...several(2, '2025-10-02T10:00:00', { title: 'En file', ...PENDING }),
      ...several(3, '2025-09-20T10:00:00', { title: 'Septembre' }),
      ...several(2, '2025-11-03T10:00:00', { title: 'Novembre' }),
    ];
    const app = await showDive({ content: { items } });
    const { stops } = placesFor([2, 2], [3, 34], [3, 3]);
    await scrollDive(stops[1]!.y);
    const before = drawnStops();
    expect(before[1]?.heading).toBe('Octobre 2025, 34 éléments');

    await press(stopNamed('Octobre 2025').getByRole('button', { name: 'Tout voir, Octobre 2025' }));

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('Octobre 2025');
    await scrollDown();
    expect(listedTitles().toSorted()).toEqual(
      items
        .slice(0, 34)
        .map(({ title }) => title)
        .toSorted(),
    );

    scrollCommands();
    await goBack();
    expect(app.pathname()).toBe('/dive');
    expect(drawnStops()).toEqual(before);
    expect(scrollCommands()).toEqual([]);
  });

  test('Nothing more to see, no button', async () => {
    await showDive({ content: { items: several(3, '2026-12-16T09:00:00') } });

    expect(drawnStops()).toEqual([
      expect.objectContaining({ heading: 'Cette semaine, 3 éléments', more: null }),
    ]);
  });

  test('one that shows fewer than three for want of a fiche has it too', async () => {
    await showDive({
      content: {
        items: [
          captured('2026-12-16T09:00:00', { title: 'Écrite' }),
          captured('2026-12-15T09:00:00', { title: 'En file', ...PENDING }),
        ],
      },
    });

    expect(drawnStops()).toEqual([
      {
        heading: 'Cette semaine, 2 éléments',
        cards: [expect.stringMatching(/^Écrite, /)],
        more: 'Tout voir, Cette semaine',
      },
    ]);
  });
});

describe('The bottom says how far back the memory goes', () => {
  test('The bottom names the oldest item', async () => {
    await showDive({
      content: {
        items: [captured('2026-12-15T09:00:00'), captured('2025-11-03T00:10:00', PENDING)],
      },
    });

    const bottom = within(page().getByTestId('dive-bottom'));
    expect(bottom.getByRole('header', { name: 'Le fond de ta mémoire' })).toBeVisible();
    expect(bottom.getByText('Ton plus ancien élément date du 3 novembre 2025.')).toBeVisible();
    // « Remonter » floats over it, once one is there (surface.test.tsx).
    expect(bottom.queryByRole('button')).toBeNull();
    // The end of the screen is right on it.
    expect(styleOf(page().getByTestId('dive-bottom')).minHeight).toBe(WINDOW.height - BAR);
  });
});

describe('Plonger without anything to show says why', () => {
  test('A link opens Plonger on a library without any fiche', async () => {
    const app = await showDive({
      content: { items: several(2, '2026-12-16T09:00:00', PENDING) },
    });

    expect(page().getByRole('header', { name: "Rien au fond pour l'instant." })).toBeVisible();
    expect(page().getByText('Tes éléments arrivent ici une fois leur fiche écrite.')).toBeVisible();
    expect(page().queryByTestId('dive-list')).toBeNull();
    expect(topTitle('library')).toBe('Plonger');
    expect(topBarItems('library')).toEqual([]);
    // The bar that was on the water until the copy answered is that of a page again.
    expect(topBar('library').titleColor ?? null).toBeNull();
    expect(topBar('library').userInterfaceStyle).toBe('light');

    await goBack();
    expect(app.pathname()).toBe('/library');
    expect(inLibraryList().getByText('Catégories')).toBeVisible();
  });

  test('the first fiche written opens the water, with its bar', async () => {
    const [first, second] = several(2, '2026-12-16T09:00:00', PENDING);
    const app = await showDive({ content: { items: [first!, second!] } });
    expect(topScrollEdge('library')).toBe('automatic');

    await app.syncs({ items: [{ ...first!, status: 'analyzed', content_ok: true }] });
    await settle();

    expect(drawnStops().map(({ heading }) => heading)).toEqual(['Cette semaine, 2 éléments']);
    expect(topBar('library')).toMatchObject({
      titleColor: tokens.colors.dark.text,
      userInterfaceStyle: 'dark',
    });
    expect(topScrollEdge('library')).toBe('hidden');
    expect(statusBar()).toBe('light');
  });

  test('Plonger before the first sync', async () => {
    const app = await showDive({ server: (server) => server.answer(answers.noAnswer()) });

    expect(page().getByRole('header', { name: 'Serveur injoignable' })).toBeVisible();
    expect(page().queryByTestId('dive-list')).toBeNull();
    await press(page().getByRole('button', { name: 'Réessayer' }));
    await settle();
    expect(app.server.requests).toHaveLength(2);
  });
});

describe('Plonger is a plain list for VoiceOver', () => {
  test('VoiceOver reads a stop in order', async () => {
    await showDive({ content: { items: several(34, OCTOBER, { category_id: null }) } });

    const read = stopNamed('Octobre 2025')
      .getAllByRole(/^(header|button)$/)
      .map(({ props }) => [props.accessibilityRole ?? props.role, props.accessibilityLabel]);
    const card = ['button', expect.stringMatching(/^Élément \d+, À trier, à lire$/)];
    expect(read).toEqual([
      ['header', 'Octobre 2025, 34 éléments'],
      card,
      card,
      card,
      ['button', 'Tout voir, Octobre 2025'],
    ]);
  });
});

describe('What is written on the water is on it alone', () => {
  test.each(['light', 'dark'] as const)('in the %s theme, at every scroll', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await showDive({ content: { items: several(40, '2026-12-16T09:00:00') } });
    const water = waterOf(scheme);
    // The sea, the rays, their veil, then the night, which follow the scroll (`water.test.tsx`).
    const coloursOf = (testID: string) =>
      (page().getByTestId(testID, hidden).children as ReturnType<typeof diveList>[]).map(
        (colour) => styleOf(colour).backgroundColor,
      );
    const lit = [water, undefined, water, NIGHT];
    const ivory = tokens.colors.dark.text;

    for (const y of [0, 60, 200, 776]) {
      await scrollDive(y);
      expect(coloursOf('dive-water').slice(0, 4)).toEqual(lit);
      // What slides under the clock and the buttons is hidden by the same water.
      expect(coloursOf('dive-strip')).toEqual(lit);
      expect(styleOf(page().getByTestId('dive-strip', hidden))).toMatchObject({
        position: 'absolute',
        top: 0,
        height: BAR,
      });
      expect(statusBar()).toBe('light');
    }
    expect(styleOf(page().getByText('Cette semaine')).color).toBe(ivory);
    expect(styleOf(page().getByText('40 éléments')).color).toBe(ivory);
    expect(styleOf(page().getByText('Le fond de ta mémoire')).color).toBe(ivory);
    // A button on water that is dark in both themes.
    const more = page().getByRole('button', { name: 'Tout voir, Cette semaine' });
    expect(styleOf(more).backgroundColor).toBe(tokens.colors.dark.surface);
    expect(styleOf(within(more).getByText('Tout voir')).color).toBe(ivory);
  });

  test('the clock is that of the page on a list opened over it, and light again on its return', async () => {
    await showDive({ content: { items: several(4, '2026-12-16T09:00:00') } });
    expect(statusBar()).toBe('light');

    await press(page().getByRole('button', { name: 'Tout voir, Cette semaine' }));
    await settle();
    expect(statusBar()).toBe('dark');

    await goBack();
    await settle();
    expect(statusBar()).toBe('light');
  });

  test('without anything on the water, the screen is a page like the others', async () => {
    await renderApp({
      content: { items: [anItem(PENDING as Partial<Item>)] },
      initialUrl: '/dive',
    });

    expect(page().queryByTestId('dive-water', hidden)).toBeNull();
    expect(statusBar()).toBe('dark');
    expect(diveList).toThrow();
  });
});
