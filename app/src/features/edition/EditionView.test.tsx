// An edition on screen (edition-screen, edition-redesign design D12): its lines, read or not, its
// dismissed events, its surplus, its end, and how VoiceOver and the text sizes read it. On the app's
// real routes and a real copy; every title is fictitious.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet, useColorScheme } from 'react-native';

import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { chooseInMenu, press, scrollCommands, settle, styleOf, textOf } from '@/testing/renderApp';
import { PATTERN, patternOf } from '@/ui/art/patternOf';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  articlesOf,
  aStory,
  DAY,
  focused,
  hasDot,
  leadersIn,
  pressUndo,
  inOrder,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  swipe,
  textsShown,
  titleColour,
  today,
  top,
} from './__fixtures__/edition';

const nb = '\u00a0';
const { light, dark } = tokens.colors;
/** Every text drawn in Aujourd'hui, its no-break spaces plain. */
const plain = (text: string) => text.replaceAll(nb, ' ');
const said = (text: string) => textsShown().map(plain).includes(text);

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setFontScale(1);
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.restoreAllMocks();
  await tearDown();
});

/** What is drawn around `element` and on it, up to the block of the edition: a colour or a border. */
function boxesAround(element: ReturnType<typeof story>): string[] {
  const boxes: string[] = [];
  let box: typeof element | null = element;
  while (box !== null && box.props.testID !== 'edition') {
    const { backgroundColor, borderWidth, borderRadius } = styleOf(box);
    boxes.push(
      ...Object.entries({ backgroundColor, borderWidth, borderRadius })
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => `${name}: ${String(value)}`),
    );
    box = box.parent;
  }
  return boxes;
}

describe('The edition is scanned by its titles and has an end', () => {
  test('An edition is shown by its titles', async () => {
    await showEdition({
      reading_minutes: 6,
      general: [
        aStory('Arvenel vote son budget', { articles: articlesOf('La Dune', 'Octet', 'Le Phare') }),
        aStory('Le marais gagne du terrain'),
      ],
      tech: [aStory('Brumal 5.0 est sorti', { topic: 'Java et JVM' })],
    });

    expect(
      inOrder(
        "L'édition du matin",
        '3 événements · 6 min · 3 non lues',
        'Actualités',
        'Arvenel vote son budget',
        '3 médias',
        'Le marais gagne du terrain',
        'Octet',
        'Ta veille',
        'Brumal 5.0 est sorti',
        "C'est tout pour ce matin",
        'Prochaine édition vers 6 h 15.',
        "J'ai terminé",
      ),
    ).toBe(true);
    expect(today().queryByText(/^Phrase/)).toBeNull();
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });

  test('Two articles of one media count for one', async () => {
    await showEdition({
      general: [aStory('Arvenel', { articles: articlesOf('Octet', 'La Dune', 'Octet') })],
    });

    expect(said('2 médias')).toBe(true);
    const initials = within(story('Arvenel')).getByTestId('media-initials', {
      includeHiddenElements: true,
    });
    expect(
      within(initials)
        .getAllByText(/./, { includeHiddenElements: true })
        .map((node) => textOf(node)),
    ).toEqual(['O', 'D']);
  });

  test('The unread are counted', async () => {
    const events = stories(9);
    await showEdition({
      reading_minutes: 5,
      general: events,
      story_states: events.map((_, i) => ({ id: i + 1, read: i < 3, dismissed: i === 2 })),
    });

    expect(said('9 événements · 5 min · 6 non lues')).toBe(true);
  });

  test('a line shows its media by their initials, three at most', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', { articles: articlesOf('Octet', 'la Dune', 'Phare', '24 Heures') }),
      ],
    });
    const initials = within(story('Arvenel')).getByTestId('media-initials', {
      includeHiddenElements: true,
    });

    expect(
      within(initials)
        .getAllByText(/./, { includeHiddenElements: true })
        .map((node) => textOf(node)),
    ).toEqual(['O', 'D', 'P']);
    expect(said('4 médias')).toBe(true);
  });

  test('the initials are seen on the page: each round has a colour of its own', async () => {
    await showEdition({ general: [aStory('Arvenel')] });

    const [round] = within(story('Arvenel'))
      .getByTestId('media-initials', { includeHiddenElements: true })
      .queryAll((node) => styleOf(node).borderRadius === tokens.radius.pill);
    expect(styleOf(round!).backgroundColor).toBe(light.soft);
    expect(contrast(light.textMuted, light.soft)).toBeGreaterThanOrEqual(4.5);
  });

  test('the lines lie on the page, a hairline between two, in no box', async () => {
    await showEdition({
      followed: [
        aStory('Lorme', { follow: { id: 'F1', since: '2026-12-14', previous: null } }),
        aStory('Corval', { follow: { id: 'F2', since: '2026-12-14', previous: null } }),
      ],
      general: stories(3),
      tech: stories(1, 'Outil'),
    });

    const rows = today().getAllByTestId('swipe-row');
    const hairline = StyleSheet.hairlineWidth;
    expect(rows.map((row) => styleOf(row).borderTopWidth)).toEqual([
      0,
      hairline,
      0,
      hairline,
      hairline,
      0,
    ]);
    for (const row of rows) {
      const moving = within(row).getByTestId('swipe-moving');
      const line = within(row).getByTestId('edition-story');
      expect([moving, line].map((view) => styleOf(view).backgroundColor)).toEqual([
        light.background,
        light.background,
      ]);
      expect(boxesAround(row)).toEqual([]);
    }
  });

  test('the dismissed and the close events lie on the page too, their « Remettre » at one edge', async () => {
    const yesterday = '2026-12-15';
    const events = stories(3);
    await showEdition([
      anEdition(yesterday, {
        general: [aStory('Lorme', { id: 41 })],
        story_states: [{ id: 41, read: true, dismissed: true }],
      }),
      anEdition(DAY, {
        general: events,
        story_states: events.map((_, i) => ({ id: i + 1, read: i === 0, dismissed: i === 0 })),
        general_close: [
          {
            articles: articlesOf('Octet'),
            dismissed: {
              date: yesterday,
              made_at: `${yesterday}T04:10:00Z`,
              story_id: 41,
              title: 'Lorme',
            },
          },
        ],
      }),
    ]);
    const lines = ['dismissed-line', 'close-line'];
    for (const testID of lines) {
      await press(today().getByTestId(testID));
    }

    for (const testID of [...lines, 'dismissed-story', 'close-story']) {
      expect(boxesAround(today().getByTestId(testID))).toEqual([]);
    }
    // Under the events, then under the line of the dismissed.
    for (const testID of lines) {
      const line = today().getByTestId(testID).parent!;
      expect(styleOf(line).borderTopWidth).toBe(StyleSheet.hairlineWidth);
    }
    const putBack = today().getAllByRole('button', { name: /^Remettre/ });
    expect(putBack).toHaveLength(2);
    expect(putBack.map((button) => styleOf(button.parent!).paddingRight)).toEqual([
      undefined,
      undefined,
    ]);
  });

  test('a line of a section all dismissed has no hairline above it', async () => {
    await showEdition({ general: stories(1) });

    await swipe('Actualité 1', 'left');

    expect(styleOf(today().getByTestId('dismissed-line').parent!).borderTopWidth).toBe(0);
  });

  test('a line answers the finger by its colour', async () => {
    await showEdition({ general: stories(1) });
    const colour = () => styleOf(story('Actualité 1')).backgroundColor;

    await fireEvent(story('Actualité 1'), 'pressIn');
    expect(colour()).toBe(light.border);

    await fireEvent(story('Actualité 1'), 'pressOut');
    expect(colour()).toBe(light.background);
  });

  test('The first event of Actualités leads', async () => {
    await setFontScale(1);
    await showEdition({ general: stories(3), tech: stories(2, 'Outil') });
    const first = { bands: ['Actualité 1'], larger: ['Actualité 1'] };
    expect(leadersIn(today())).toEqual(first);

    // Read, it keeps its place: it still leads.
    await chooseInMenu('Actualité 1,', 'Marquer lue');
    expect(hasDot('Actualité 1')).toBe(false);
    expect(leadersIn(today())).toEqual(first);

    await swipe('Actualité 1', 'left');

    expect(storyTitles()).toEqual(['Actualité 2', 'Actualité 3', 'Outil 1', 'Outil 2']);
    expect(leadersIn(today())).toEqual({ bands: ['Actualité 2'], larger: ['Actualité 2'] });
    // The band is in the app: nothing has an address.
    const asked = screen.root!.queryAll((node) => typeof node.props.source?.uri === 'string');
    expect(asked).toEqual([]);
  });

  test('a next step of « Tu suis » does not lead, nor a tech event when there is no other', async () => {
    await setFontScale(1);
    await showEdition({
      followed: [aStory('Lorme', { follow: { id: 'F1', since: '2026-12-14', previous: null } })],
      general: [],
      tech: stories(1, 'Outil'),
    });

    expect(leadersIn(today())).toEqual({ bands: [], larger: [] });
  });

  test('the band is the pattern of its event, inside its button, and VoiceOver never meets it', async () => {
    await setFontScale(1);
    const [event] = stories(1);
    // An older server gives no identifier: its place draws it.
    for (const [id, key] of [
      [41, '41'],
      [42, '42'],
      [undefined, '@0'],
    ] as const) {
      await showEdition({ general: [{ ...event!, id: id as number }], story_states: [] });

      const curves = within(story('Actualité 1')).getByTestId('ink-pattern-image', {
        includeHiddenElements: true,
      });
      const { marginLeft, width } = styleOf(curves);
      expect(-Number(marginLeft) / Number(width)).toBeCloseTo(
        patternOf(key).centre.x / PATTERN.width,
      );
      for (const testID of ['lead-band', 'ink-pattern', 'ink-pattern-image']) {
        expect(today().queryByTestId(testID)).toBeNull();
      }
      expect(story('Actualité 1').props.accessibilityLabel).toMatch(/^Actualité 1, Octet/);
    }
    expect(patternOf('41').centre.x).not.toBe(patternOf('42').centre.x);
  });

  test.each(['light', 'dark'] as const)(
    'the band is of ink, its curves in ivory: %s',
    async (scheme) => {
      await setFontScale(1);
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      await showEdition({ general: stories(1) });

      const drawn = (testID: string) =>
        styleOf(today().getByTestId(testID, { includeHiddenElements: true }));
      const { backgroundColor } = drawn('lead-band');
      expect(backgroundColor).toBe(light.text);
      expect(drawn('ink-pattern-image').tintColor).toBe(dark.text);
      // It shows on the page of the day, and is as a card on the page of the night.
      expect(contrast(light.text, light.background)).toBeGreaterThanOrEqual(4.5);
      expect(backgroundColor).toBe(dark.surface);
    },
  );

  test('The leading event has no band at the largest texts', async () => {
    await showEdition({ general: stories(2) });
    for (const scale of [1.786, 3.571]) {
      await setFontScale(scale);

      expect(leadersIn(today())).toEqual({ bands: [], larger: [] });
      for (const title of today().getAllByTestId('edition-story-title')) {
        expect(title.props.numberOfLines).toBeUndefined();
      }
    }
  });

  test('A previous morning is laid out the same', async () => {
    await setFontScale(1);
    await showEdition([
      anEdition(DAY),
      anEdition('2026-12-15', { general: stories(2, 'Hier'), tech: stories(1, 'Outil') }),
    ]);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));

    expect(top().getAllByTestId('edition-story')).toHaveLength(3);
    expect(leadersIn(top())).toEqual({ bands: ['Hier 1'], larger: ['Hier 1'] });
  });
});

describe('A line tells whether its event is read', () => {
  test('A read event keeps its place', async () => {
    await showEdition({ general: stories(3) });

    await chooseInMenu('Actualité 2,', 'Marquer lue');

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
    expect(['Actualité 1', 'Actualité 2', 'Actualité 3'].map(hasDot)).toEqual([true, false, true]);
    expect(titleColour('Actualité 2')).toBe(light.textMuted);
    expect(titleColour('Actualité 1')).toBe(light.text);
    const font = (title: string) =>
      styleOf(within(story(title)).getByTestId('edition-story-title')).fontFamily;
    expect([font('Actualité 1'), font('Actualité 2')]).toEqual(Array(2).fill(tokens.fonts.title));
    const dot = within(story('Actualité 1')).getByTestId('unread-dot');
    expect(styleOf(dot).backgroundColor).toBe(light.signal);
  });

  test('An event read on the other iPhone is read here', async () => {
    const edition = anEdition(DAY, { general: stories(2) });
    const app = await showEdition([edition]);
    expect(hasDot('Actualité 1')).toBe(true);
    scrollCommands();

    app.server.editions.kept = [
      {
        ...edition,
        story_states: [
          { id: 1, read: true, dismissed: false },
          { id: 2, read: false, dismissed: false },
        ],
      },
    ];
    await app.syncs({});

    expect(hasDot('Actualité 1')).toBe(false);
    expect(hasDot('Actualité 2')).toBe(true);
    expect(scrollCommands()).toEqual([]);
  });
});

describe('A dismissed event leaves the list and can be put back', () => {
  const dismissedLine = () => today().getByTestId('dismissed-line');

  test('A dismissed event is counted at the bottom of its section', async () => {
    await showEdition({ general: stories(4) });

    await swipe('Actualité 2', 'left');
    await swipe('Actualité 3', 'left');

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 4']);
    expect(said('2 écartées · Revoir')).toBe(true);
    expect(inOrder('Actualités', 'Actualité 4', '2 écartées · Revoir', 'Ta veille')).toBe(true);
  });

  test('A dismissed event is put back', async () => {
    await showEdition({ general: stories(3) });
    await swipe('Actualité 2', 'left');

    await press(dismissedLine());
    expect(dismissedLine()).toBeExpanded();
    const row = today().getByTestId('dismissed-story');
    expect(within(row).getByText('Actualité 2')).toBeVisible();
    await press(within(row).getByRole('button', { name: 'Remettre, Actualité 2' }));
    await settle();

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
    expect(hasDot('Actualité 2')).toBe(false);
    expect(today().queryByTestId('dismissed-line')).toBeNull();
  });

  // Beside the title, « Remettre » left it so little room that its words were cut in the middle.
  test.each([
    ['the largest standard text size', 1.353, 'row', 1],
    ['the first accessibility one', 1.786, 'column', undefined],
    ['the largest accessibility one', 3.571, 'column', undefined],
  ])('« Remettre » leaves the title its room, at %s', async (_size, scale, direction, flex) => {
    await showEdition({ general: stories(3) });
    await swipe('Actualité 2', 'left');
    await press(dismissedLine());
    await setFontScale(scale);

    const row = today().getByTestId('dismissed-story');
    expect(styleOf(row).flexDirection).toBe(direction);
    // In a column, sharing the room would leave the title without a height.
    expect(styleOf(within(row).getByText('Actualité 2')).flex).toBe(flex);
    expect(within(row).getByRole('button', { name: 'Remettre, Actualité 2' })).toBeVisible();
  });

  test('A dismissal on the other iPhone is shown here', async () => {
    const edition = anEdition(DAY, { general: stories(5) });
    const app = await showEdition([edition]);

    app.server.editions.kept = [
      {
        ...edition,
        story_states: edition.story_states.map((state) =>
          state.id === 1 ? { ...state, read: true, dismissed: true } : state,
        ),
      },
    ];
    await app.syncs({});

    expect(storyTitles()).toHaveLength(4);
    expect(storyTitles()).not.toContain('Actualité 1');
    expect(said('1 écartée · Revoir')).toBe(true);
  });

  test('A section all dismissed keeps its line', async () => {
    await showEdition({ general: stories(1), tech: stories(1, 'Outil') });

    await swipe('Outil 1', 'left');

    expect(inOrder('Ta veille', '1 écartée · Revoir')).toBe(true);
    expect(said("Rien d'utile à tes thèmes.")).toBe(false);
  });
});

describe('The importance is told soberly, the topic always', () => {
  const overlines = () =>
    today()
      .queryAllByTestId('edition-story')
      .map((line) => {
        const overline = within(line).queryByTestId('edition-story-overline');
        return overline === null ? null : plain(textOf(overline));
      });

  test('Only the two highest levels are written', async () => {
    const levels = ['major', 'important', 'notable', 'info', null, 'cosmic'];
    await showEdition({
      general: levels.map((importance, i) =>
        // A level out of the contract, as a newer server may answer.
        aStory(`Actualité ${i + 1}`, { importance: importance as 'major' }),
      ),
    });

    expect(overlines()).toEqual(['Majeur', 'Important', null, null, null, null]);
  });

  test('A tech event shows its topic', async () => {
    await showEdition({
      general: [],
      tech: [
        aStory('Brumal', { topic: 'Java et JVM' }),
        aStory('Silex', { topic: 'Bases de données' }),
      ],
    });

    expect(overlines()).toEqual(['Java et JVM · À la une', 'Bases de données']);
  });

  test('A tech watch without topics has no front page', async () => {
    await showEdition({ tech: [aStory('Brumal', { topic: null, sentences: [] })] });

    expect(today().queryByText(/À la une/)).toBeNull();
  });
});

describe('A surplus is folded, never thrown away', () => {
  test('A busy day folds its surplus', async () => {
    await showEdition({ general: stories(9), tech: stories(8, 'Outil') });
    const shown = (name: string) => storyTitles().filter((title) => title.startsWith(name)).length;

    expect([shown('Actualité'), shown('Outil')]).toEqual([6, 4]);
    expect(today().getByRole('button', { name: 'Voir les 4 autres' })).toBeVisible();
    await press(today().getByRole('button', { name: 'Voir les 3 autres' }));

    expect([shown('Actualité'), shown('Outil')]).toEqual([9, 4]);
    expect(storyTitles().slice(0, 9)).toEqual(stories(9).map(({ title }) => title));
    expect(today().queryByRole('button', { name: 'Voir les 3 autres' })).toBeNull();
    // Its button is gone: VoiceOver goes on from the first event it showed.
    expect(focused()).toEqual(['Actualité 7, Octet, non lue']);
  });

  test('One event more is shown', async () => {
    await showEdition({ general: stories(7) });

    expect(storyTitles()).toHaveLength(7);
    expect(today().queryByText(/^Voir/)).toBeNull();
  });

  test('A dismissed event leaves room', async () => {
    const events = stories(8);
    await showEdition({
      general: events,
      story_states: events.map((_, i) => ({ id: i + 1, read: i < 2, dismissed: i < 2 })),
    });

    expect(storyTitles()).toEqual(events.slice(2).map(({ title }) => title));
    expect(today().queryByText(/^Voir/)).toBeNull();
    expect(inOrder('Actualité 8', '2 écartées · Revoir')).toBe(true);
  });
});

describe('What is missing is said without filling', () => {
  test('A poor day is short and says so', async () => {
    await showEdition({ general: stories(1), tech: [], reading_minutes: 1 });

    expect(said('1 événement · 1 min · 1 non lue')).toBe(true);
    expect(inOrder('Ta veille', "Rien d'utile à tes thèmes.")).toBe(true);
    expect(today().queryByText('Les titres seuls, sans texte rédigé.')).toBeNull();
  });

  test('a day without general news says so', async () => {
    await showEdition({ general: [], tech: stories(1, 'Outil') });

    expect(inOrder('Actualités', 'Rien de marquant.', 'Ta veille', 'Outil 1')).toBe(true);
  });

  test('An edition of titles says so', async () => {
    await showEdition({
      general: stories(2),
      tech: stories(2, 'Outil').map((event) => ({ ...event, sentences: [] })),
    });

    expect(today().getAllByText('Les titres seuls, sans texte rédigé.')).toHaveLength(1);
    expect(inOrder('Ta veille', 'Les titres seuls, sans texte rédigé.', 'Outil 1')).toBe(true);
  });

  test('An empty edition has nothing to finish', async () => {
    const empty = { general: [], tech: [], reading_minutes: null };
    for (const [edition, text] of [
      [empty, 'Un jour calme : rien à raconter.'],
      [{ ...empty, sources_failed: true }, "Les sources n'ont pas pu être lues."],
    ] as const) {
      await showEdition({ ...edition, general: [], tech: [] });

      expect(today().getByText(text)).toBeVisible();
      for (const absent of ["J'ai terminé", 'Actualités', "C'est tout pour ce matin"]) {
        expect(today().queryByText(absent)).toBeNull();
      }
    }
  });
});

describe('The list of the edition is usable with VoiceOver and at any text size', () => {
  const LONG = `${'Arvenel et le marais '.repeat(14)}enfin.`;

  test('A line is one button that tells its state', async () => {
    const media = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'];
    const [alpha] = articlesOf(...media);
    await showEdition(
      { general: [aStory(LONG, { importance: 'important', articles: articlesOf(...media) })] },
      // Kept from the edition: an item of the source `rss`.
      { content: { items: [anItem({ url: alpha!.url, source: 'rss' })] } },
    );

    expect(LONG).toHaveLength(300);
    const line = today().getByRole('button', {
      name: `${LONG}, important, 5${nb}médias, gardée, non lue`,
    });
    expect(line.props.accessibilityHint).toBe("Ouvre l'événement.");
    expect(within(line).queryAllByRole('button')).toEqual([]);
  });

  test('A long title is whole at an accessibility size', async () => {
    await showEdition({ general: [aStory(LONG)] });
    const lines = () => today().getByTestId('edition-story-title').props.numberOfLines;

    expect(lines()).toBe(3);
    await setFontScale(2);
    expect(lines()).toBeUndefined();
  });

  test('Every control of the edition is tall enough', async () => {
    const events = stories(9);
    await showEdition([
      anEdition(DAY, {
        general: events,
        story_states: events.map((_, i) => ({ id: i + 1, read: i === 0, dismissed: i === 0 })),
      }),
      anEdition('2026-12-15'),
    ]);

    const named = [/^Voir les 2 autres/, /Revoir$/, /^J'ai terminé/, /^Matins précédents/];
    const controls = [
      ...storyTitles().map(story),
      ...named.map((name) => today().getByRole('button', { name })),
    ];
    expect(controls).toHaveLength(6 + 4);
    for (const control of controls) {
      expect(Number(styleOf(control).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
  });

  test('the titles of the block and of its sections are headers', async () => {
    await showEdition({ general: stories(1), tech: stories(1, 'Outil') });

    for (const name of ["L'édition du matin", 'Actualités', 'Ta veille']) {
      expect(today().getByRole('header', { name })).toBeVisible();
    }
  });

  test('once an event is dismissed, the focus is on the line that took its place', async () => {
    await showEdition({ general: stories(3) });
    focused();

    await chooseInMenu('Actualité 2,', 'Pas pour moi');
    await settle();
    expect(focused()).toEqual(['Actualité 3, Octet, non lue']);

    await chooseInMenu('Actualité 3,', 'Pas pour moi');
    await settle();
    expect(focused().map(plain)).toEqual(['2 écartées, Revoir']);
  });

  test('in a folded section, the focus goes to the line that took the place of the dismissed one', async () => {
    await showEdition({ general: stories(9) });
    focused();

    await chooseInMenu('Actualité 2,', 'Pas pour moi');
    await settle();

    expect(storyTitles()).toHaveLength(6);
    expect(focused()).toEqual(['Actualité 3, Octet, non lue']);
    // Nothing waits: a later change of the list takes no focus.
    await chooseInMenu('Actualité 1,', 'Marquer lue');
    await settle();
    expect(focused()).toEqual([]);
  });

  test('a dismissal undone before the list changes leaves no focus waiting', async () => {
    await showEdition({ general: stories(3) });
    focused();

    await chooseInMenu('Actualité 2,', 'Pas pour moi');
    await settle();
    await pressUndo();
    await settle();
    expect(focused()).toEqual(['Actualité 3, Octet, non lue']);
    await chooseInMenu('Actualité 1,', 'Marquer lue');
    await settle();

    expect(focused()).toEqual([]);
  });

  test('in « Tu suis », the focus goes to the next step that took the place of the dismissed one', async () => {
    const step = (title: string) =>
      aStory(title, { follow: { id: 'F1', since: '2026-12-14', previous: null } });
    await showEdition({ followed: [step('Lorme'), step('Corval')], general: stories(1) });
    focused();

    await chooseInMenu('Lorme,', 'Pas pour moi');
    await settle();
    expect(focused()).toEqual(['Corval, du nouveau, Octet, non lue']);

    await chooseInMenu('Corval,', 'Pas pour moi');
    await settle();
    expect(focused().map(plain)).toEqual(['2 écartées, Revoir']);
  });
});
