// The « Sommaire » of a fiche (RG-149, fiche-redesign design D1, D5): its button, its sheet, and the
// way to a section. On the app's real routes; the reading it must leave alone is in `jumps.test.tsx`.
import { router } from 'expo-router';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions } from 'react-native';

import {
  anAnalysedItem,
  EXAMPLES,
  genericExample,
  noteExample,
  openFiche,
  putBack,
  recipeExample,
  techArticleFiche,
  tipExample,
  type ExampleName,
} from '@/features/fiche/__fixtures__/fiche';
import { anItem, aPassage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  allTexts,
  chooseAction,
  chooseFromMenu,
  followLink,
  layOutFiche,
  layOutSections,
  press,
  pressTab,
  renderApp,
  screenText,
  scrollCommands,
  scrollFiche,
  setSafeArea,
  settle,
  shownTab,
  styleOf,
  textOf,
  type AppOptions,
} from '@/testing/renderApp';

import { themeFor } from '@/ui/theme/theme';

import { announceChoice, type ContentsChoice } from './contentsChoice';
import { outlineOf } from './templates/outline';
import { templateFor } from './templates/templateFor';

/** An iPhone where 675 points show between what the bars cover; a title gone to keeps 8 of air. */
const IPHONE = { height: 874, headerHeight: 116, tabBarHeight: 83 };
const ABOVE = 116 + 8;

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

const sections = (...headings: string[]) =>
  headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` }));
/** An ordinary fiche with these sections and no key point. */
const ficheOf = (...headings: string[]) => ({
  ...genericExample(),
  sections: sections(...headings),
  key_points: [],
});
const SIX = ['Contexte', 'Installation', 'Réglages', 'Pièges', 'Mesures', 'Suite'];
/** Each section of `ficheOf(...SIX)` 600 points below the one before, from the top of the template. */
const SIX_TOPS = Object.fromEntries(SIX.map((_, index) => [`section:${index}`, index * 600]));

const read = { read_status: 'read', read_progress: 1, read_at: '2026-11-25T08:00:00Z' } as const;
const anArticle = (fiche: unknown, overrides: Partial<Item> = {}) =>
  anAnalysedItem(fiche, { title: 'Conférence Go', ...read, ...overrides });

const contentsButton = () => screen.queryByRole('button', { name: /^Sommaire, / });
const openContents = () => press(contentsButton()!);
const sheet = () => within(screen.getByTestId('contents-scroll'));
const rows = () => sheet().getAllByRole('button');
/** The title of each line, without « Tu es ici ». */
const titles = () => rows().map((row) => textOf(allTexts(row)[0]!));
/** The lines marked « Tu es ici ». */
const marked = () =>
  rows()
    .filter((row) => within(row).queryByText('Tu es ici') !== null)
    .map((row) => textOf(allTexts(row)[0]!));
const row = (title: string, rank = 0) =>
  rows().filter((candidate) => textOf(allTexts(candidate)[0]!) === title)[rank]!;

/** What a line of the sheet says to the fiche, said at the moment the test chooses. */
const choose = (choice: ContentsChoice) => act(async () => announceChoice(choice));

/** The titles VoiceOver was sent to since the last call. */
function focused(): string[] {
  const { mock } = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const sent = mock.calls
    .filter(([, event]) => event === 'focus')
    // React Native's jest setup draws a view by a component: its instance holds its props.
    .map(([view]) => {
      const { props } = view as unknown as {
        props: { accessibilityLabel?: string; children: unknown };
      };
      return props.accessibilityLabel ?? String(props.children);
    });
  mock.calls.length = 0;
  return sent;
}

const standardWindow = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...standardWindow, fontScale } }));

/** Tells the height of the reading bar, as iOS does. */
const layOutReadingBar = () =>
  fireEvent(screen.getByTestId('fiche-reading-bar'), 'layout', {
    nativeEvent: { layout: { x: 16, y: 700, width: 370, height: 52 } },
  });

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window: standardWindow }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('A fiche of three sections or more offers its table of contents', () => {
  test('Three sections bring the button', async () => {
    await openFiche([
      anArticle(ficheOf('Un', 'Deux'), { read_status: 'to_read', read_progress: 0 }),
    ]);
    expect(screen.getByRole('header', { name: 'Deux' })).toBeVisible();
    expect(contentsButton()).toBeNull();
    await tearDown();

    await openFiche(
      [anArticle(ficheOf('Un', 'Deux', 'Trois'), { read_status: 'to_read', read_progress: 0 })],
      accepted,
    );
    expect(contentsButton()!.props.accessibilityLabel).toBe('Sommaire, 3 sections, lu à 0 %');
  });

  test('VoiceOver reaches what is over the fiche from its title', async () => {
    const inProgress = {
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-01T08:00:00Z',
    } as const;
    await openFiche([anArticle(ficheOf(...SIX), inProgress)], accepted);
    await layOutFiche({ templateBottom: 3_000 });
    const title = () => screen.getByRole('header', { name: 'Conférence Go' });
    // On a view: a text of React Native gives VoiceOver none of its actions.
    expect(title().type).toBe('View');
    // And selected by a touch, as before.
    expect(within(title()).getByText('Conférence Go').props.selectable).toBe(true);
    expect(actionsOf(title())).toEqual([
      'Reprendre à 40 %',
      'Sommaire',
      "J'ai lu",
      'Modifier le titre',
    ]);
    scrollCommands();

    await chooseAction(title(), 'Reprendre à 40 %');
    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 0.4 * (3_000 - 800) })]);
    expect(actionsOf(title())).toEqual(['Sommaire', "J'ai lu", 'Modifier le titre']);

    await chooseAction(title(), 'Sommaire');
    expect(titles()).toContain('Pièges');
  });

  test('a title has no action without what it would do', async () => {
    const item = anArticle(ficheOf('Un', 'Deux'));
    await openFiche([item]);
    const actions = () => actionsOf(screen.getByRole('header', { name: 'Conférence Go' }));

    expect(contentsButton()).toBeNull();
    expect(actions()).toEqual(["J'ai lu", 'Modifier le titre']);
    await tearDown();

    await openFiche([{ ...item, fiche: undefined, status: 'extracted', analyzed_at: null }]);
    expect(actions()).toEqual(['Modifier le titre']);
  });

  const inProgress = { read_status: 'in_progress', read_progress: 0.4 } as const;

  test('the offer is above the reading bar, which it does not cover', async () => {
    await setFontScale(1);
    await openFiche([anArticle(ficheOf(...SIX), inProgress)], accepted);
    await setSafeArea({ bottom: 34, height: IPHONE.height });
    await layOutReadingBar();

    const footer = screen.getByTestId('fiche-footer');
    expect(within(footer).getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();
    expect(within(footer).queryByRole('button', { name: /^Sommaire, / })).toBeNull();
    const bar = styleOf(screen.getByTestId('fiche-reading-bar'));
    expect(styleOf(footer).bottom).toBe(Number(bar.bottom) + 52 + 8);
  });

  test('the offer is above the button with large texts', async () => {
    await setFontScale(3.118);
    await openFiche([anArticle(ficheOf(...SIX), inProgress)], accepted);

    const footer = screen.getByTestId('fiche-footer');
    expect(styleOf(footer).flexDirection).toBeUndefined();
    const [offer, button] = footer.children as (typeof footer)[];
    expect(within(offer!).getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();
    expect(within(button!).getByRole('button', { name: /^Sommaire, / })).toBeVisible();
  });

  test('touches beside the button go to the fiche', async () => {
    await openFiche([anArticle(ficheOf(...SIX))]);

    expect(screen.getByTestId('fiche-footer').props.pointerEvents).toBe('box-none');
  });

  test('What is below the fiche does not bring the button', async () => {
    const fiche = { ...tipExample(), materials: [], warnings: [], extra_sections: [] };
    await openFiche([anArticle(fiche, { annotations: 'À relire.', user_note: 'Vu ce matin.' })]);

    expect(screen.getByText('Mes annotations')).toBeVisible();
    expect(screen.getByText('Note de capture')).toBeVisible();
    expect(contentsButton()).toBeNull();
  });

  test('A fiche shown by the fallback has no table of contents', async () => {
    const texts = Array.from({ length: 10 }, (_, index) => `Un texte fictif, le numéro ${index}.`);
    await openFiche([anArticle({ template: 'event', agenda: texts })]);

    for (const text of texts) {
      expect(screen.getByText(text)).toBeVisible();
    }
    expect(contentsButton()).toBeNull();
  });

  test('an item without fiche has no table of contents', async () => {
    await openFiche([anItem({ title: 'Sans fiche', status: 'extracted', annotations: 'À lire.' })]);

    expect(screen.getByText('Mes annotations')).toBeVisible();
    expect(contentsButton()).toBeNull();
  });

  test('The button says how far the fiche is read', async () => {
    await openFiche([anArticle(ficheOf(...SIX.slice(0, 5)))], accepted);
    await layOutFiche({ templateBottom: 3_000 });

    await scrollFiche(0.42 * (3_000 - 800));

    expect(contentsButton()!.props.accessibilityLabel).toBe('Sommaire, 5 sections, lu à 42 %');
  });

  test.each([1, 3.118])(
    'The end of the fiche is not under the button (text size %d)',
    async (fontScale) => {
      await setFontScale(fontScale);
      const item = anArticle(ficheOf(...SIX), { analysis_cost_micro_usd: 1_400 });
      await openFiche([item]);
      await layOutFiche({ templateBottom: 3_000, ...IPHONE });
      // The reading bar at the standard sizes, the round button in the corner at the largest ones.
      const inBar = fontScale === 1;
      if (inBar) {
        await layOutReadingBar();
      }

      const scroll = screen.getByTestId('fiche-scroll');
      expect(screenText(scroll).split('\n').at(-1)).toMatch(/^Coût de l'analyse/);
      const { paddingBottom } = styleOf({
        props: { style: scroll.props.contentContainerStyle },
      } as never) as { paddingBottom: number };
      // Scrolled to its end, the content stops at what iOS keeps at the bottom: the button is above
      // it, over the room left free under the last line.
      const { height, minHeight } = styleOf(contentsButton()!);
      const button = Number(inBar ? minHeight : height);
      const holder = screen.getByTestId(inBar ? 'fiche-reading-bar' : 'fiche-footer');
      expect(button).toBeGreaterThanOrEqual(44);
      expect(paddingBottom).toBeGreaterThanOrEqual(button + Number(styleOf(holder).bottom) - 83);
      expect(within(scroll).queryByRole('button', { name: /^Sommaire, / })).toBeNull();
    },
  );
});

describe('The table of contents lists what the fiche really shows', () => {
  const EXTRA = sections('Compatibilité', 'Historique');
  const withExtra = (name: ExampleName): unknown =>
    name === 'tech_article' || name === 'generic'
      ? EXAMPLES[name]
      : { ...EXAMPLES[name], extra_sections: EXTRA };
  const LONG_ENOUGH = (Object.keys(EXAMPLES) as ExampleName[]).filter(
    (name) => outlineOf(templateFor(withExtra(name))).sections.length >= 3,
  );

  test.each(LONG_ENOUGH)('Every section shown has its line, in its order (%s)', async (name) => {
    const item = anArticle(withExtra(name), { annotations: 'À relire.' });
    await openFiche([item]);
    /** The titles of first level the template draws. */
    const shown = screen
      .getByTestId('fiche-template')
      .queryAll((node) => node.type === 'Text' && node.props.accessibilityRole === 'header')
      .filter((node) => styleOf(node).fontSize === themeFor('light').titleSizes.subheading)
      .map((node) => textOf(node));

    await openContents();

    expect(titles()).toEqual(['Début de la fiche', ...shown, 'Mes annotations']);
  });

  test('An empty list has no line', async () => {
    const fiche = {
      ...techArticleFiche(),
      details: sections('Un', 'Deux', 'Trois'),
      key_changes: [],
      pitfalls: [],
      links: [],
    };
    await openFiche([anArticle(fiche)]);

    await openContents();

    expect(titles()).toEqual(['Début de la fiche', 'Un', 'Deux', 'Trois']);
  });

  test('A section emptied by the user has no line', async () => {
    const pitfalls = ['Un premier piège.', 'Un second piège.'];
    const item = anArticle({ ...techArticleFiche(), pitfalls });
    const removed = pitfalls.map((text, index) =>
      aPassage(item, { path: `pitfalls/${index}`, text }, null, { change: 'removed' }),
    );
    const app = await openFiche([{ ...item, passages: removed }]);

    await openContents();
    const before = titles();
    await press(screen.getByRole('button', { name: 'OK' }));
    await putBack(app, item, removed[0]!);
    await openContents();

    expect(before).not.toContain('Pièges');
    expect(titles()).toEqual([...before.slice(0, 3), 'Pièges', ...before.slice(3)]);
  });

  test('A long title is whole', async () => {
    await setFontScale(3.118);
    const long = 'Un titre fictif vraiment très long '
      .repeat(6)
      .slice(0, 179)
      .trimEnd()
      .padEnd(180, '.');
    await openFiche([anArticle(ficheOf('Un', long, 'Trois'))]);

    await openContents();

    expect(long).toHaveLength(180);
    expect(titles()).toContain(long);
    for (const text of allTexts(screen.getByTestId('contents-scroll'))) {
      expect(text.props.numberOfLines).toBeUndefined();
    }
  });

  test('Two sections of the same title are two lines', async () => {
    await openFiche([anArticle(ficheOf('Installation', 'Réglages', 'Installation', 'Suite'))]);
    await layOutFiche({ templateBottom: 5_000, templateTop: 300, ...IPHONE });
    await layOutSections(
      { 'section:0': 0, 'section:1': 600, 'section:2': 1_200, 'section:3': 1_800 },
      { contentHeight: 6_000 },
    );
    await openContents();
    scrollCommands();

    await press(row('Installation', 1));

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 300 + 1_200 - ABOVE })]);
  });

  test('The parts below the fiche are listed when present', async () => {
    const note = anArticle(
      { ...noteExample(), extra_sections: EXTRA },
      { kind: 'note', url: null, annotations: 'À relire.', user_note: 'une idée fictive' },
    );
    await openFiche([note]);
    await openContents();
    expect(titles().slice(-2)).toEqual(['Mes annotations', 'Texte de la note']);
    await tearDown();

    await openFiche([anArticle(ficheOf('Un', 'Deux', 'Trois'))]);
    await openContents();
    expect(titles().at(-1)).toBe('Trois');
  });

  test('The section being read is said in words', async () => {
    await openFiche([anArticle(ficheOf(...SIX))], accepted);
    await layOutFiche({ templateBottom: 5_000, templateTop: 300, ...IPHONE });
    await layOutSections(SIX_TOPS, { contentHeight: 6_000 });
    // « Pièges » went past the top, « Mesures » did not reach it.
    await scrollFiche(300 + 3 * 600 - ABOVE + 40, { height: IPHONE.height });

    await openContents();

    expect(marked()).toEqual(['Pièges']);
    expect(row('Pièges').props.accessibilityLabel).toBe('Pièges, section 4 sur 6, tu es ici');
    expect(row('Mesures').props.accessibilityLabel).toBe('Mesures, section 5 sur 6');
    expect(screenText(screen.getByTestId('contents-scroll'))).not.toMatch(/déjà|lue?s?\b/i);
  });

  test.each<[string, Partial<Item>, string]>([
    ['annotations', { annotations: 'À relire.' }, 'Mes annotations'],
    ['note', { user_note: 'Vu ce matin.' }, 'Note de capture'],
  ])('the reader may be below the fiche (%s)', async (key, overrides, title) => {
    await openFiche([anArticle(ficheOf(...SIX), overrides)], accepted);
    await layOutFiche({ templateBottom: 5_000, templateTop: 300, ...IPHONE });
    await layOutSections({ ...SIX_TOPS, [key]: 5_200 }, { contentHeight: 8_000 });
    await scrollFiche(5_300, { height: IPHONE.height });

    await openContents();

    expect(marked()).toEqual([title]);
    expect(row(title).props.accessibilityLabel).toBe(`${title}, tu es ici`);
  });

  test('before the first title, the reader is at the start', async () => {
    await openFiche([anArticle(ficheOf(...SIX))]);
    await layOutFiche({ templateBottom: 5_000, templateTop: 300, ...IPHONE });
    await layOutSections(SIX_TOPS);

    await openContents();

    expect(marked()).toEqual(['Début de la fiche']);
    expect(row('Début de la fiche').props.accessibilityLabel).toBe('Début de la fiche, tu es ici');
  });

  test('OK leaves the fiche where it was', async () => {
    const app = await openFiche([anArticle(ficheOf(...SIX))], accepted);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(0.42 * (3_000 - 800));
    await openContents();
    scrollCommands();
    const sent = app.writes.requests.length;

    await press(screen.getByRole('button', { name: 'OK' }));

    expect(screen.queryByTestId('contents-scroll')).toBeNull();
    expect(scrollCommands()).toEqual([]);
    expect(app.writes.requests).toHaveLength(sent);
    expect(contentsButton()!.props.accessibilityLabel).toMatch(/lu à 42 %$/);
  });

  test('The table of contents is read offline', async () => {
    await openFiche([anArticle(ficheOf(...SIX))], {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await layOutFiche({ templateBottom: 5_000, templateTop: 300, ...IPHONE });
    await layOutSections(SIX_TOPS, { contentHeight: 6_000 });
    await openContents();
    scrollCommands();

    await press(row('Mesures'));

    expect(scrollCommands()).toEqual([
      expect.objectContaining({ y: 300 + SIX_TOPS['section:4']! - ABOVE }),
    ]);
  });

  test('A table of contents opened for an item that is gone says so', async () => {
    const app = await renderApp({ content: { items: [anArticle(ficheOf(...SIX))] } });

    await act(async () => router.push({ pathname: '/contents/[id]', params: { id: anItem().id } }));
    await settle();

    expect(sheet().getByText("Cet élément n'est plus dans ta bibliothèque.")).toBeVisible();
    expect(sheet().queryAllByRole('button')).toEqual([]);
    await press(screen.getByRole('button', { name: 'OK' }));
    expect(app.pathname()).toBe('/');
  });
});

describe('Choosing a section takes the fiche there', () => {
  /** The fiche of six sections, laid out, « Pièges » 2 400 points down its content. */
  async function openSix(overrides: Partial<Item> = {}, tops: Record<string, number> = SIX_TOPS) {
    const item = anArticle(ficheOf(...SIX), overrides);
    const app = await openFiche([item], accepted);
    await layOutFiche({ templateBottom: 5_000, templateTop: 600, ...IPHONE });
    await layOutSections(tops, { contentHeight: 6_000 });
    scrollCommands();
    focused();
    return { app, item };
  }

  test('A line takes the fiche to its section', async () => {
    const { app, item } = await openSix();
    await openContents();

    await press(row('Pièges'));

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(screen.queryByTestId('contents-scroll')).toBeNull();
    expect(scrollCommands()).toEqual([{ y: 2_400 - ABOVE, animated: true }]);
  });

  test('A short last section stops at the end of the content', async () => {
    await openSix({ annotations: 'À relire.' });
    await layOutSections({ annotations: 5_900 });
    await openContents();

    await press(row('Mes annotations'));

    expect(scrollCommands()).toEqual([{ y: 6_000 + 83 - 874, animated: true }]);
  });

  test('Début de la fiche goes back to the top', async () => {
    await openSix();
    await scrollFiche(2_000, { height: IPHONE.height });
    await openContents();

    await press(row('Début de la fiche'));
    await settle();

    expect(scrollCommands()).toEqual([{ y: -116, animated: true }]);
    expect(focused()).toEqual(['Conférence Go']);
  });

  test('With reduced motion the fiche is there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openSix();
    await openContents();

    await press(row('Pièges'));

    expect(scrollCommands()).toEqual([{ y: 2_400 - ABOVE, animated: false }]);
  });

  test('VoiceOver is on the title chosen', async () => {
    await openSix({ annotations: 'À relire.' });
    await layOutSections({ annotations: 5_100 });
    await openContents();
    await press(row('Pièges'));
    await settle();
    expect(focused()).toEqual(['Pièges']);

    await openContents();
    await press(row('Mes annotations'));
    await settle();
    expect(focused()).toEqual(['Mes annotations']);
  });

  test('VoiceOver is on the title of the part, not on one inside it', async () => {
    const recipe = recipeExample();
    const fiche = {
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient, index) => ({
        ...ingredient,
        group: index < 2 ? 'Pâte' : 'Garniture',
      })),
    };
    await openFiche([anArticle(fiche)]);
    expect(screen.getByRole('header', { name: 'Garniture' })).toBeVisible();
    await layOutFiche({ templateBottom: 5_000, ...IPHONE });
    await layOutSections({ ingredients: 400 }, { contentHeight: 6_000 });
    focused();

    await openContents();
    await press(row('Ingrédients'));
    await settle();

    expect(focused()).toEqual(['Ingrédients']);
  });

  test('A section not laid out yet is reached once it is', async () => {
    await openSix({}, { 'section:0': 0, 'section:1': 600 });
    await openContents();
    await press(row('Suite'));
    expect(scrollCommands()).toEqual([]);

    await layOutSections({ 'section:4': 2_400 });
    expect(scrollCommands()).toEqual([]);
    await layOutSections({ 'section:5': 3_000 });
    expect(scrollCommands()).toEqual([{ y: 3_600 - ABOVE, animated: true }]);

    await layOutSections({ 'section:5': 3_050 });
    expect(scrollCommands()).toEqual([]);
  });

  test('a section is reached even when its fiche is laid out after it', async () => {
    await openFiche([anArticle(ficheOf(...SIX))], accepted);
    await layOutSections(SIX_TOPS, { contentHeight: 6_000 });
    scrollCommands();
    await openContents();
    await press(row('Pièges'));
    expect(scrollCommands()).toEqual([]);

    await layOutFiche({ templateBottom: 5_000, templateTop: 600, ...IPHONE });

    expect(scrollCommands()).toEqual([{ y: 2_400 - ABOVE, animated: true }]);
  });

  test('a section waited for is forgotten when the user scrolls', async () => {
    await openSix({}, { 'section:0': 0 });
    await openContents();
    await press(row('Suite'));

    await scrollFiche(40, { height: IPHONE.height });
    await layOutSections({ 'section:5': 3_000 });

    expect(scrollCommands()).toEqual([]);
  });

  test('a section waited for is forgotten when the fiche is analysed again', async () => {
    const { app, item } = await openSix({}, { 'section:0': 0 });
    await openContents();
    await press(row('Suite'));

    await app.syncs({ items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z' }] });
    await layOutSections({ 'section:5': 3_000 });

    expect(scrollCommands()).toEqual([]);
  });

  test('A section gone after another analysis moves nothing', async () => {
    const { app, item } = await openSix();
    const again = {
      ...item,
      analyzed_at: '2026-12-03T03:00:00Z',
      fiche: ficheOf('Contexte', 'Mesures', 'Suite') as Item['fiche'],
    };
    await openContents();
    const before = row('Pièges');

    await app.syncs({ items: [again] });
    expect(titles()).toEqual(['Début de la fiche', 'Contexte', 'Mesures', 'Suite']);
    // Pressed as the sync was coming: the line of the fiche that is gone.
    expect(before).not.toBeOnTheScreen();
    await press(screen.getByRole('button', { name: 'OK' }));
    await settle();

    expect(scrollCommands()).toEqual([]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('a section chosen on a fiche replaced since moves nothing', async () => {
    const { app, item } = await openSix();
    await openContents();
    await app.syncs({ items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z' }] });

    // The line was pressed before the sheet had the new fiche: « section:3 » is another section now.
    await choose({ itemId: item.id, on: item.analyzed_at!, key: 'section:3' });
    await press(screen.getByRole('button', { name: 'OK' }));
    await settle();

    expect(scrollCommands()).toEqual([]);
  });

  test('a fiche answers the sheet it opened alone', async () => {
    // Another sheet of the fiche is shown, so the choice is not for this one.
    const { item } = await openSix();
    await chooseFromMenu('Annoter');

    await choose({ itemId: item.id, on: item.analyzed_at!, key: 'section:3' });
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();

    expect(scrollCommands()).toEqual([]);
  });

  test('a sheet closed by OK leaves the fiche deaf to the other tab', async () => {
    const { item } = await openSix();
    await openContents();
    await press(screen.getByRole('button', { name: 'OK' }));

    // The other tab opens the same item, and goes to one of its sections.
    await followLink('/');
    await choose({ itemId: item.id, on: item.analyzed_at!, key: 'section:3' });
    await pressTab('library');
    await settle();

    expect(scrollCommands()).toEqual([]);
  });

  test('the same item open in the other tab does not move', async () => {
    const { item } = await openSix();
    const inLibrary = contentsButton()!;
    const fiche = (tab: '(today)' | '(library)') =>
      ({ pathname: `/(tabs)/${tab}/item/[id]`, params: { id: item.id } }) as const;
    await followLink('/');
    await followLink(fiche('(today)'));
    expect(screen.getAllByTestId('fiche-scroll')).toHaveLength(2);
    await layOutFiche({ templateBottom: 5_000, templateTop: 600, ...IPHONE });
    await layOutSections(SIX_TOPS, { contentHeight: 6_000 });
    await followLink(fiche('(library)'));
    expect([shownTab(), screen.getAllByTestId('fiche-scroll').length]).toEqual(['library', 2]);
    scrollCommands();

    await press(inLibrary);
    await press(row('Pièges'));
    expect(scrollCommands()).toEqual([{ y: 2_400 - ABOVE, animated: true }]);

    // The other fiche heard the choice too, and is now the one shown.
    await followLink(fiche('(today)'));
    expect([shownTab(), screen.getAllByTestId('fiche-scroll').length]).toEqual(['today', 2]);
    expect(scrollCommands()).toEqual([]);
  });
});
