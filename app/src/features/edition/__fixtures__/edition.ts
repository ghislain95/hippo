// Helpers of the edition scenarios: Aujourd'hui shown on the morning of 16 December 2026, and what
// it draws of the edition. Fictitious media and titles only.
import { AccessibilityInfo, Dimensions, StyleSheet, type ViewProps } from 'react-native';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import {
  anEdition,
  anEditionStory,
  type Edition,
  type EditionStory,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  inTab,
  inTop,
  renderApp,
  settle,
  textOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

export const DAY = '2026-12-16';
export const MORNING = '2026-12-16T07:00:00+01:00';

export const today = () => inTab('today');
/** The screen on top of the stack of Aujourd'hui. */
export const top = () => inTop('today');

/**
 * Articles of these media, « Titre 1 » then « Titre 2 »…, each with its own link. They refuse the
 * AI: their links are labelled by their name and title alone.
 */
export const articlesOf = (...media: string[]): EditionStory['articles'] =>
  media.map((name, i) => ({
    media: name,
    title: `Titre ${i + 1}`,
    url: `https://exemple.test/${i + 1}`,
    link_only: true,
  }));

/** An event of this title, its sentence coming from its first article. */
export const aStory = (title: string, overrides: Partial<EditionStory> = {}): EditionStory =>
  anEditionStory({
    title,
    importance: 'info',
    sentences: [{ text: `Phrase de ${title}.`, kind: 'fact', sources: [1] }],
    articles: articlesOf('Octet'),
    ...overrides,
  });

/** « Actualité 1 » to « Actualité n », or another name. */
export const stories = (count: number, name = 'Actualité'): EditionStory[] =>
  Array.from({ length: count }, (_, i) => aStory(`${name} ${i + 1}`));

/** The app on that morning, the edition in its copy, the server of the syncs not answering. */
export function showEdition(
  edition: Partial<Edition> | Edition[],
  options: AppOptions = {},
): Promise<App> {
  focused();
  return renderApp({
    now: MORNING,
    content: {},
    editions: Array.isArray(edition) ? edition : [anEdition(DAY, edition)],
    server: (server) => {
      server.fallback = () => answers.noAnswer();
    },
    ...options,
    writes: (writes) => {
      writes.fallback = () => writeAnswers.ok({});
      options.writes?.(writes);
    },
  });
}

/** The event of this title, as one button. */
export const story = (title: string) =>
  today().getByRole('button', { name: new RegExp(`^${title}(,|$)`) });

/** The titles of the events drawn, in order. */
export const storyTitles = () =>
  today()
    .queryAllByTestId('edition-story-title')
    .map((node) => textOf(node));

/** Every text drawn in Aujourd'hui, in order. */
export const textsShown = () => allTexts(today().getByTestId('today-screen')).map(textOf);

/** Whether these texts are drawn in this order. */
export function inOrder(...texts: string[]): boolean {
  const drawn = textsShown().map((text) => text.replaceAll(' ', ' '));
  const places = texts.map((text) => drawn.indexOf(text));
  return places.every((place, i) => place >= 0 && (i === 0 || place > (places[i - 1] ?? 0)));
}

/** What was sent about the editions. */
export const marksSent = (app: App) =>
  app.writes.requests
    .filter(({ path }) => path.startsWith('/api/editions'))
    .map(({ method, path }) => [method, path]);

/** The names of the links drawn under `root`, in order. */
export const linksIn = (root: ReturnType<typeof within>) =>
  root.queryAllByRole('link').map((node) => String(node.props.accessibilityLabel));

/** The labels of the views given the focus of VoiceOver since the last call. */
export function focused(): string[] {
  const sent = jest
    .mocked(AccessibilityInfo.sendAccessibilityEvent)
    .mock.calls.filter(([, event]) => event === 'focus')
    // React Native's jest setup draws a view by a component: its instance holds its props.
    .map(([view]) => String((view as unknown as { props: ViewProps }).props.accessibilityLabel));
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
  return sent;
}

export async function setFontScale(fontScale: number): Promise<void> {
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, fontScale } }));
}

/** Whether the line of this event has its unread dot. */
export const hasDot = (title: string) =>
  within(story(title)).queryByTestId('unread-dot', { includeHiddenElements: true }) !== null;

/** The colour of the title of this event: grey once it is read. */
export const titleColour = (title: string) =>
  StyleSheet.flatten(within(story(title)).getByTestId('edition-story-title').props.style).color;

/** The message shown after an action, `null` without any. */
export function toastText(): string | null {
  const toast = screen.queryByTestId('toast');
  return toast === null ? null : textOf(within(toast).getAllByText(/.+/)[0]!);
}

/** Presses « Annuler » in the message. */
export async function pressUndo(): Promise<void> {
  const toast = screen.getByTestId('toast');
  await act(async () => fireEvent.press(within(toast).getByRole('button', { name: 'Annuler' })));
  await settle(50);
}

/** The width given to a line: the iPhone 18 Pro's, inset by the cards. */
export const LINE_WIDTH = 360;

type Host = ReturnType<typeof story>;

/** The view around a line that holds its swipe (`SwipeRow`); null on a row that does not swipe. */
export function swipeHostOf(element: Host): Host | null {
  let node: Host | null = element;
  while (node !== null && node.props.onMoveShouldSetResponderCapture === undefined) {
    node = node.parent as Host | null;
  }
  return node;
}

const touchAt = (x: number) => {
  const touch = { pageX: x, pageY: 300, locationX: x, locationY: 30, identifier: 1, timestamp: 0 };
  return { nativeEvent: { ...touch, touches: [touch], changedTouches: [touch] } };
};

let swiped: { host: Host; x: number } | null = null;

/**
 * Puts a finger on the line of this event and moves it sideways by `share` of its width, to the
 * `right` or the `left`, as React Native asks the line: false when the line does not take it.
 */
export async function startSwipe(
  element: Host,
  side: 'right' | 'left',
  share: number,
): Promise<boolean> {
  const host = swipeHostOf(element);
  if (host === null) {
    return false;
  }
  await act(async () =>
    host.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: LINE_WIDTH, height: 80 } } }),
  );
  const from = LINE_WIDTH / 2;
  const x = from + (side === 'right' ? 1 : -1) * share * LINE_WIDTH;
  host.props.onStartShouldSetResponderCapture(touchAt(from));
  if (!host.props.onMoveShouldSetResponderCapture(touchAt(x))) {
    return false;
  }
  await act(async () => {
    host.props.onResponderGrant(touchAt(x));
    host.props.onResponderMove(touchAt(x));
  });
  swiped = { host, x };
  return true;
}

/** Moves the finger of `startSwipe` to `share` of the line's width from where it started. */
export async function moveSwipe(side: 'right' | 'left', share: number): Promise<void> {
  const held = swiped;
  if (held === null) {
    return;
  }
  const x = LINE_WIDTH / 2 + (side === 'right' ? 1 : -1) * share * LINE_WIDTH;
  await act(async () => held.host.props.onResponderMove(touchAt(x)));
  swiped = { host: held.host, x };
}

/** Lifts the finger of `startSwipe`, then lets the action, its message and the copy end. */
export async function releaseSwipe(): Promise<void> {
  const held = swiped;
  swiped = null;
  if (held !== null) {
    await act(async () => held.host.props.onResponderRelease(touchAt(held.x)));
  }
  await settle();
  await settle();
}

/** iOS takes the touch of `startSwipe` away (a call, the Control Centre). */
export async function interruptSwipe(): Promise<void> {
  const held = swiped;
  swiped = null;
  if (held !== null) {
    await act(async () => held.host.props.onResponderTerminate(touchAt(held.x)));
  }
  await settle();
}

/** Swipes the line of this event and lets go; false when the line did not take the touch. */
export async function swipe(title: string, side: 'right' | 'left', share = 0.5): Promise<boolean> {
  const taken = await startSwipe(story(title), side, share);
  await releaseSwipe();
  return taken;
}

/** What shows under the line being swiped: its word and its colour; null when nothing does. */
export function underSwipe(): { word: string; colour: unknown } | null {
  const background = screen.queryByTestId('swipe-background', { includeHiddenElements: true });
  if (background === null) {
    return null;
  }
  return {
    word: textOf(within(background).getAllByText(/.+/, { includeHiddenElements: true })[0]!),
    colour: StyleSheet.flatten(background.props.style).backgroundColor,
  };
}

/** How far the line of this event is moved sideways. */
export function offsetOf(element: Host): number {
  const host = swipeHostOf(element);
  const moving = host?.children.find(
    (child) => typeof child !== 'string' && child.props.testID !== 'swipe-background',
  );
  const transform =
    typeof moving === 'object' ? StyleSheet.flatten(moving?.props.style).transform : undefined;
  const translate = (transform as { translateX?: number }[] | undefined)?.find(
    (part) => part.translateX !== undefined,
  );
  return translate?.translateX ?? 0;
}
