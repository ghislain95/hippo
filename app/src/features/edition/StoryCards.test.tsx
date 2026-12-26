// The cards of the events of an edition, side by side (story-screen, news-cards design D1 to D5, D14):
// what a swipe brings, what is drawn, what is read, and what VoiceOver reaches. On the app's real
// routes, a real copy and a real queue; every title and medium is fictitious.
import { within } from 'expo-router/testing-library';
import { act } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, ScrollView } from 'react-native';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import {
  cardInFront,
  cardPlaces,
  dragCards,
  letCardsGo,
  stopCards,
  turnTo,
  turnWith,
  wholeCards,
} from '@/testing/cards';
import {
  actionsOf,
  chooseAction,
  endOpening,
  followLink,
  goBack,
  press,
  scrollCommands,
  setHeaderHeight,
  settle,
  styleOf,
  topBar,
  topBarItems,
  topScrollEdge,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  aStory,
  DAY,
  focused,
  setFontScale,
  showEdition,
  stories,
  story,
  swipe,
  top,
} from './__fixtures__/edition';
import { accepts } from './__fixtures__/keep';
import {
  GONE,
  placeShown,
  queued,
  readOf,
  shownTitle,
  silent,
  titleShown,
} from './__fixtures__/story';

const shown = () => [shownTitle(), placeShown()];
const aStep = (title: string) =>
  aStory(title, {
    follow: { id: '01JFOLLOW00000000000000001', since: '2026-12-14', previous: null },
  });
/** The states of the first events of an edition, these ones dismissed. */
const statesWith = (count: number, ...dismissed: number[]) =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    read: dismissed.includes(i + 1),
    dismissed: dismissed.includes(i + 1),
  }));
const setWindow = async (width: number) => {
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, width } }));
};
const { width: usual } = Dimensions.get('window');

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setWindow(usual);
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

describe('The events of an edition are cards side by side', () => {
  test('A swipe brings the next event, then the one before', async () => {
    const app = await showEdition({
      followed: [aStep('Port de Lorme')],
      general: stories(1),
      tech: stories(1, 'Outil'),
    });

    await press(story('Actualité 1'));
    expect(shown()).toEqual(['Actualité 1', '2 sur 3']);
    await turnTo(3);
    expect(shown()).toEqual(['Outil 1', '3 sur 3']);
    expect(app.pathname()).toBe(`/editions/${DAY}/3`);
    await turnTo(2);
    expect(shown()).toEqual(['Actualité 1', '2 sur 3']);
    await turnTo(1);

    expect(shown()).toEqual(['Port de Lorme', '1 sur 3']);
    expect(app.pathname()).toBe(`/editions/${DAY}/1`);
    await goBack();
    expect(app.pathname()).toBe('/');
  });

  test('A swipe files nothing', async () => {
    const app = await showEdition({ general: stories(3) }, { writes: silent });
    await press(story('Actualité 1'));

    await turnTo(3);
    await turnTo(1);
    await settle();

    expect(await queued(app)).toEqual(readOf(1, 2, 3));
    expect([await app.captures.all(), await app.follows.all()]).toEqual([[], []]);
  });

  test('Three cards are drawn whole at most', async () => {
    await showEdition({ general: stories(20) }, { initialUrl: `/editions/${DAY}/10` });
    await settle(1_500);
    const seen = [wholeCards()];
    const look = () => seen.push(wholeCards());

    for (const next of [11, 12, 13]) {
      await dragCards(next - 0.5, next - 1);
      look();
      await letCardsGo(next);
      look();
    }
    await stopCards();
    look();

    expect(seen).toEqual([
      [9, 10, 11],
      // The two on the screen are always among them.
      ...[
        [9, 10, 11],
        [10, 11, 12],
        [10, 11, 12],
        [11, 12, 13],
        [11, 12, 13],
        [12, 13, 14],
      ],
      [12, 13, 14],
    ]);
    const widths = new Set(cardPlaces().map((place) => styleOf(place).width));
    expect([cardPlaces().length, widths.size]).toEqual([20, 1]);
  });

  test('The neighbours wait for the screen to be open', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    await settle();
    expect(wholeCards()).toEqual([2]);
    await endOpening();
    expect(wholeCards()).toEqual([1, 2, 3]);
    await goBack();

    // iOS may tell nothing.
    await press(story('Actualité 2'));
    await settle(1_400);
    expect(wholeCards()).toEqual([2]);
    await settle(100);
    expect(wholeCards()).toEqual([1, 2, 3]);
    await goBack();

    // A finger does not wait.
    await press(story('Actualité 2'));
    await dragCards(2.1);
    expect(wholeCards()).toEqual([1, 2, 3]);
  });

  test('A card left is at its top when it comes back', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 1'));
    const { scrollTo } = (
      ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [object]> } }
    ).prototype;
    /** Each scroll view sent up or down since the last call, and whether its card is in front. */
    const sent = () => {
      const commands = scrollTo.mock.calls.flatMap(([to], index) => {
        const { props } = scrollTo.mock.contexts[index] as { props: Record<string, unknown> };
        return props.testID === 'story-screen' ? [{ ...to, inFront: props.scrollsToTop }] : [];
      });
      scrollCommands();
      return commands;
    };
    sent();

    await dragCards(1.5);
    await letCardsGo(2);
    // Its edge is still on the screen.
    expect(sent()).toEqual([]);
    await stopCards();
    expect(sent()).toEqual([{ y: 0, animated: false, inFront: false }]);

    await turnTo(1);
    expect(shownTitle()).toBe('Actualité 1');
    expect(sent()).toEqual([{ y: 0, animated: false, inFront: false }]);
  });

  test('The cards stay the same while the screen is open', async () => {
    const general = stories(4);
    const app = await showEdition({ general });
    await press(story('Actualité 2'));
    expect(shown()).toEqual(['Actualité 2', '2 sur 4']);

    // Dismissed on the other iPhone.
    app.server.editions.kept = [anEdition(DAY, { general, story_states: statesWith(4, 3) })];
    await app.syncs({});
    expect(shown()).toEqual(['Actualité 2', '2 sur 4']);
    expect(top().queryByText('Écartée')).toBeNull();
    await turnTo(3);
    expect(shown()).toEqual(['Actualité 3', '3 sur 4']);
    expect(top().getByText('Écartée')).toBeVisible();

    await goBack();
    await press(story('Actualité 2'));
    expect(shown()).toEqual(['Actualité 2', '2 sur 3']);
    await turnTo(3);
    expect(shown()).toEqual(['Actualité 4', '3 sur 3']);
  });

  test('an event dismissed from its line has no card when the screen is opened again', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 1'));
    await goBack();
    await swipe('Actualité 2', 'left');

    // What the screen read before is still in memory.
    await press(story('Actualité 1'));

    expect(shown()).toEqual(['Actualité 1', '1 sur 2']);
    await turnTo(2);
    expect(shown()).toEqual(['Actualité 3', '2 sur 2']);
  });

  test('A link to a dismissed event shows its card', async () => {
    const app = await showEdition({ general: stories(3), story_states: statesWith(3, 2) });

    await followLink(`/editions/${DAY}/2`);
    await settle();

    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(shown()).toEqual(['Actualité 2', '2 sur 3']);
    expect(top().getByText('Écartée')).toBeVisible();
    // It is done already.
    expect(top().queryByRole('button', { name: /^Pas pour moi/ })).toBeNull();
    await turnTo(1);
    expect(top().getByRole('button', { name: 'Pas pour moi, Actualité 1' })).toBeVisible();
    expect(shown()).toEqual(['Actualité 1', '1 sur 3']);
    expect(top().queryByText('Écartée')).toBeNull();
    await turnTo(3);
    expect(shown()).toEqual(['Actualité 3', '3 sur 3']);
  });

  test('a dismissed event says so before what its line says above its title', async () => {
    await showEdition(
      {
        general: [aStory('Arvenel', { importance: 'major' })],
        story_states: statesWith(1, 1),
      },
      { initialUrl: `/editions/${DAY}/1` },
    );

    expect(top().getByTestId('story-overline')).toHaveTextContent('Écartée · Majeur');
  });

  test('An edition made again closes the cards', async () => {
    const app = await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));

    const again = anEdition(DAY, { general: stories(1), made_at: `${DAY}T08:00:00Z` });
    app.server.editions.kept = [again];
    await app.syncs({});

    expect(top().getByText(GONE)).toBeVisible();
    expect(top().queryByTestId('story-cards')).toBeNull();
    expect(top().queryByTestId('story-pager', { includeHiddenElements: true })).toBeNull();
    expect(topBarItems('today')).toEqual([]);
  });

  test('a link touched while they are open brings its card alone', async () => {
    const app = await showEdition({ general: stories(5), story_states: statesWith(5, 5) });
    await press(story('Actualité 1'));
    await settle();
    scrollCommands();

    await followLink(`/editions/${DAY}/4`);
    await settle();

    expect(shown()).toEqual(['Actualité 4', '4 sur 4']);
    const { snapToInterval } = top().getByTestId('story-cards').props;
    expect(scrollCommands()).toContainEqual({ x: 3 * snapToInterval, animated: false });
    expect(await queued(app)).toEqual(readOf(1, 4));

    // One they do not hold: they are made again with it, and VoiceOver goes to it as well.
    focused();
    await followLink(`/editions/${DAY}/5`);
    await settle();
    expect(shown()).toEqual(['Actualité 5', '5 sur 5']);
    expect(focused()).toEqual(['Actualité 5']);
    expect(app.pathname()).toBe(`/editions/${DAY}/5`);
  });

  test('cards that stop under another screen write their own route', async () => {
    const app = await showEdition({ followed: [aStep('Port de Lorme')], general: stories(1) });
    await press(story('Actualité 1'));
    await settle();
    await dragCards(1.5);
    await letCardsGo(1);
    await press(top().getByRole('button', { name: /^Voir le fil/ }));
    expect(app.pathname()).toMatch(/^\/follows\//);

    await stopCards();
    await goBack();

    expect(app.pathname()).toBe(`/editions/${DAY}/1`);
    await followLink(`/editions/${DAY}/2`);
    await settle();
    expect(shown()).toEqual(['Actualité 1', '2 sur 2']);
  });
});

describe('The cards leave the edges of the screen to iOS', () => {
  test('a finger brings nothing after the last card', async () => {
    await showEdition({ general: stories(2) });
    await press(story('Actualité 1'));

    await expect(turnTo(3)).rejects.toThrow('The card in front did not change: 2');
    expect(shown()).toEqual(['Actualité 2', '2 sur 2']);
  });

  test('a finger brings one card at most, and iOS stops at each', async () => {
    await setWindow(402);
    await setFontScale(1);
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));

    const cards = top().getByTestId('story-cards');
    expect(cards.props).toMatchObject({
      horizontal: true,
      snapToInterval: 402 - 40,
      disableIntervalMomentum: true,
      decelerationRate: 'fast',
      directionalLockEnabled: true,
      contentInsetAdjustmentBehavior: 'never',
      // At its place from its first drawing.
      contentOffset: { x: 402 - 40, y: 0 },
    });
    // Clear of the gesture that goes back, and the card before still shows its edge.
    expect(styleOf(cards)).toMatchObject({ marginLeft: 20, overflow: 'visible' });
    // As much after the last card, which iOS would otherwise stop short of its place.
    expect(cards.props.contentContainerStyle).toMatchObject({ paddingRight: 20 });
  });

  test('the cards start under the bar, which has no ground', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    await setHeaderHeight(116);

    expect(styleOf(top().getByTestId('story-cards')).marginTop).toBe(116);
    expect(topBar('today').translucent).toBe(true);
    expect(topScrollEdge('today')).toBe('hidden');
  });

  test('a window that changes its width brings the card in front back to its place', async () => {
    await setWindow(402);
    await setFontScale(1);
    await showEdition({ general: stories(3) });
    await press(story('Actualité 1'));
    await turnTo(3);
    scrollCommands();

    await setWindow(700);

    expect(scrollCommands()).toEqual([{ x: 2 * (700 - 40), animated: false }]);
    expect(shown()).toEqual(['Actualité 3', '3 sur 3']);
  });

  test('the neighbours take no touch', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    await endOpening();
    const touches = () =>
      cardPlaces().map(
        (place) =>
          within(place).getByTestId('story-card', { includeHiddenElements: true }).props
            .pointerEvents,
      );

    expect(touches()).toEqual(['none', 'auto', 'none']);
    // The nearest to its place is in front, before iOS tells that it has stopped.
    await dragCards(2.6);
    expect(touches()).toEqual(['none', 'none', 'auto']);
    // What says where one is waits for it.
    expect(placeShown()).toBe('2 sur 3');
    await letCardsGo(3);
    await stopCards();
    expect(placeShown()).toBe('3 sur 3');
  });
});

describe('Opening the screen marks the event read', () => {
  test('A card passed without stopping is read', async () => {
    const app = await showEdition({ general: stories(4) }, { writes: silent });
    await press(story('Actualité 1'));
    await settle();

    await dragCards(1.5);
    await letCardsGo(2);
    // Taken again before it stops: iOS tells nothing.
    await dragCards(2.5);
    await letCardsGo(3);
    expect(await queued(app)).toEqual(readOf(1));
    await stopCards();
    await settle();

    expect(await queued(app)).toEqual(readOf(1, 2, 3));
  });

  test('A card let back stays unread', async () => {
    const app = await showEdition({ general: stories(2) }, { writes: silent });
    await press(story('Actualité 1'));

    await dragCards(1.5);
    await letCardsGo(1);
    await stopCards();
    await goBack();
    await settle();

    expect(await queued(app)).toEqual(readOf(1));
  });

  test('A card reached as the screen closes is read', async () => {
    const app = await showEdition({ general: stories(2) }, { writes: silent });
    await press(story('Actualité 1'));

    await dragCards(1.5);
    await letCardsGo(2);
    await goBack();
    await settle();

    expect(await queued(app)).toEqual(readOf(1, 2));
  });

  test('a card brought to its place by the finger alone has stopped', async () => {
    const app = await showEdition({ general: stories(2) }, { writes: silent });
    await press(story('Actualité 1'));

    await dragCards(2);
    // Let go where it is: iOS has no momentum to tell the end of.
    await letCardsGo(2);
    await settle();

    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(await queued(app)).toEqual(readOf(1, 2));
  });

  test('an event already read is passed without a word', async () => {
    const app = await showEdition(
      {
        general: stories(3),
        story_states: [1, 2, 3].map((id) => ({ id, read: id === 2, dismissed: false })),
      },
      { writes: silent },
    );
    await press(story('Actualité 1'));

    await turnTo(3);
    await settle();

    expect(await queued(app)).toEqual(readOf(1, 3));
  });

  test('what was read of the copy before a mark marks nothing, until it is read again', async () => {
    const copy = heldCopy({ first: true });
    const app = await showEdition(
      {
        general: stories(2),
        story_states: [1, 2].map((id) => ({ id, read: id === 2, dismissed: false })),
      },
      { writes: silent, openDb: copy.openDb },
    );
    await press(story('Actualité 1'));
    await settle();
    await goBack();
    // Unread since the screen read it.
    await swipe('Actualité 2', 'right');
    await settle();

    copy.hold();
    await press(story('Actualité 2'));
    await settle();
    expect(shown()).toEqual(['Actualité 2', '2 sur 2']);
    expect(await queued(app)).toEqual([...readOf(1), { storyId: 2, field: 'read', value: false }]);
    copy.release();
    await settle();

    expect(await queued(app)).toEqual(readOf(1, 2));
  });

  test('a screen left before the copy is read marks nothing', async () => {
    const copy = heldCopy({ first: true });
    const app = await showEdition({ general: stories(3) }, { writes: silent, openDb: copy.openDb });
    await press(story('Actualité 1'));
    await settle();
    await goBack();
    // Read, then unread, since the screen read it.
    await swipe('Actualité 2', 'right');
    await swipe('Actualité 2', 'right');
    await settle();

    copy.hold();
    await press(story('Actualité 2'));
    await dragCards(2.5);
    await letCardsGo(3);
    await goBack();
    copy.release();
    await settle();

    expect(await queued(app)).toEqual([...readOf(1), { storyId: 2, field: 'read', value: false }]);
  });

  test('cards passed before the copy is read are read, even when they are made again', async () => {
    const copy = heldCopy({ first: true });
    const app = await showEdition({ general: stories(5) }, { writes: silent, openDb: copy.openDb });
    await press(story('Actualité 5'));
    await settle();
    await goBack();
    await swipe('Actualité 4', 'left');
    await settle();

    copy.hold();
    await press(story('Actualité 1'));
    expect(shown()).toEqual(['Actualité 1', '1 sur 5']);
    await turnTo(3);
    copy.release();
    await settle();

    expect(shown()).toEqual(['Actualité 3', '3 sur 4']);
    const marked = (await queued(app)).filter(({ field }) => field === 'read');
    expect(marked.map(({ storyId }) => storyId).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  test('cards passed before the copy is read mark nothing of an edition made again', async () => {
    const copy = heldCopy({ first: true });
    const app = await showEdition({ general: stories(3) }, { writes: silent, openDb: copy.openDb });
    await press(story('Actualité 3'));
    await settle();
    await goBack();
    // Unread since the screen read it: the copy is to be read again.
    await swipe('Actualité 3', 'right');
    await settle();

    copy.hold();
    await press(story('Actualité 1'));
    await turnTo(3);
    await turnTo(2);
    // Its events may have the identifiers of the ones before: the server gives them again.
    const again = anEdition(DAY, { general: stories(3, 'Autre'), made_at: `${DAY}T08:00:00Z` });
    await app.db.run('UPDATE editions SET made_at = ?, body = ? WHERE date = ?', [
      again.made_at,
      JSON.stringify(again),
      DAY,
    ]);
    copy.release();
    await settle();

    // Only the one in front, which has just been shown.
    expect(shown()).toEqual(['Autre 2', '2 sur 3']);
    const marks = await app.marks.all();
    expect(
      marks.filter(({ madeAt }) => madeAt === again.made_at).map(({ storyId }) => storyId),
    ).toEqual([2]);
  });
});

describe('The cards are usable with VoiceOver', () => {
  test('The title gives the way to the neighbours', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    await settle(50);
    expect(actionsOf(titleShown())).toEqual(['Suivante', 'Précédente']);
    focused();

    await turnWith(() => chooseAction(titleShown(), 'Suivante'));
    await settle(50);

    expect(focused()).toEqual(['Actualité 3']);
    expect(shown()).toEqual(['Actualité 3', '3 sur 3']);
    expect(actionsOf(titleShown())).toEqual(['Précédente']);
    await turnTo(1);
    await settle(50);
    // A swipe gives the focus too: the card that was read has just been hidden.
    expect(focused().at(-1)).toBe('Actualité 1');
    expect(actionsOf(titleShown())).toEqual(['Suivante']);
  });

  test('VoiceOver reads the card in front alone', async () => {
    await showEdition({
      general: [1, 2, 3].map((i) => aStory(`Actualité ${i}`, { articles: [accepts('Octet')] })),
    });
    await press(story('Actualité 2'));
    await endOpening();
    expect(wholeCards()).toEqual([1, 2, 3]);
    /** The events that what is reached names, and the four actions. */
    const reached = () => {
      const cards = within(top().getByTestId('story-cards'));
      return {
        titles: cards.getAllByText(/^Actualité \d$/).map((node) => node.props.children),
        texts: cards.getAllByText(/^Phrase de/).map((node) => node.props.children),
        actions: [
          ...cards.getAllByRole('button', { name: /^(Garder|Suivre|Pas pour moi), / }),
          ...topBarItems('today'),
        ].map((node) =>
          String('props' in node ? node.props.accessibilityLabel : node.accessibilityLabel),
        ),
      };
    };
    const only = (title: string) => ({
      titles: [title],
      texts: [`Phrase de ${title}.`],
      actions: ['Garder', 'Suivre', 'Pas pour moi', 'Marquer non lue'].map(
        (action) => `${action}, ${title}`,
      ),
    });
    /** Of the two ways to hide a view, the one that iOS knows. */
    const hiddenOnIos = () =>
      cardPlaces().map(
        (place) =>
          within(place).getByTestId('story-card', { includeHiddenElements: true }).props
            .accessibilityElementsHidden,
      );
    await settle();
    expect(reached()).toEqual(only('Actualité 2'));
    expect(hiddenOnIos()).toEqual([true, false, true]);

    await turnTo(3);
    await settle();

    expect(reached()).toEqual(only('Actualité 3'));
    expect(hiddenOnIos()).toEqual([true, true, false]);
  });

  test('with reduced motion a button brings its card at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await showEdition({ general: stories(3) }, { writes: silent });
    await press(story('Actualité 1'));
    await settle();
    scrollCommands();

    await chooseAction(titleShown(), 'Suivante');

    expect(cardInFront()).toBe(2);
    const { snapToInterval } = top().getByTestId('story-cards').props;
    expect(scrollCommands()).toContainEqual({ x: snapToInterval, animated: false });
    await settle();
    expect(await queued(app)).toEqual(readOf(1, 2));
  });

  test('at the accessibility text sizes, no edge of a neighbour shows', async () => {
    await setWindow(402);
    await setFontScale(2);
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));

    const cards = top().getByTestId('story-cards');
    expect(styleOf(cards).marginLeft).toBe(tokens.spacing.sm / 2);
    expect(cards.props.snapToInterval).toBe(402 - tokens.spacing.sm);
  });
});
