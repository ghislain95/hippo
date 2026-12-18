// An edition on screen (edition-screen, edition-redesign design D12): its lines, read or not, its
// dismissed events, its surplus, its end, and how VoiceOver and the text sizes read it. On the app's
// real routes and a real copy; every title is fictitious.
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  chooseInMenu,
  goBack,
  press,
  scrollCommands,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  articlesOf,
  aStory,
  DAY,
  focused,
  hasDot,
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
const { light } = tokens.colors;
/** Every text drawn in Aujourd'hui, its no-break spaces plain. */
const plain = (text: string) => text.replaceAll(nb, ' ');
const said = (text: string) => textsShown().map(plain).includes(text);

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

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
});

describe('Touching a line opens the screen of its event', () => {
  test('An event opens on its own screen', async () => {
    const app = await showEdition({ general: stories(3) });

    await press(story('Actualité 2'));
    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(top().getByRole('header', { name: 'Actualité 2' })).toBeVisible();
    await goBack();

    expect(app.pathname()).toBe('/');
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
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
    const weight = (title: string) =>
      styleOf(within(story(title)).getByTestId('edition-story-title')).fontWeight;
    expect([weight('Actualité 1'), weight('Actualité 2')]).toEqual(['600', '400']);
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
