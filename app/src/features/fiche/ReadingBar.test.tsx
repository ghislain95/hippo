// The reading bar at the bottom of a fiche (RG-149, glass-bars design D4), on the app's real routes: what
// it says, and what it covers. Its « Sommaire » is in `ContentsSheet.test.tsx`.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  ficheProgress,
  goBack,
  layOutFiche,
  layOutSections,
  press,
  scrollCommands,
  scrollFiche,
  setSafeArea,
  settle,
  styleOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import tokens from '@/ui/theme/tokens.json';

const hidden = { includeHiddenElements: true };

/** 800 points show between the native bar and the home indicator. */
const IPHONE = { height: 800 + 116 + 34, headerHeight: 116, tabBarHeight: 34 };
/** The same, while iOS counts the tab bar for the screens of the tabs. */
const UNDER_TABS = { bottom: 34, inTabs: 83, height: IPHONE.height };
/** The offset that puts the content `y` under the native bar. */
const at = (y: number) => y - IPHONE.headerHeight;

const TOP = 'Début de la fiche';
const TEN = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];
const FIVE = ['Contexte', 'Installation', 'Réglages', 'Pièges', 'Suite'];
const aFiche = (headings: readonly string[], overrides: Partial<Item> = {}) =>
  anAnalysedItem(
    {
      ...genericExample(),
      sections: headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
      key_points: [],
    },
    { title: 'Conférence Go', ...overrides },
  );

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

/** The positions sent to the server. */
const progressBodies = (app: App) =>
  app.writes.requests.filter(({ path }) => path.endsWith('/progress')).map(({ body }) => body);

const bar = () => screen.getByTestId('fiche-reading-bar');
/** What is written on what opens the « Sommaire »: « J'ai lu » is beside it. */
const written = () =>
  within(within(bar()).getByRole('button', { name: /^Sommaire, / })).getAllByText(/./);
/** The title and the place written there; what is on its way out is not said any more. */
const said = () => written().map((text) => String(text.props.children));

/** Tells the height of the bar, as iOS does. */
const layOutBar = (height: number) =>
  fireEvent(bar(), 'layout', {
    nativeEvent: { layout: { x: 16, y: 700, width: 370, height } },
  });

/** Opens a fiche whose sections are 600 points one below the other, from 200 points down. */
async function open(headings: readonly string[], overrides: Partial<Item> = {}): Promise<App> {
  const app = await openFiche([aFiche(headings, overrides)], accepted);
  const templateBottom = 200 + headings.length * 600;
  await layOutFiche({ templateTop: 200, templateBottom, ...IPHONE });
  await layOutSections(
    Object.fromEntries(headings.map((_, index) => [`section:${index}`, index * 600])),
    { contentHeight: templateBottom + 2_800 },
  );
  return app;
}
/** The offset at which the section of this rank, from 1, has just reached the top. */
const atSection = (rank: number) => at(200 + (rank - 1) * 600 - 8);

/** Chooses a line of the « Sommaire », and gives where the fiche is asked to scroll. */
async function choose(title: string): Promise<unknown> {
  await press(within(bar()).getByRole('button', { name: /^Sommaire, / }));
  scrollCommands();
  await press(
    within(screen.getByTestId('contents-scroll')).getByRole('button', {
      name: new RegExp(`^${title.replaceAll(' ', '.')}(,|$)`),
    }),
  );
  return scrollCommands()[0];
}
/** iOS tells the end of a scroll by the app as that of a throw, if there was anything to scroll. */
const endScroll = () =>
  fireEvent(screen.getByTestId('fiche-scroll'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: 0, y: 0 } },
  });
/** What the bar names at each of these offsets, without any finger. */
async function namesAt(offsets: readonly number[]): Promise<unknown[]> {
  const names: unknown[] = [];
  for (const y of offsets) {
    await scrollFiche(y, { ...IPHONE, drag: false });
    names.push(said()[0]);
  }
  return names;
}

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('A fiche of three sections or more offers its table of contents', () => {
  test('The reading bar names the section reached', async () => {
    await open(FIVE);
    expect(said()).toEqual(['Début de la fiche', 'Sommaire']);

    await scrollFiche(at(200 + 600 - 8), IPHONE);
    expect(said()).toEqual(['Installation', 'Sommaire · 2 sur 5']);

    await scrollFiche(at(0), IPHONE);
    expect(said()).toEqual(['Début de la fiche', 'Sommaire']);
  });

  test('its name slides to the next one, and changes at once with reduced motion', async () => {
    await open(FIVE);
    await scrollFiche(at(200 + 600), IPHONE);
    const comes = () => styleOf(within(bar()).getAllByTestId('relay-comes')[0]!).animationName;
    expect(comes()).toBeDefined();
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await open(FIVE);
    await scrollFiche(at(200 + 600), IPHONE);
    expect(said()).toEqual(['Installation', 'Sommaire · 2 sur 5']);
    expect(comes()).toBeUndefined();
    expect(within(bar()).queryByTestId('relay-leaves', hidden)).toBeNull();
  });

  test('a section laid out under the eyes is named without any scroll', async () => {
    await open(FIVE);
    await scrollFiche(at(200 + 600), IPHONE);

    // What is above it is lower: the text size changed, or an image came.
    await layOutSections({ 'section:1': 900 });

    expect(said()).toEqual(['Contexte', 'Sommaire · 1 sur 5']);
  });

  test('A jump over several sections changes the name once', async () => {
    await open(TEN);
    expect(await choose('Neuf')).toEqual({ y: atSection(9), animated: true });

    const names = await namesAt([2, 4, 7, 9].map(atSection));
    expect(names).toEqual([TOP, TOP, TOP, TOP]);
    await endScroll();
    expect(said()).toEqual(['Neuf', 'Sommaire · 9 sur 10']);

    // The next scroll is followed again, a finger on it or not.
    expect(await namesAt([8, 7].map(atSection))).toEqual(['Huit', 'Sept']);
  });

  test('« Reprendre » and « Revenir » change the name once too', async () => {
    await open(TEN, {
      read_status: 'in_progress',
      read_progress: 0.8,
      read_progress_at: '2026-12-03T05:00:00Z',
    });
    await press(screen.getByRole('button', { name: 'Reprendre à 80 %' }));
    const [resumed] = scrollCommands() as { y: number }[];
    expect(await namesAt([atSection(4), resumed!.y])).toEqual([TOP, TOP]);
    await endScroll();
    expect(said()[0]).toBe('Sept');

    await choose('Deux');
    expect(await namesAt([atSection(2)])).toEqual(['Sept']);
    await endScroll();
    expect(await choose('Revenir à 80 %')).toEqual({ y: resumed!.y, animated: true });
    expect(await namesAt([atSection(5), resumed!.y])).toEqual(['Deux', 'Deux']);
    await endScroll();
    expect(said()[0]).toBe('Sept');
  });

  test('a finger that takes the fiche on its way is followed at once', async () => {
    await open(TEN);
    await choose('Neuf');
    expect(await namesAt([atSection(5)])).toEqual([TOP]);

    await fireEvent(screen.getByTestId('fiche-scroll'), 'scrollBeginDrag');

    expect(said()[0]).toBe('Cinq');
    expect(await namesAt([atSection(4)])).toEqual(['Quatre']);
  });

  test('the « Sommaire » opened on the way says where the fiche is, not what the bar waits for', async () => {
    await open(TEN);
    await choose('Neuf');
    expect(await namesAt([atSection(5)])).toEqual([TOP]);

    await press(within(bar()).getByRole('button', { name: /^Sommaire, / }));

    const lines = within(screen.getByTestId('contents-scroll')).getAllByRole('button', {
      name: /, tu es ici$/,
    });
    expect(lines.map((line) => line.props.accessibilityLabel)).toEqual([
      'Cinq, section 5 sur 10, tu es ici',
    ]);
  });

  test('a scroll iOS tells no end of never holds the name', async () => {
    await open(TEN);
    await scrollFiche(atSection(4), IPHONE);
    // Already there, iOS scrolls nothing and says nothing.
    await choose('Quatre');
    expect(await namesAt([atSection(3)])).toEqual(['Trois']);
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await open(TEN);
    expect(await choose('Neuf')).toEqual({ y: atSection(9), animated: false });
    expect(await namesAt([atSection(9)])).toEqual(['Neuf']);
  });

  test('a jump cut without an end frees the name after a while', async () => {
    await open(TEN);
    await choose('Neuf');
    expect(await namesAt([atSection(5)])).toEqual([TOP]);

    // Stopped there by a touch, by the status bar or by VoiceOver: iOS may tell nothing of it.
    await settle(1_000);

    expect(await namesAt([atSection(5) + 40])).toEqual(['Cinq']);
  });

  test('VoiceOver reads the section reached as the value of the bar', async () => {
    const value = () =>
      screen.getByRole('button', { name: /^Sommaire, 5 sections, / }).props.accessibilityValue.text;
    await open(FIVE, { annotations: 'À relire.' });
    await layOutSections({ annotations: 3_300 });
    expect(value()).toBe('Début de la fiche');

    await scrollFiche(atSection(2), IPHONE);
    expect(value()).toBe('Installation, 2 sur 5');
    // Round, it shows no title: it says the same.
    await setFontScale(1.786);
    expect(value()).toBe('Installation, 2 sur 5');

    await scrollFiche(at(3_300 - 8), IPHONE);
    expect(value()).toBe('Mes annotations');
  });

  test('What the reading bar covers is not read yet', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    await layOutFiche({ templateBottom: 3_000, height: 800 + 34, tabBarHeight: 34 });
    await layOutSections({}, { contentHeight: 4_000 });
    await layOutBar(80);

    await scrollFiche(2_200, { height: 800 + 34 });
    expect(ficheProgress()).toBeLessThan(100);

    await scrollFiche(2_280, { height: 800 + 34 });
    expect(ficheProgress()).toBe(100);
  });

  test('A short fiche whose end is under the reading bar is not read', async () => {
    /** What is recorded of a fiche opened then left, its template ending there. */
    const recorded = async (templateBottom: number) => {
      const app = await openFiche([aFiche(FIVE.slice(0, 3))], accepted);
      await layOutFiche({ templateBottom, ...IPHONE });
      // iOS still counts the tabs for the screens they are over.
      await setSafeArea(UNDER_TABS);
      await layOutBar(52);
      await goBack();
      await settle();
      const bodies = progressBodies(app);
      await tearDown();
      return bodies;
    };

    // 748 points show above the bar.
    expect(await recorded(749)).toEqual([{ read_progress: 0 }]);
    expect(await recorded(748)).toEqual([{ read_progress: 0 }, { read_progress: 1 }]);
  });

  test('the place resumed does not count the tabs, which are not there', async () => {
    await open(FIVE, {
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-03T05:00:00Z',
    });
    await setSafeArea(UNDER_TABS);
    await layOutBar(52);
    scrollCommands();

    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));

    // 748 points show, above the bar: the template ends 3 200 points down.
    const y = expect.closeTo(at(0.4 * (3_200 - 748)), 5);
    expect(scrollCommands()).toEqual([{ y, animated: true }]);
  });

  test('Below the last section the bar says where one is', async () => {
    await open(FIVE, { annotations: 'Une longue note. '.repeat(200) });
    await layOutSections({ annotations: 3_300 });

    await scrollFiche(at(3_300 - 8), IPHONE);

    expect(said()).toEqual(['Mes annotations', 'Sommaire']);
  });

  test('The ring alone leaves its room to a large text', async () => {
    const name = 'Sommaire, 5 sections, lu à 0 %';
    await open(FIVE);
    expect(within(bar()).getByRole('button', { name })).toBeVisible();

    await setFontScale(1.786);

    expect(screen.queryByTestId('fiche-reading-bar')).toBeNull();
    const button = screen.getByRole('button', { name });
    const { width, height } = styleOf(button);
    expect(width).toBe(height);
    expect(Number(width)).toBeGreaterThanOrEqual(44);
    expect(within(button).queryAllByText(/./)).toEqual([]);
    expect(within(button).getByTestId('progress-ring', hidden)).toBeTruthy();
  });

  test('its texts are in the colour of the text, the only one read on dark glass', async () => {
    await open(FIVE);
    await scrollFiche(atSection(2), IPHONE);

    const colours = written().map((text) => styleOf(text).color);
    expect(colours).toEqual([tokens.colors.light.text, tokens.colors.light.text]);
  });

  test('its ring has the colour of the category', async () => {
    await openFiche([aFiche(FIVE, { category_id: 3 })], {
      ...accepted,
      content: { categories: [aCategory(3, 'Tech', { color: '#3A5BC7' })] },
    });

    const [arc] = within(bar()).getAllByTestId('ring-arc', hidden);
    expect(styleOf(arc!).borderColor).toBe('#3A5BC7');
  });
});

describe('The position is measured on the template only', () => {
  test('One progress at a time', async () => {
    const shown = async (headings: readonly string[], y: number) => {
      await openFiche([aFiche(headings)], accepted);
      await layOutFiche({ templateBottom: 3_000 });
      await scrollFiche(y);
      const found = screen.getAllByTestId(/^(progress-ring|fiche-progress)$/, hidden);
      const views = found.map(({ props }) => [props.testID, props.accessibilityValue.now]);
      await tearDown();
      return views;
    };

    // What floats covers 68 of the 800 points, « J'ai lu » alone too: there are as many more to scroll.
    expect(await shown(FIVE.slice(0, 2), 1_134)).toEqual([['fiche-progress', 50]]);
    expect(await shown(FIVE, 1_134)).toEqual([['progress-ring', 50]]);
  });
});
