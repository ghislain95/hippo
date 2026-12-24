// Helpers of the review scenarios: the review screen shown on a copy, its parts, what the server got.
import { screen, within } from 'expo-router/testing-library';

import { anItem, type Item, type PageContent } from '@/features/offline/__fixtures__/builders';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';
import {
  allTexts,
  inTab,
  press,
  renderApp,
  settle,
  textOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import type { Review } from '@/testing/review';

/** Monday 7 December 2026, 09:41, Paris time. */
export const MONDAY = '2026-12-07T09:41:00+01:00';
export const TITLE = 'Revue de la nuit';

export const at = (time: string) => `2026-12-07T${time}:00Z`;

export const today = () => inTab('today');

/** What scrolls of the review: its cards or its list, whichever is shown. */
export const inReview = () => within(screen.getByTestId('review-screen'));

/** « Terminer » of the header; null when it is not offered. */
export const headerDone = () => today().queryByRole('button', { name: 'Terminer' });

/** « Terminer la revue », below the items of the list or on the last page of the cards. */
export const bottomDone = () => inReview().queryByRole('button', { name: 'Terminer la revue' });

/** A proposal's card, by its kind and id or key. */
export const proposal = (kind: 'category' | 'type', id: number | string) =>
  within(inReview().getByTestId(`proposal:${kind}:${id}`));

/** The testIDs of the proposals, in order. */
export const proposalOrder = () =>
  inReview()
    .queryAllByTestId(/^proposal:/)
    .map((node) => String(node.props.testID));

/** An item's row, by its title. */
export const itemRow = (title: string) =>
  inReview().getByRole('button', { name: new RegExp(`^${escape(title)}, `) });

/** The titles of the rows, in order. */
export const rowTitles = () =>
  inReview()
    .queryAllByTestId('review-item')
    .map((node) => String(node.props.accessibilityLabel).split(', ')[0] ?? '');

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whether `first` is drawn before `second`, both drawn. */
export function drawnBefore(first: string, second: string): boolean {
  const texts = allTexts().map((node) => {
    const children = node.props.children as unknown;
    return Array.isArray(children) ? children.join('') : String(children);
  });
  const a = texts.indexOf(first);
  const b = texts.indexOf(second);
  return a !== -1 && b !== -1 && a < b;
}

/** A copy with an item analysed since its review date: the scene says the review. */
export function copyWithBlock(content: PageContent = {}): PageContent {
  return {
    lastReviewAt: '2026-12-04T07:12:00Z',
    ...content,
    items: content.items ?? [anItem({ title: 'Analysé', analyzed_at: at('02:00') })],
  };
}

/** The app opened on the review, which the server answers `answer` (a review, or a write answer). */
export async function showReview(
  answer: Review | WriteAnswer,
  options: AppOptions = {},
): Promise<App> {
  return renderApp({
    now: MONDAY,
    content: copyWithBlock(),
    initialUrl: '/review',
    ...options,
    writes: (writes) => {
      writes.answer('kind' in answer ? answer : writeAnswers.ok(answer));
      options.writes?.(writes);
    },
  });
}

/** Shows the list of the review, whose cards are shown. */
export async function showAll(): Promise<void> {
  await press(today().getByRole('button', { name: 'Tout voir' }));
}

/** Comes back from the list to the cards. */
export async function showCards(): Promise<void> {
  await press(today().getByRole('button', { name: 'En cartes' }));
}

/** The app opened on the list of the review, which the server answers `answer`. */
export async function showList(answer: Review, options: AppOptions = {}): Promise<App> {
  const app = await showReview(answer, options);
  await showAll();
  return app;
}

/** The card of an item, the only one shown; null when a proposal or the last page is. */
export const itemCard = () => inReview().queryByTestId('review-card');

/** The title of the item whose card is shown, or the testID of the proposal. */
export function cardShown(): string | null {
  const card = itemCard();
  if (card !== null) {
    return String(card.props.accessibilityLabel).split(', ')[0] ?? '';
  }
  const [first = null, ...others] = proposalOrder();
  if (others.length > 0) {
    throw new Error('More than one card is shown');
  }
  return first;
}

/** « 3 sur 12 »; null on the last page. */
export const place = () => {
  const [text] = allTexts().filter((node) => / sur \d+$/.test(textOf(node)));
  return text === undefined ? null : textOf(text);
};

/** Presses a button under the card: « Bien rangé », « Corriger », « Plus tard », « Suivante ». */
export async function pressCard(label: string): Promise<void> {
  await press(today().getByRole('button', { name: label }));
}

const sheet = () => within(screen.getByTestId('correct-sheet'));

/** A row of the sheet « Corriger », by what it corrects. */
export const sheetRow = (label: string) =>
  sheet().getByRole('button', { name: new RegExp(`^${label}, `) });

/** Presses the boxes of these categories in the sheet « Corriger », then « OK ». */
export async function chooseCategory(...names: string[]): Promise<void> {
  await press(sheetRow('Catégorie'));
  for (const name of names) {
    await press(sheet().getByRole('checkbox', { name: new RegExp(`^${name}(, |$)`) }));
  }
  await press(screen.getByRole('button', { name: 'OK' }));
  await settle();
}

/** Passes every card, whatever it is; gives what each one was, with its place. */
export async function passAll(): Promise<{ cards: string[]; places: (string | null)[] }> {
  const cards: string[] = [];
  const places: (string | null)[] = [];
  for (let shown = cardShown(); shown !== null; shown = cardShown()) {
    cards.push(shown);
    places.push(place());
    await pressCard(shown.startsWith('proposal:') ? 'Plus tard' : 'Bien rangé');
  }
  return { cards, places };
}

/** Items analysed at the given times. */
export const analysed = (...times: string[]): Item[] =>
  times.map((time) => anItem({ analyzed_at: at(time) }));

/** The method and path of each request the server received, the review's reads included. */
export function requested(app: App): [string, string][] {
  return app.writes.requests.map(({ method, path }: SeenWrite) => [method, path]);
}

/** The method, path and body of each write the server received, the review's reads left out. */
export function sentWrites(app: App): [string, string, unknown][] {
  return app.writes.requests
    .filter(({ method }) => method !== 'GET')
    .map(({ method, path, body }) => [method, path, body]);
}
