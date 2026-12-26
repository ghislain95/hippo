// The cards of the events of an edition (`features/edition/StoryCards`), turned by a finger as iOS tells
// it: jest scrolls nothing. A place is the one that is read, from 1; 1.5 is half way from the first card
// to the second. Imported by tests only.
import { fireEvent, screen, within } from 'expo-router/testing-library';

import { press, scrollCommands, settle } from './renderApp';

const hidden = { includeHiddenElements: true };

// Hidden too: iOS may tell that they stopped once another screen is over them.
const cards = () => screen.getByTestId('story-cards', hidden);
/** Where they were last told to be. */
let at = 1;

type Told = 'touchStart' | 'scrollBeginDrag' | 'scroll' | 'scrollEndDrag' | 'momentumScrollEnd';

async function tell(event: Told, place: number, target = place): Promise<void> {
  const interval = Number(cards().props.snapToInterval);
  const offset = (to: number) => ({ x: (to - 1) * interval, y: 0 });
  at = place;
  await fireEvent(cards(), event, {
    nativeEvent: { contentOffset: offset(place), targetContentOffset: offset(target), touches: [] },
  });
}

/** Every place of the cards, in order, the last card included: those that are not drawn keep theirs. */
export const cardPlaces = () => within(cards()).getAllByTestId('story-place', hidden);

/** Which card is in front, the only one that VoiceOver and a finger reach. */
export function cardInFront(): number {
  const shown = cardPlaces().flatMap((place, index) =>
    within(place).queryByTestId('story-card') === null ? [] : [index + 1],
  );
  if (shown.length !== 1) {
    throw new Error(`One card is in front, not ${shown.length}`);
  }
  return shown[0]!;
}

/** The cards drawn whole: those that hold a text. */
export const wholeCards = (): number[] =>
  cardPlaces().flatMap((place, index) =>
    within(place).queryAllByText(/./, hidden).length === 0 ? [] : [index + 1],
  );

/** A finger takes the cards, wherever they are, and brings them to `place`. */
export async function dragCards(place: number, from = cardInFront()): Promise<void> {
  await tell('touchStart', from);
  await tell('scrollBeginDrag', from);
  await tell('scroll', place);
}

/** The finger lets them go, and iOS brings them to `place`: it has not told that they stopped yet. */
export async function letCardsGo(place: number): Promise<void> {
  await tell('scrollEndDrag', at, place);
  await tell('scroll', place);
}

/** They go to `place` by themselves, as a control sent them: iOS has not told that they stopped yet. */
export const glideCards = (place: number): Promise<void> => tell('scroll', place);

/** iOS tells that they stopped where they are. */
export async function stopCards(): Promise<void> {
  await tell('momentumScrollEnd', at);
  await settle(50);
}

/** Swipes to the card at `place`, one card for each swipe, each stopped in front. */
export async function turnTo(place: number): Promise<void> {
  for (let from = cardInFront(); from !== place; from = cardInFront()) {
    const step = Math.sign(place - from);
    await dragCards(from + step / 2);
    await letCardsGo(from + step);
    await stopCards();
    if (cardInFront() === from) {
      throw new Error(`The card in front did not change: ${from}`);
    }
  }
}

/** Presses what brings another card, and lets the cards stop where it sent them. */
export async function turnBy(control: Parameters<typeof press>[0]): Promise<void> {
  await turnWith(() => press(control));
}

/** The same, for what is not a press: an action of VoiceOver. */
export async function turnWith(act: () => Promise<void>): Promise<void> {
  scrollCommands();
  await act();
  const sent = (scrollCommands() as { x?: number }[]).find(({ x }) => x !== undefined);
  if (sent?.x === undefined) {
    throw new Error('The cards were sent nowhere');
  }
  await tell('scroll', 1 + sent.x / Number(cards().props.snapToInterval));
  await stopCards();
}
