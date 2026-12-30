// Helpers of the scenarios of the page « Ta veille »: the app opened on one of its screens, and
// what VoiceOver finds there.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  AppState,
  Dimensions,
  type AppStateStatus,
  type ViewProps,
} from 'react-native';

import type { FakeNews } from '@/testing/fakeNews';
import {
  inTop,
  press,
  renderApp,
  settle,
  textOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import type { NewsChoices } from '../choices';
import { NOW } from './builders';

type Options = AppOptions & { url?: string; prepare?: (news: FakeNews) => void };

/** The app opened on « Ta veille », or on another of its screens. */
export function openNews(
  choices: NewsChoices,
  { url = '/news', prepare, ...options }: Options = {},
): Promise<App> {
  return renderApp({
    now: NOW,
    content: {},
    initialUrl: url,
    news: (news) => {
      news.choices = choices;
      prepare?.(news);
    },
    ...options,
  });
}

/** The screen on top of Aujourd'hui. */
export const page = () => inTop('today');
/** Every text of that screen, in order, with plain spaces. */
export const pageTexts = () =>
  page()
    .queryAllByText(/./)
    .map((node) => textOf(node).replaceAll(' ', ' '));

/** The texts drawn under a title of the page, down to the next title. */
export function groupUnder(title: string): string[] {
  const titles = page()
    .getAllByRole('header')
    .map((node) => textOf(node));
  const texts = pageTexts();
  const start = texts.indexOf(title);
  if (start < 0) {
    throw new Error(`No group ${title}, only ${titles.join(', ')}`);
  }
  const rest = texts.slice(start + 1);
  const end = rest.findIndex((text) => titles.includes(text));
  return end < 0 ? rest : rest.slice(0, end);
}

export const pressSources = () => press(page().getByRole('tab', { name: 'Sources' }));

/** A row that opens something, by the start of its label. */
export const row = (name: string) =>
  page().getByRole('button', { name: new RegExp(`^${name}(,|$)`) });
export const queryRow = (name: string) =>
  page().queryByRole('button', { name: new RegExp(`^${name}(,|$)`) });

export const switchOf = (name: string) =>
  page().getByRole('switch', { name: new RegExp(`^${name}(,|$)`) });
export const tickOf = (name: string) =>
  screen.getByRole('checkbox', { name: new RegExp(`^${name}(,|$)`) });

type Node = ReturnType<typeof switchOf>;
export const isOn = (node: Node): unknown => node.props.accessibilityState?.checked;

/** A button of the screen or of the sheet above it. */
export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const queryButton = (name: string | RegExp) => screen.queryByRole('button', { name });

export async function typeIn(label: string, text: string): Promise<void> {
  await fireEvent.changeText(screen.getByLabelText(label), text);
  // An error under a field unfolds.
  await settle(0);
}

export async function setFontScale(fontScale: number): Promise<void> {
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, fontScale } }));
}

/** What VoiceOver was sent to since the last call, by its label. */
export function focused(): string[] {
  const { mock } = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const labels = mock.calls
    .filter(([, event]) => event === 'focus')
    // React Native's jest setup draws a view by a component: its instance holds its props.
    .map(([view]) => String((view as unknown as { props: ViewProps }).props.accessibilityLabel));
  mock.calls.length = 0;
  return labels;
}

/** What VoiceOver was told since the last call. */
export function announced(): string[] {
  const { mock } = jest.mocked(AccessibilityInfo.announceForAccessibility);
  const texts = mock.calls.map(([text]) => text);
  mock.calls.length = 0;
  return texts;
}

/** Follows what listens to the state of the app, before it starts: answers how it comes back. */
export function appInBackground(): { comeBackAfter: (ms: number) => Promise<void> } {
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    const told = listener as (state: AppStateStatus) => void;
    if (type === 'change') {
      listeners.add(told);
    }
    return { remove: () => void listeners.delete(told) };
  });
  return {
    comeBackAfter: async (ms) => {
      jest.setSystemTime(Date.now() + ms);
      await act(async () => [...listeners].forEach((listener) => listener('active')));
      await settle();
    },
  };
}
