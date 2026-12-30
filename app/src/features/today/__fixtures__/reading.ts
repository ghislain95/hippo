// « À lire » as the tests of its pile and of its buttons read it. Imported by tests only;
// every title is fictitious.
import { fireEvent, within } from 'expo-router/testing-library';

import { aCover, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { letGo, takeCard } from '@/testing/pan';
import {
  allTexts,
  inTab,
  settle,
  styleOf,
  textOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

/** The pictures and the buttons are hidden from VoiceOver, so from the queries too. */
export const hidden = { includeHiddenElements: true };

const today = () => inTab('today');
type Host = ReturnType<ReturnType<typeof today>['getByTestId']>;

/** « Élément 1 », the newest, to « Élément n », each with its fiche and its cover. */
export const items = (count: number, overrides: Partial<Item> = {}): Item[] =>
  Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Élément ${i + 1}`,
      created_at: `2026-11-${String(20 - i).padStart(2, '0')}T09:00:00Z`,
      cover: aCover(`C${i + 1}`),
      ...overrides,
    }),
  );

/** Neither the syncs nor the writes are answered. */
export const unanswered: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

/** The writes of the queue, as they will be sent. */
export const queued = async (app: App) =>
  (await app.queue.pending()).map(({ itemId, kind, body }) => ({ itemId, kind, body }));

/** The titles of the cards drawn, and which is in front; under a sheet too. */
const slots = () => {
  const deck = today().queryByTestId('reading-deck', hidden);
  return deck === null ? [] : within(deck).queryAllByTestId(/^card:/, hidden);
};
const frontAt = () => slots().findIndex((slot) => slot.props.pointerEvents === 'auto');
const cardAt = (at: number): Host | null => {
  const slot = slots()[at];
  return slot === undefined ? null : within(slot).getByTestId('reading-card', hidden);
};
const titleOf = (card: Host | null) =>
  card === null ? null : (String(card.props.accessibilityLabel).split(', ')[0] ?? '');

/** The title of the card in front; null without any. */
export const frontTitle = () => titleOf(cardAt(frontAt()));

/** The title of the card right behind it, the first drawn; null without any. */
export const nextTitle = () => (frontAt() < 1 ? null : titleOf(cardAt(0)));

/** The titles of the cards drawn: the one in front, then the next. */
export const readingTitles = () =>
  [frontTitle(), nextTitle()].filter((title): title is string => title !== null);

/** « 1 sur 5 », under the pile; null when the card is alone. */
export const placeShown = () => {
  const place = today().queryByTestId('reading-place', hidden);
  // The first text is whole from the change on; the others are its digits that roll.
  return place === null ? null : textOf(allTexts(place)[0]!);
};

/** The card of this title, which has to be in front, or right behind. */
export function cardOf(title: string): Host {
  const card = [cardAt(frontAt()), cardAt(0)].find((one) => titleOf(one) === title);
  if (!card) {
    throw new Error(`${title} is neither in front (${frontTitle()}) nor behind (${nextTitle()})`);
  }
  return card;
}

/** Presses « Suivante », and lets the card go. */
export async function pressNext(): Promise<void> {
  await fireEvent.press(today().getByTestId('reading-next', hidden));
  await settle();
}

/** Goes through the pile until its first card is back: each title, with its place. */
export async function goThrough(): Promise<[string | null, string | null][]> {
  const seen: [string | null, string | null][] = [];
  const first = frontTitle();
  do {
    seen.push([frontTitle(), placeShown()]);
    if (placeShown() === null) {
      break;
    }
    await pressNext();
  } while (frontTitle() !== first && seen.length < 20);
  return seen;
}

/** The titles of the whole pile, from the card in front on, which is in front again. */
export const pileTitles = async () => (await goThrough()).map(([title]) => title);

/** The row of buttons under the card of this title, which has to be in front; null without any. */
export function buttonsRow(title: string): Host | null {
  if (frontTitle() !== title) {
    throw new Error(`${title} is not in front: ${frontTitle()} is`);
  }
  return today().queryByTestId('card-buttons', hidden);
}

const buttonsUnder = (title: string) => {
  const row = buttonsRow(title);
  return row === null
    ? []
    : within(row)
        .getAllByRole('button', hidden)
        .filter(({ props }) => props.testID !== 'reading-next');
};

/** What a button says, without the word it had, which fades (`Turned`). */
const wordOf = (one: Host) =>
  textOf(one.queryAll(({ props }) => props.testID === 'turned')[0] ?? one);

/** The words of the actions under the card in front, the first on the leading side. */
export const wordsUnder = (title: string) => buttonsUnder(title).map(wordOf);

export function buttonUnder(title: string, word: string): Host {
  const button = buttonsUnder(title).find((one) => wordOf(one) === word);
  if (button === undefined) {
    throw new Error(`No « ${word} » under ${title}, only ${wordsUnder(title).join(', ')}`);
  }
  return button;
}

/** What the card in front says of a side as it goes there: its word and its colour. */
export function sideWord(side: 'right' | 'left'): { word: string; colour: unknown } | null {
  const slot = slots()[frontAt()];
  const word = slot && within(slot).queryByTestId(`card-word:${side}`, hidden);
  return word ? { word: textOf(word), colour: styleOf(allTexts(word)[0]!).color } : null;
}

/** Takes the card in front to a side by this share of the screen and lets it go, until all is done. */
export async function swipeCard(side: 'right' | 'left', share = 0.5): Promise<void> {
  await takeCard(side === 'right' ? share : -share);
  await letGo();
  await settle();
  await settle();
}

/** A finger on a button, or on a card: nothing but what the touch itself starts. */
export async function touch(element: Host, thenWait = 50): Promise<void> {
  await fireEvent.press(element);
  await settle(thenWait);
}
