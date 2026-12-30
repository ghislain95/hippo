// « Reprendre la lecture » as a large cover (today, item-covers, today-scene design D7), on the
// app's real routes and a real copy; its words are proven in `TodayScreen.test.tsx`.
import { fireEvent, screen } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { hidden, pictureIn } from '@/features/covers/__fixtures__/picture';
import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  aCover,
  anItem,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  categoryIconIn,
  goBack,
  inTab,
  layOutFiche,
  press,
  renderApp,
  scrollFiche,
  settle,
  shownTab,
  styleOf,
  textOf,
  within,
} from '@/testing/renderApp';
import { categoryColour, contrast } from '@/ui/colour';
import { INK, INK_FADE, ON_PICTURE } from '@/ui/onPicture';
import tokens from '@/ui/theme/tokens.json';

import { cardOf, unanswered } from './__fixtures__/reading';

const { light } = tokens.colors;
const TITLE = 'Kubernetes : régler les probes';
const LONG = `${'Régler les probes sans tout casser '.repeat(8)}enfin`;
const DEV = aCategory(1, 'Dev', { display_color: '#3F71D3' });
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1, display_color: '#3F71D3' });

const started = (overrides: Partial<Item> = {}) =>
  anItem({
    title: TITLE,
    read_status: 'in_progress',
    read_progress: 0.45,
    read_progress_at: '2026-12-02T20:00:00Z',
    reading_minutes: 11,
    category_id: 2,
    ...overrides,
  });
const show = (items: Item[]) => renderApp({ content: { items, categories: [DEV, JAVA] } });

const today = () => inTab('today');
const card = () => today().getByRole('button', { name: /^Reprendre la lecture/ });
const title = (text = TITLE) => within(card()).getByText(text);
/** The picture, and what is written on it. */
const picture = () => within(card()).getByTestId('cover-card-picture');

/** The symbols drawn in `root`, each in its colour. */
const iconsIn = (root: ReturnType<typeof card>) =>
  root
    .queryAll((node) => /SymbolModule/.test(node.type))
    .map(({ props: { name, tintColor } }) => ({ name, tintColor }));

const setScheme = (scheme: 'light' | 'dark') =>
  jest.mocked(ReactNative.useColorScheme).mockReturnValue(scheme);

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale();
  setScheme('light');
  jest.restoreAllMocks();
  await tearDown();
});

describe('« Reprendre la lecture » shows the item read last', () => {
  test('The card to resume is a large cover', async () => {
    await show([started({ cover: aCover('C1') }), anItem({ title: 'À lire' })]);

    expect(within(picture()).getByTestId('cover-image', hidden).props).toMatchObject({
      source: {
        uri: `${TEST_SERVER_URL}/api/assets/C1`,
        headers: { Authorization: `Bearer ${TEST_TOKEN}` },
      },
      resizeMode: 'cover',
    });
    // Over the whole of the picture, which is as wide as the card.
    expect(styleOf(within(picture()).getByTestId('cover', hidden))).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
    });
    for (const box of [picture(), card()]) {
      for (const inset of ['width', 'padding', 'paddingHorizontal', 'marginHorizontal']) {
        expect(styleOf(box)[inset]).toBeUndefined();
      }
    }
    // Its title on it, its progress under it.
    expect(within(picture()).getByText(TITLE)).toBeVisible();
    expect(within(picture()).queryByText(/%$/)).toBeNull();
    const texts = allTexts(card()).map(textOf);
    expect(texts.at(0)).toBe('Reprendre la lecture');
    expect(texts.at(1)).toBe(TITLE);
    expect(texts.at(-1)).toMatch(/^45.%$/);
  });

  test('A fiche left at its very top is not to resume', async () => {
    const opened = (title: string, read_progress: number, day: number) =>
      anAnalysedItem(genericExample(), {
        title,
        read_status: 'in_progress',
        read_progress,
        read_progress_at: `2026-12-0${day}T20:00:00Z`,
      });
    await renderApp({
      ...unanswered,
      content: { items: [opened('Les marées', 0, 2), opened('Les phares', 0.2, 1)] },
    });
    expect(card().props.accessibilityLabel).toMatch(/^Reprendre la lecture, Les phares, /);

    await press(card());
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(3_000 - 800);
    await goBack();
    await settle();

    expect(today().queryByText('Reprendre la lecture')).toBeNull();
  });

  test('what is written on the picture is in ivory, in the ink laid over it', async () => {
    await show([started({ cover: aCover('C1') })]);

    const ink = title().parent!;
    expect(styleOf(ink).backgroundColor).toBe(INK);
    // First the lowest: the picture, the fade that ends where the ink starts, the ink.
    const fade = within(picture()).getByTestId('cover-card-fade', hidden);
    expect(styleOf(fade).backgroundImage).toBe(INK_FADE);
    expect(picture().children).toEqual([within(picture()).getByTestId('cover', hidden), fade, ink]);
    expect(allTexts(fade)).toEqual([]);
    const written = allTexts(ink);
    expect(written.map(textOf)).toEqual(['Reprendre la lecture', TITLE]);
    for (const text of written) {
      expect(styleOf(text).color).toBe(ON_PICTURE);
    }
    expect(iconsIn(ink)).toEqual([{ name: 'circle.lefthalf.filled', tintColor: ON_PICTURE }]);
    expect(styleOf(title())).toMatchObject({
      fontFamily: tokens.fonts.title,
      fontSize: tokens.titleSizes.subheading,
    });
  });

  test('a long title is cut at three lines, and whole in the label', async () => {
    await show([started({ title: LONG })]);

    expect(title(LONG).props.numberOfLines).toBe(3);
    expect(card().props.accessibilityLabel).toContain(`, ${LONG}, `);
    // Its picture grows with it.
    const { height, aspectRatio, minHeight } = styleOf(picture());
    expect([height, aspectRatio]).toEqual([undefined, undefined]);
    expect(minHeight).toBeGreaterThan(0);
  });

  test('an item without cover shows its pattern, its icon above what is written', async () => {
    await show([started()]);

    expect(pictureIn(card())).toMatchObject({
      layers: ['ink-pattern', 'icon'],
      drawing: { fill: '#34587C', curves: '#FFFFFF', symbols: ['link'] },
    });
    const surface = within(card()).getByTestId('ink-pattern', hidden).parent!;
    const { justifyContent, paddingTop } = styleOf(surface);
    expect(justifyContent).toBe('flex-start');
    // Under a title that fills the picture, at the largest standard text size, the icon still ends
    // before the first letter.
    const icon = tokens.textSizes.heading * 1.353;
    const fade = within(picture()).getByTestId('cover-card-fade', hidden);
    expect(Number(paddingTop) + icon).toBeLessThanOrEqual(Number(styleOf(fade).height));
  });

  test('its category keeps its icon and its colour, under the picture', async () => {
    await show([started()]);

    expect(categoryIconIn(card())).toMatchObject({ colour: '#34587C' });
    const path = within(card()).getByText(/^Dev › Java & Spring · /);
    expect(path.props.numberOfLines).toBeUndefined();
    expect(within(picture()).queryByText(/^Dev/)).toBeNull();
  });

  test.each([
    ['a link', {}, 'link', 'example.com', 'Lien, example.com, Tutoriel'],
    ['a link without site', { site_name: null }, 'link', 'Lien', 'Lien, Tutoriel'],
    ['an image', { kind: 'image', site_name: null }, 'photo', 'Image', 'Image, Tutoriel'],
  ] as const)(
    'it tells what the item is, on the card and in the label: %s',
    async (_kind, overrides, icon, origin, label) => {
      await renderApp({
        content: {
          items: [started({ ...overrides, content_type: 'tutorial' })],
          categories: [DEV, JAVA],
          contentTypes: [aContentType('tutorial', 'Tutoriel')],
        },
      });

      const line = within(card()).getByText(origin);
      expect(line).toBeVisible();
      expect(iconsIn(line.parent!)).toEqual([{ name: icon, tintColor: light.textMuted }]);
      expect(within(picture()).queryByText(origin)).toBeNull();
      expect(within(card()).getByText(/ · Tutoriel · encore/)).toBeVisible();
      expect(card().props.accessibilityLabel).toContain(`Java & Spring, ${label}, encore ~7 min, `);
    },
  );

  test('a note of the type Note says it once', async () => {
    const note = { kind: 'note', site_name: null, content_type: 'note', reading_minutes: null };
    await renderApp({
      content: {
        items: [started({ ...(note as Partial<Item>), category_id: null })],
        contentTypes: [aContentType('note', 'Note')],
      },
    });

    const texts = allTexts(card()).map(textOf);
    expect(texts).toEqual(['Reprendre la lecture', TITLE, 'Note', 'À trier', '45\u00a0%']);
    expect(card().props.accessibilityLabel).toBe(
      `Reprendre la lecture, ${TITLE}, À trier, Note, laissé à 45 %`,
    );
  });

  test('a pinned private item says so at its foot and in its label', async () => {
    await show([started({ is_pinned: true, is_private: true })]);

    for (const mark of ['Épinglé', 'Privé']) {
      expect(within(card()).getByLabelText(mark)).toBeVisible();
      expect(within(picture()).queryByLabelText(mark)).toBeNull();
    }
    expect(card().props.accessibilityLabel).toBe(
      'Reprendre la lecture, Kubernetes : régler les probes, Dev › Java & Spring, Lien, example.com, encore ~7 min, épinglé, privé, laissé à 45 %',
    );
  });

  test.each([
    [
      'En attente',
      'Lien, example.com, encore ~7 min, en attente, laissé à 45 %',
      { status: 'queued' },
    ],
    ['Échec', 'Lien, example.com, encore ~7 min, échec, laissé à 45 %', { status: 'failed' }],
    ['À trier', 'À trier, Lien, example.com, encore ~7 min, laissé à 45 %', { category_id: null }],
  ] as const)('an item « %s » says so at its foot and in its label', async (badge, end, state) => {
    await show([started(state)]);

    expect(within(card()).getByText(badge)).toBeVisible();
    expect(within(picture()).queryByText(badge)).toBeNull();
    expect(card().props.accessibilityLabel).toMatch(new RegExp(`, ${end}$`));
  });

  test('an ordinary item shows no state', async () => {
    await show([started()]);

    expect(within(card()).queryByLabelText(/Épinglé|Privé/)).toBeNull();
    expect(within(card()).queryByText(/^(En attente|Échec|À trier)$/)).toBeNull();
    expect(within(card()).queryByTestId('resume-marks')).toBeNull();
  });

  test.each([
    ['light', 0.45],
    ['dark', 0.8],
  ] as const)('its bar is as long as what is read, and shows: %s', async (scheme, read) => {
    setScheme(scheme);
    await show([started({ read_progress: read })]);

    const { surface, border } = tokens.colors[scheme];
    expect(styleOf(card()).backgroundColor).toBe(surface);
    const bar = within(card()).getByTestId('progress-bar');
    expect(styleOf(bar)).toMatchObject({ height: tokens.sizes.bar, backgroundColor: border });
    const [fill] = bar.children;
    const { backgroundColor, ...drawn } = styleOf(fill as typeof bar);
    expect(drawn).toMatchObject({ height: '100%', transform: [{ scaleX: read }] });
    // It is the colour of the category in this theme, on the card and on its track.
    const colour = String(backgroundColor);
    expect(colour).toBe(categoryColour('#3F71D3', scheme, ''));
    expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colour, border)).toBeGreaterThanOrEqual(3);
  });

  test('it is one button, and VoiceOver meets no picture', async () => {
    const item = started({ cover: aCover('C1') });
    const app = await show([item]);

    expect(card().props.accessibilityLabel).toBe(
      'Reprendre la lecture, Kubernetes : régler les probes, Dev › Java & Spring, Lien, example.com, encore ~7 min, laissé à 45 %',
    );
    expect(within(card()).queryAllByRole('button')).toEqual([]);
    expect(within(card()).queryByRole('link')).toBeNull();
    for (const testID of ['cover', 'cover-image', 'ink-pattern']) {
      expect(within(card()).queryByTestId(testID)).toBeNull();
    }

    await press(card());
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
  });

  test('it answers the finger by its colour', async () => {
    await show([started()]);
    const colour = () => styleOf(card()).backgroundColor;
    expect(colour()).toBe(light.surface);

    await fireEvent(card(), 'pressIn');
    expect(colour()).toBe(light.border);

    await fireEvent(card(), 'pressOut');
    expect(colour()).toBe(light.surface);
  });
});

describe("The large cards of Aujourd'hui carry their title on their cover", () => {
  test('The cards leave their pictures at the largest texts', async () => {
    const cover = aCover('C1');
    await show([
      started({ cover }),
      anItem({ title: `Un ${LONG}`, cover }),
      anItem({ title: `Deux ${LONG}`, cover }),
    ]);
    for (const scale of [1.786, 3.571]) {
      await setFontScale(scale);

      for (const testID of ['cover', 'cover-image', 'ink-pattern', 'cover-card-picture']) {
        expect(screen.queryByTestId(testID, hidden)).toBeNull();
      }
      const cards = [
        [card(), TITLE],
        ...[`Un ${LONG}`, `Deux ${LONG}`].map((name) => [cardOf(name), name] as const),
      ] as const;
      for (const [shown, text] of cards) {
        expect(within(shown).getByText(text, hidden).props.numberOfLines).toBeUndefined();
        expect(styleOf(shown).width).toBeUndefined();
        expect(styleOf(shown.parent!).flexDirection).not.toBe('row');
      }
      // Without the ink, in the colours of the theme.
      expect(styleOf(title()).color).toBe(light.text);
      expect(iconsIn(title().parent!)).toEqual([
        { name: 'circle.lefthalf.filled', tintColor: light.accent },
      ]);
      expect(within(card()).getByText(/^Dev › Java/).props.numberOfLines).toBeUndefined();
    }
  });
});
