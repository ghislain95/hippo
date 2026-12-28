// The rows of a list of the library, on the app's real routes: their menu, their actions of VoiceOver
// and what they show. Imported by tests only; every title is fictitious.
import { within } from 'expo-router/testing-library';

import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import {
  chooseAction,
  chooseInMenu,
  inLibraryList,
  menuDisabledLabelled,
  menuTitlesLabelled,
  openList,
  renderApp,
  settle,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import type { ListScope } from '../scope';

export async function showList(options: AppOptions, scope: ListScope = { kind: 'all' }) {
  const app: App = await renderApp(options);
  await openList(scope);
  return app;
}

/** « Élément 1 », the newest, to « Élément n », all captured this week. */
export const ofTheWeek = (count: number, overrides: Partial<Item> = {}): Item[] =>
  Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Élément ${i + 1}`,
      created_at: new Date(Date.parse('2026-12-02T10:00:00Z') - i * 60_000).toISOString(),
      ...overrides,
    }),
  );

export const rowOf = (title: string) =>
  inLibraryList().getByRole('button', { name: new RegExp(`^${title}, `) });

/** Whole: a card of Aujourd'hui under the list starts the same way, without the state of a row. */
export const labelOf = (title: string) => String(rowOf(title).props.accessibilityLabel);

export const menuOf = (title: string) => menuTitlesLabelled(labelOf(title));
export const greyedIn = (title: string) => menuDisabledLabelled(labelOf(title));

/** By the long press. */
export async function choose(title: string, action: string): Promise<void> {
  await chooseInMenu(labelOf(title), action);
  await settle();
}

/** By VoiceOver. */
export async function activate(title: string, action: string): Promise<void> {
  await chooseAction(rowOf(title), action);
  await settle();
}

export const shows = (title: string, mark: 'À lire' | 'Lu' | 'Épinglé') =>
  within(rowOf(title)).queryByLabelText(mark) !== null;
