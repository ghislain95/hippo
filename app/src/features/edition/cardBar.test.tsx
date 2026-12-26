// The bar of the event in front, on its screen (story-screen, news-cards design D4, D7, D12): which event
// its actions act on, what a touch says and does, the next card after « Pas pour moi », and what
// « Annuler » brings back. The bar alone: `ActionBar.test.tsx`. On the app's real routes, a real copy and
// a real queue; every title and medium is fictitious.
import { impactAsync } from 'expo-haptics';
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { FollowServer, showFollowing } from '@/features/follow/__fixtures__/follow';
import { anEdition, anItem, type EditionStory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { dragCards, glideCards, letCardsGo, stopCards, turnTo, turnWith } from '@/testing/cards';
import { writeAnswers } from '@/testing/fakeWrites';
import { goBack, press, scrollCommands, settle, styleOf, type App } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  DAY,
  focused,
  hasDot,
  pressUndo,
  setFontScale,
  showEdition,
  story,
  storyTitles,
  toastText,
  today,
  top,
} from './__fixtures__/edition';
import {
  accepts,
  aKeptItem,
  arvenel,
  captured,
  control,
  controls,
  deletions,
  KEPT,
  NewsServer,
  OCTET,
  refuses,
  says,
  showNews,
} from './__fixtures__/keep';
import {
  barDone,
  barWords,
  madeUnread,
  placeShown,
  queued,
  readOf,
  shownTitle,
  silent,
  way,
} from './__fixtures__/story';

jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof import('expo-haptics')>('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));

const TO_DO = ['Garder', 'Suivre', 'Pas pour moi', 'Non lue'];
const TITLES = ['Arvenel', 'Corval', 'Valbrune'];
/** Three events, each told by a medium of its name that accepts the AI. */
const three = (): EditionStory[] =>
  TITLES.map((title) => ({ ...arvenel([accepts(title)]), title }));
const shown = () => [shownTitle(), placeShown()];
const vibrations = () => jest.mocked(impactAsync).mock.calls.length;
const plain = (text: string | null) => text?.replaceAll('\u00a0', ' ') ?? null;
const overline = () => top().queryByTestId('story-overline');

/** Touches an action of the bar, then lets what it does end, and the bar answer again. */
async function touch(name: string): Promise<void> {
  await press(control(name));
  await settle();
}

/** The gestures of following that wait in the queue. */
const follows = async (app: App) =>
  (await app.follows.all()).map((one) => [
    one.kind,
    one.kind === 'follow' ? one.body.position : null,
  ]);

beforeEach(async () => {
  // That of jest is an accessibility one.
  await setFontScale(1);
  jest.mocked(impactAsync).mockClear();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

describe('The actions of a card are in the bar at the bottom', () => {
  test('The bar acts on the card in front', async () => {
    const item = aKeptItem({ url: accepts('Arvenel').url });
    const app = await showNews(new NewsServer({ items: [item], down: true }), three());
    await press(story('Arvenel'));
    await settle();
    const seen = [barWords()];
    const done = [barDone()];
    const look = () => {
      seen.push(barWords());
      done.push(barDone());
    };

    await dragCards(1.6);
    look();
    await letCardsGo(2);
    look();
    // Nobody has read it yet: « Non lue » does not answer.
    await touch('Non lue');
    await stopCards();
    look();
    await settle();
    look();
    await touch('Suivre');

    const [keep, ...others] = TO_DO;
    expect(seen).toEqual([
      ['Gardée', ...others],
      // Half way, let go, stopped, then read.
      ...[1, 2, 3, 4].map(() => [keep, ...others]),
    ]);
    expect(done.flat().filter((word) => word !== 'Gardée')).toEqual([]);
    expect(barWords()).toEqual(['Garder', 'Suivie', 'Pas pour moi', 'Non lue']);
    expect(await follows(app)).toEqual([['follow', 2]]);
    expect(await queued(app)).toEqual(readOf(1, 2));
  });

  test('Each action shows that it is done, and the same touch undoes it', async () => {
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    expect([barWords(), barDone()]).toEqual([TO_DO, []]);
    /** What the card itself says. */
    const told = () =>
      ['keep-row', 'follow-box'].flatMap((box) =>
        within(top().getByTestId('story-screen'))
          .queryAllByTestId(box)
          .flatMap((row) =>
            within(row)
              .queryAllByText(/^(Gardée|Suivie)$/)
              .map((text) => text.props.children),
          ),
      );
    const messages: (string | null)[] = [];

    for (const name of ['Garder', 'Suivre', 'Non lue']) {
      await touch(name);
      messages.push(plain(toastText()));
    }
    expect(barWords()).toEqual(['Gardée', 'Suivie', 'Pas pour moi', 'Non lue']);
    expect(barDone()).toEqual(['Gardée', 'Suivie', 'Non lue']);
    expect(told()).toEqual(['Gardée', 'Suivie']);

    for (const name of ['Gardée', 'Suivie', 'Non lue']) {
      await touch(name);
      messages.push(plain(toastText()));
    }
    expect([barWords(), barDone(), told()]).toEqual([TO_DO, [], []]);
    expect(messages).toEqual([
      'Gardée : Arvenel, avec sa fiche. Partira au retour du réseau.',
      'Suivie.',
      // The one before, still there: « Non lue » says nothing.
      'Suivie.',
      'Plus gardée.',
      'Plus suivie.',
      'Plus suivie.',
    ]);
  });

  test('An action that cannot be done says why', async () => {
    const item = anItem({ url: `${OCTET}?utm_source=x`, source: 'share' });
    const app = await showNews(new NewsServer({ items: [item], down: true }), [
      arvenel([refuses('Octet')]),
    ]);
    await press(story('Arvenel'));
    await settle();
    const colours = within(top().getByTestId('action-bar'))
      .getAllByText(/./)
      .map((word) => styleOf(word).color);
    const { textMuted, text } = tokens.colors.light;
    expect(colours).toEqual([textMuted, textMuted, text, text]);

    await touch('Garder le lien');
    expect(toastText()).toBe('Déjà dans ta bibliothèque.');
    await touch('Suivre');
    expect(plain(toastText())).toBe("Pas de suivi possible : ses médias refusent l'IA.");

    expect([await app.captures.all(), await app.follows.all()]).toEqual([[], []]);
    expect(vibrations()).toBe(0);
  });

  test.each([
    ['', false],
    [' with reduced motion', true],
  ])('An action done is felt once%s', async (_name, reduced) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();

    await touch('Garder');
    expect(vibrations()).toBe(1);
    // Also when the next card is there before the touch ends.
    await touch('Pas pour moi');
    expect(vibrations()).toBe(2);
  });

  test('The second of a double touch does nothing', async () => {
    const app = await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();

    await press(control('Garder'));
    await press(control('Gardée'));
    await settle(1_000);
    expect(barDone()).toEqual(['Gardée']);

    await press(control('Pas pour moi'));
    await press(control('Écartée'));
    await glideCards(1.6);
    await settle();
    expect(shownTitle()).toBe('Corval');
    await press(control('Pas pour moi'));
    await glideCards(2);
    await stopCards();
    await settle();

    expect(await app.captures.all()).toHaveLength(1);
    const dismissed = (await app.marks.all()).filter(({ field }) => field === 'dismissed');
    expect(dismissed.map(({ storyId, value }) => [storyId, value])).toEqual([[1, true]]);
    // The card is there: the bar answers again.
    await turnWith(() => touch('Pas pour moi'));
    expect(shown()).toEqual(['Valbrune', '3 sur 3']);
  });

  test('nor with reduced motion, where the next card is there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();

    await press(control('Pas pour moi'));
    expect(shown()).toEqual(['Corval', '2 sur 3']);
    await press(control('Pas pour moi'));
    await settle();

    expect(shown()).toEqual(['Corval', '2 sur 3']);
    expect(barDone()).toEqual([]);
  });

  test.each([
    [2, 'Corval'],
    [3, 'Valbrune'],
  ])(
    'a dismissal kept once the finger has turned the cards brings none: card %d',
    async (place, title) => {
      let write: () => void = () => undefined;
      let held = Promise.resolve();
      await showNews(new NewsServer({ down: true }), three(), {
        openQueue: async (inner) => ({
          ...inner,
          write: async (task) => {
            await held;
            return inner.write(task);
          },
        }),
      });
      await press(story('Arvenel'));
      await settle();
      held = new Promise((resolve) => (write = resolve));

      await touch('Pas pour moi');
      await turnTo(place);
      scrollCommands();
      write();
      await settle();

      expect(shown()).toEqual([title, `${place} sur 3`]);
      expect(scrollCommands()).toEqual([]);
      // The one dismissed is another: the bar answers for this one.
      await touch('Garder');
      expect(barWords()).toEqual(['Gardée', 'Suivre', 'Pas pour moi', 'Non lue']);
      await turnTo(1);
      expect(overline()).toHaveTextContent('Écartée');
    },
  );

  test('the bar answers again though iOS never tells that the next card is there', async () => {
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();

    await press(control('Pas pour moi'));
    await glideCards(2);
    await settle();
    await touch('Garder');
    expect(barWords()[0]).toBe('Garder');
    await settle(1_500);

    await touch('Garder');
    expect(barWords()[0]).toBe('Gardée');
  });

  test('a finger that takes the cards meanwhile gives the bar back', async () => {
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();

    await touch('Pas pour moi');
    await dragCards(1.2, 1.2);
    await touch('Garder');

    expect(barDone()).toEqual(['Gardée', 'Écartée']);
  });

  test('An older server gives fewer actions', async () => {
    const edition = anEdition(DAY, { general: three() });
    const app = await showEdition([
      { ...edition, general: edition.general.map(({ id: _, ...rest }) => rest as EditionStory) },
    ]);

    await press(story('Corval'));
    await settle();

    expect(app.pathname()).toBe(`/editions/${DAY}/@1`);
    expect(barWords()).toEqual(['Garder', 'Suivre']);
    expect(placeShown()).toBe('2 sur 3');
    await turnWith(() => press(way('Suivante')!));
    expect(shown()).toEqual(['Valbrune', '3 sur 3']);
    expect(await queued(app)).toEqual([]);
  });
});

describe('At the largest texts the actions end the card', () => {
  /** What ends the card in front: its media, then its actions. */
  const end = () =>
    top()
      .getByTestId('story-screen')
      .queryAll(
        ({ props }) =>
          props.testID === 'media-list' ||
          /^(Gard(er|ée)|Suivre|Pas pour moi|Non lue), Arvenel$/.test(
            String(props.accessibilityLabel),
          ),
      )
      .map(({ props }) => props.testID ?? props.accessibilityLabel);

  test('At the largest texts the actions end the card', async () => {
    await setFontScale(1.786);
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();

    expect(end()).toEqual(['media-list', ...TO_DO.map((word) => `${word}, Arvenel`)]);
    for (const word of TO_DO) {
      expect(Number(styleOf(control(word)).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
    for (const over of ['action-bar', 'page-fade']) {
      expect(top().queryByTestId(over, { includeHiddenElements: true })).toBeNull();
    }

    await touch('Garder');
    expect(end()[1]).toBe('Gardée, Arvenel');
    expect(says(KEPT)).toBe(true);
    expect(vibrations()).toBe(1);
  });

  test('they stay in the card that leaves until another one has stopped', async () => {
    await setFontScale(1.786);
    await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    /** The event that each action drawn names, seen or not. */
    const named = () =>
      top()
        .queryAllByRole('button', { name: /^Garder, /, includeHiddenElements: true })
        .map(({ props }) => props.accessibilityLabel);

    await dragCards(1.7);
    await letCardsGo(2);
    expect(named()).toEqual(['Garder, Arvenel']);
    await stopCards();

    expect(named()).toEqual(['Garder, Corval']);
    await turnWith(() => touch('Pas pour moi'));
    expect(shown()).toEqual(['Valbrune', '3 sur 3']);
  });
});

describe('An event made unread', () => {
  test('An event made unread is read when its card comes back', async () => {
    const app = await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    await touch('Non lue');
    expect(madeUnread()).toBe(true);
    expect(toastText()).toBeNull();

    await turnTo(2);
    await settle();
    const unread = { storyId: 1, field: 'read', value: false };
    expect(await queued(app)).toEqual([unread, ...readOf(2)]);
    await turnTo(1);
    await settle();

    expect(madeUnread()).toBe(false);
    expect((await queued(app)).filter(({ storyId }) => storyId === 1)).toEqual(readOf(1));
  });
});

describe('« Pas pour moi » brings the next card', () => {
  test('A dismissed event gives way to the next', async () => {
    const app = await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    focused();

    await turnWith(() => touch('Pas pour moi'));
    expect(plain(toastText())).toBe('Écartée. Les prochaines éditions en tiendront compte.');
    expect(shown()).toEqual(['Corval', '2 sur 3']);
    expect(focused()).toEqual(['Corval']);
    expect(overline()).toBeNull();

    await turnTo(1);
    expect(overline()).toHaveTextContent('Écartée');
    expect(barWords()[2]).toBe('Écartée');
    await goBack();

    expect(app.pathname()).toBe('/');
    expect(storyTitles()).toEqual(['Corval', 'Valbrune']);
    expect(today().getByRole('button', { name: /^1\s*écartée/ })).toBeVisible();
  });

  test('A dismissal is undone from its card', async () => {
    const app = await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    await turnWith(() => touch('Pas pour moi'));
    await settle(5_000);
    expect(toastText()).toBeNull();
    await turnTo(1);

    await touch('Écartée');

    expect([overline(), barWords(), barDone()]).toEqual([null, TO_DO, []]);
    expect(shown()).toEqual(['Arvenel', '1 sur 3']);
    expect(app.pathname()).toBe(`/editions/${DAY}/1`);
    await goBack();
    expect(storyTitles()).toEqual(TITLES);
    expect(hasDot('Arvenel')).toBe(false);
  });
});

describe('« Annuler » undoes what its message names', () => {
  test.each(['Garder', 'Suivre', 'Pas pour moi'])(
    '« Annuler » undoes the event it names: %s',
    async (name) => {
      const app = await showNews(new NewsServer({ down: true }), three());
      await press(story('Arvenel'));
      await settle();
      if (name === 'Pas pour moi') {
        await turnWith(() => touch(name));
      } else {
        await touch(name);
        await turnTo(2);
      }
      expect([shownTitle(), barWords()]).toEqual(['Corval', TO_DO]);
      focused();

      await pressUndo();
      await settle();

      expect(shown()).toEqual(['Arvenel', '1 sur 3']);
      expect(app.pathname()).toBe(`/editions/${DAY}/1`);
      // What it undid is seen, and read.
      expect(focused()).toEqual(['Arvenel']);
      expect([barWords(), barDone(), overline()]).toEqual([TO_DO, [], null]);
      expect(await app.captures.all()).toEqual([]);
      // A follow and its stop, which the queue sends in order; never one of the second event.
      expect((await follows(app)).filter(([, position]) => position === 2)).toEqual([]);
      await turnTo(2);
      expect([barWords(), barDone()]).toEqual([TO_DO, []]);
      const marks = await queued(app);
      expect(marks.filter(({ storyId }) => storyId === 2)).toEqual(readOf(2));
    },
  );

  test('it brings its card alone: those between are not read again', async () => {
    const app = await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    await touch('Garder');
    await turnTo(2);
    await settle();
    await touch('Non lue');
    // Passed, then made unread again: only a new passage would read it.
    await turnTo(3);

    await pressUndo();
    await settle();

    expect(shownTitle()).toBe('Arvenel');
    expect((await queued(app)).filter(({ storyId }) => storyId === 2)).toEqual([
      { storyId: 2, field: 'read', value: false },
    ]);
  });

  test('it puts an event back read, dismissed before its card had stopped', async () => {
    const app = await showNews(new NewsServer({ down: true }), three());
    await press(story('Arvenel'));
    await settle();
    await dragCards(1.7);
    await letCardsGo(2);
    await touch('Pas pour moi');
    await glideCards(3);
    await stopCards();
    expect(shown()).toEqual(['Valbrune', '3 sur 3']);

    await pressUndo();
    await settle();

    expect(shown()).toEqual(['Corval', '2 sur 3']);
    expect([overline(), madeUnread(), barDone()]).toEqual([null, false, []]);
    const marks = (await queued(app)).filter(({ storyId }) => storyId === 2);
    expect(marks.filter(({ field }) => field === 'read')).toEqual(readOf(2));
  });

  test('« Annuler » works once the cards are closed', async () => {
    const server = new NewsServer();
    const app = await showNews(server, three());
    await press(story('Arvenel'));
    await settle();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await touch('Garder');
    await goBack();
    expect(story('Arvenel').props.accessibilityLabel).toMatch(/, gardée/);

    await pressUndo();
    const item = aKeptItem({ url: accepts('Arvenel').url });
    server.items.push(item);
    held.release(writeAnswers.created(item));
    for (let i = 0; i < 3; i += 1) {
      await settle();
    }

    expect(captured(app)).toHaveLength(1);
    expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
    expect(story('Arvenel').props.accessibilityLabel).not.toMatch(/gardée/);
    expect(app.pathname()).toBe('/');
  });
});

test('VoiceOver keeps its place on the action it touched', async () => {
  await showFollowing(new FollowServer({ down: true }));
  await press(story('Lorme'));
  await settle();
  focused();

  for (const [before, after] of [
    ['Suivre', 'Suivie'],
    ['Suivie', 'Suivre'],
    ['Non lue', 'Non lue'],
  ] as const) {
    const button = control(before);
    await touch(before);
    // The same one, which reads what it has become.
    expect(control(after)).toBe(button);
  }
  expect(focused()).toEqual([]);
  expect(controls('Suivie')).toEqual([]);
});

test('without network nor an answer, an action still says what it did', async () => {
  const app = await showEdition({ general: three() }, { writes: silent });
  await press(story('Corval'));
  await settle();
  await touch('Garder');
  expect([barDone(), vibrations()]).toEqual([['Gardée'], 1]);
  expect(await app.captures.all()).toHaveLength(1);
});
