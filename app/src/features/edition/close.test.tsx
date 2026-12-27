// The events the AI set aside as close to a dismissal (edition-screen, offline-cache, dismiss-learns
// design D8, RG-140): one line at the end of their section, what each resembles, and « Remettre » of
// the dismissed event while its edition is on the iPhone. On the app's real routes, a real copy and
// a real queue; every title and medium is fictitious.
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking } from 'react-native';

import { anEdition, type Edition } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { inTop, press, settle, styleOf, textOf, type App } from '@/testing/renderApp';

import {
  aStory,
  DAY,
  inOrder,
  setFontScale,
  showEdition,
  stories,
  storyTitles,
  textsShown,
  today,
} from './__fixtures__/edition';

type CloseStory = Edition['tech_close'][number];

const nb = '\u00a0';
const plain = (text: string) => text.replaceAll(nb, ' ');
const said = (text: string) => textsShown().map(plain).includes(text);
const openURL = () => jest.mocked(Linking.openURL);

const BEFORE = '2026-12-15';
/** The edition of the day before, whose event 41 « Lorme : la grève continue » is dismissed. */
const dismissedEdition = (dismissed = true): Edition =>
  anEdition(BEFORE, {
    general: [aStory('Lorme : la grève continue', { id: 41 })],
    story_states: [{ id: 41, read: true, dismissed }],
  });

/** A close event of two articles of the morning, resembling the event 41 of the day before. */
const aClose = (title: string, overrides: Partial<CloseStory> = {}): CloseStory => ({
  articles: [
    { media: 'Octet', title: `${title} (Octet)`, url: 'https://octet.example/a', link_only: false },
    {
      media: 'La Dune',
      title: `${title} (La Dune)`,
      url: 'https://ladune.example/b',
      link_only: true,
    },
  ],
  dismissed: {
    date: BEFORE,
    made_at: `${BEFORE}T04:10:00Z`,
    story_id: 41,
    title: 'Lorme : la grève continue',
  },
  ...overrides,
});

const closeLine = () => today().getByTestId('close-line');
const closeStories = () => today().queryAllByTestId('close-story');
const queued = async (app: App) =>
  (await app.marks.all()).map(({ date, storyId, field, value }) => ({
    date,
    storyId,
    field,
    value,
  }));

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  openURL().mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

describe('A section shows what the AI set aside as close to a dismissal', () => {
  test('The close events of a section are behind one line', async () => {
    await showEdition([
      dismissedEdition(),
      anEdition(DAY, {
        general: stories(1),
        tech: stories(3, 'Outil'),
        tech_close: [aClose('Lorme, jour 3'), aClose('Lorme, jour 4')],
      }),
    ]);

    expect(storyTitles()).toEqual(['Actualité 1', 'Outil 1', 'Outil 2', 'Outil 3']);
    expect(said('2 proches de ce que tu as écarté · Voir')).toBe(true);
    expect(inOrder('Ta veille', 'Outil 3', '2 proches de ce que tu as écarté · Voir')).toBe(true);
    expect(closeStories()).toEqual([]);

    await press(closeLine());

    expect(closeLine()).toBeExpanded();
    expect(closeStories()).toHaveLength(2);
    const [first, second] = closeStories();
    expect(within(first!).getByText('Lorme, jour 3 (Octet)')).toBeVisible();
    expect(within(first!).getByText('Lorme, jour 3 (La Dune)')).toBeVisible();
    expect(within(first!).getByText('La Dune')).toBeVisible();
    expect(plain(textOf(within(first!).getByText(/^Ressemble à/)))).toBe(
      'Ressemble à : Lorme : la grève continue',
    );
    expect(within(second!).getByText('Lorme, jour 4 (Octet)')).toBeVisible();
    expect(within(second!).getByText(/^Ressemble à/)).toBeVisible();
  });

  // Beside it, « Remettre » left « Ressemble à » so little room that the word was cut in the middle.
  test.each([
    ['the largest standard text size', 1.353, 'row', 1],
    ['the first accessibility one', 1.786, 'column', undefined],
    ['the largest accessibility one', 3.571, 'column', undefined],
  ])('« Remettre » leaves « Ressemble à » its room, at %s', async (_size, scale, way, flex) => {
    await showEdition([
      dismissedEdition(),
      anEdition(DAY, { general: stories(1), general_close: [aClose('Lorme, jour 3')] }),
    ]);
    await press(closeLine());
    await setFontScale(scale);

    const line = within(closeStories()[0]!).getByTestId('close-resemblance');
    expect(styleOf(line).flexDirection).toBe(way);
    // In a column, sharing the room would leave the text without a height.
    expect(styleOf(within(line).getByText(/^Ressemble à/)).flex).toBe(flex);
    expect(within(line).getByRole('button', { name: /^Remettre/ })).toBeVisible();
  });

  test('A close event has no action but its links', async () => {
    await showEdition([
      dismissedEdition(),
      anEdition(DAY, { general: stories(1), general_close: [aClose('Lorme, jour 3')] }),
    ]);
    await press(closeLine());
    const [close] = closeStories();

    // No line to swipe nor menu: no action of VoiceOver, no long press, no route.
    expect(close!.props.accessibilityActions).toBeUndefined();
    expect(close!.props.onLongPress).toBeUndefined();
    expect(
      within(close!)
        .queryAllByRole('button')
        .map((node) => node.props.accessibilityLabel),
    ).toEqual(['Remettre, Lorme : la grève continue']);
    await press(within(close!).getByRole('link', { name: /^Octet, Lorme, jour 3/ }));

    expect(openURL().mock.calls).toEqual([['https://octet.example/a']]);
    expect(storyTitles()).toEqual(['Actualité 1']);
  });

  test('A section without close events has no such line', async () => {
    await showEdition({ general: stories(2), tech: stories(1, 'Outil') });

    expect(textsShown().some((text) => text.includes('proche de ce que tu as écarté'))).toBe(false);
    expect(textsShown().some((text) => text.includes('proches de ce que tu as écarté'))).toBe(
      false,
    );
    expect(today().queryByTestId('close-line')).toBeNull();
  });

  test('Close events change no count', async () => {
    await showEdition({
      general: stories(3),
      tech: stories(2, 'Outil'),
      general_close: [aClose('Lorme, jour 3')],
      tech_close: [aClose('Lorme, jour 4')],
    });

    expect(textsShown().map(plain)).toContain('5 événements · 1 min · 5 non lues');
  });

  test('An empty section keeps its close line', async () => {
    await showEdition([
      dismissedEdition(),
      anEdition(DAY, { general: stories(1), tech: [], tech_close: [aClose('Lorme, jour 3')] }),
    ]);

    expect(
      inOrder('Ta veille', "Rien d'utile à tes thèmes.", '1 proche de ce que tu as écarté · Voir'),
    ).toBe(true);
  });
});

describe('An edition without events still shows its close events', () => {
  test('An edition without events still shows its close events', async () => {
    await showEdition([
      dismissedEdition(),
      anEdition(DAY, { general: [], tech: [], general_close: [aClose('Lorme, jour 3')] }),
    ]);

    expect(
      inOrder(
        'Un jour calme : rien à raconter.',
        'Actualités',
        'Rien de marquant.',
        '1 proche de ce que tu as écarté · Voir',
        'Ta veille',
        "Rien d'utile à tes thèmes.",
      ),
    ).toBe(true);
    expect(today().queryByRole('button', { name: "J'ai terminé" })).toBeNull();
    await press(closeLine());
    expect(within(closeStories()[0]!).getByRole('button', { name: /^Remettre/ })).toBeVisible();
  });

  test('a previous morning without events shows its close events too', async () => {
    await showEdition(
      [
        dismissedEdition(),
        anEdition('2026-12-14', { general: [], tech: [], tech_close: [aClose('Lorme, jour 1')] }),
        anEdition(DAY, { general: stories(1) }),
      ],
      { initialUrl: '/editions/2026-12-14' },
    );

    expect(inTop('today').getByTestId('close-line')).toBeVisible();
  });

  test('an edition without events nor close events shows its notice alone', async () => {
    await showEdition({ general: [], tech: [] });

    expect(said('Un jour calme : rien à raconter.')).toBe(true);
    expect(said('Actualités')).toBe(false);
  });
});

describe('A dismissal is put back from its close event while its edition is on the iPhone', () => {
  test('A dismissal is put back from a close event', async () => {
    const app = await showEdition([
      dismissedEdition(),
      anEdition(DAY, { general: stories(1), tech_close: [aClose('Lorme, jour 3')] }),
    ]);
    await press(closeLine());

    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await press(today().getByRole('button', { name: 'Remettre, Lorme : la grève continue' }));
    await settle();

    expect(await queued(app)).toEqual([
      { date: BEFORE, storyId: 41, field: 'dismissed', value: false },
    ]);
    expect(announced.mock.calls.map(([text]) => plain(text))).toContain(
      'Remis : Lorme : la grève continue.',
    );
    const [close] = closeStories();
    expect(within(close!).getByText('Remis')).toBeVisible();
    expect(within(close!).queryByRole('button', { name: /^Remettre/ })).toBeNull();
    expect(within(close!).getByText('Lorme, jour 3 (Octet)')).toBeVisible();
    expect(said('1 proche de ce que tu as écarté · Voir')).toBe(true);
  });

  test('A dismissal whose edition is gone is not offered', async () => {
    await showEdition({ general: stories(1), tech_close: [aClose('Lorme, jour 3')] });
    await press(closeLine());

    const [close] = closeStories();
    expect(within(close!).getByText(/^Ressemble à/)).toBeVisible();
    expect(within(close!).queryByRole('button')).toBeNull();
    expect(within(close!).queryByText('Remis')).toBeNull();
  });

  test('A close event without its dismissed event shows no resemblance', async () => {
    await showEdition([
      dismissedEdition(),
      anEdition(DAY, {
        general: stories(1),
        tech_close: [aClose('Lorme, jour 3', { dismissed: null })],
      }),
    ]);
    await press(closeLine());

    const [close] = closeStories();
    expect(within(close!).getByText('Lorme, jour 3 (Octet)')).toBeVisible();
    expect(within(close!).queryByText(/^Ressemble à/)).toBeNull();
    expect(within(close!).queryByRole('button')).toBeNull();
  });

  test('a dismissed event whose state is not known yet offers neither « Remettre » nor « Remis »', async () => {
    // A server older than the states answers none: the copy does not know whether it is dismissed.
    const { story_states: _states, ...unknown } = dismissedEdition();
    await showEdition([
      unknown as Edition,
      anEdition(DAY, { general: stories(1), tech_close: [aClose('Lorme, jour 3')] }),
    ]);
    await press(closeLine());

    const [close] = closeStories();
    expect(within(close!).getByText(/^Ressemble à/)).toBeVisible();
    expect(within(close!).queryByRole('button')).toBeNull();
    expect(within(close!).queryByText('Remis')).toBeNull();
  });

  test('an edition made again since names another event: « Remettre » is not offered', async () => {
    await showEdition([
      { ...dismissedEdition(), made_at: `${BEFORE}T05:30:00Z` },
      anEdition(DAY, { general: stories(1), tech_close: [aClose('Lorme, jour 3')] }),
    ]);
    await press(closeLine());

    expect(within(closeStories()[0]!).queryByRole('button')).toBeNull();
  });
});

describe('The copy holds the close events with their edition', () => {
  test('Close events are read offline', async () => {
    // The copy filled before the app starts; then the server answers nothing.
    await showEdition(
      [
        dismissedEdition(),
        anEdition(DAY, { general: stories(1), tech_close: [aClose('Lorme, jour 3')] }),
      ],
      {
        server: (server) => {
          server.fallback = () => answers.noAnswer();
          server.editions.answer('list', answers.noAnswer());
        },
      },
    );

    await press(closeLine());

    expect(within(closeStories()[0]!).getByText('Lorme, jour 3 (Octet)')).toBeVisible();
    expect(within(closeStories()[0]!).getByRole('button', { name: /^Remettre/ })).toBeVisible();
  });

  test('An edition of a former server has no close event', async () => {
    const {
      general_close: _general,
      tech_close: _tech,
      ...former
    } = anEdition(DAY, {
      general: stories(2),
    });

    await showEdition([former as Edition]);

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2']);
    expect(today().queryByTestId('close-line')).toBeNull();
  });
});
