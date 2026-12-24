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
import { releaseSwipe, startSwipe } from '@/testing/swipe';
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
import tokens from '@/ui/theme/tokens.json';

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

/** The titles of the events that lead under `root`: those with a band, those written larger. */
export function leadersIn(root: ReturnType<typeof within>) {
  const lines = root.getAllByTestId('edition-story').map((line) => {
    const title = within(line).getByTestId('edition-story-title');
    return {
      title: textOf(title),
      band: within(line).queryByTestId('lead-band', { includeHiddenElements: true }) !== null,
      larger: StyleSheet.flatten(title.props.style).fontSize === tokens.titleSizes.subheading,
    };
  });
  return {
    bands: lines.filter(({ band }) => band).map(({ title }) => title),
    larger: lines.filter(({ larger }) => larger).map(({ title }) => title),
  };
}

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

/** How far the message stands from the bottom of the screen, as iOS lays it when it has the room. */
export function toastBottom(): number {
  const { bottom } = StyleSheet.flatten(screen.getByTestId('toast').props.style);
  const { height } = StyleSheet.flatten(screen.getByTestId('toast-room').props.style);
  return Number(bottom) + Number(height);
}

/** Presses « Annuler » in the message. */
export async function pressUndo(): Promise<void> {
  const toast = screen.getByTestId('toast');
  await act(async () => fireEvent.press(within(toast).getByRole('button', { name: 'Annuler' })));
  await settle(50);
}

/** Swipes the line of this event and lets go; false when the line did not take the touch. */
export async function swipe(title: string, side: 'right' | 'left', share = 0.5): Promise<boolean> {
  const taken = await startSwipe(story(title), side, share);
  await releaseSwipe();
  return taken;
}
