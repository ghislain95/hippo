// Draws a card or a row for each item of a real copy, without the screen that lists them: some
// states a card tells are never those of an item of « À lire ». Imported by tests only.
import { renderRouter, screen } from 'expo-router/testing-library';
import { act } from 'react';
import { Dimensions, View } from 'react-native';
import type { ReactNode } from 'react';

import { setUp, syncLast, type Harness } from '@/features/offline/__fixtures__/harness';
import { listItems, type LibraryEntry } from '@/features/offline/queries';
import { SyncContext } from '@/features/offline/useSyncState';

import type { RowGestures } from '../ItemRow';

type Content = Parameters<typeof syncLast>[1];

/** For a row drawn alone, whose menu is not what is tested. */
export const NO_GESTURES: RowGestures = {
  run: async () => undefined,
  remove: async () => undefined,
  seen: () => () => undefined,
};

/** Fills a new copy with `content` and draws each of its items. */
export async function showEntries(
  content: Content,
  draw: (entry: LibraryEntry) => ReactNode,
): Promise<Harness> {
  jest.useRealTimers();
  const h = await setUp();
  await syncLast(h, content, 'T1');
  await drawEntries(h, draw);
  return h;
}

/** Draws the items of a copy as it is now. */
export async function drawEntries(
  h: Harness,
  draw: (entry: LibraryEntry) => ReactNode,
): Promise<void> {
  jest.useRealTimers();
  const entries = await listItems(h.db);
  // The engine of the copy: a card of « À lire » writes through it (`useItemWrites`).
  const Entries = () => (
    <SyncContext.Provider value={h.engine}>
      <View>
        {entries.map((entry) => (
          <View key={entry.summary.id}>{draw(entry)}</View>
        ))}
      </View>
    </SyncContext.Provider>
  );
  await renderRouter({ index: Entries });
}

/** The card or the row of an item, by the start of its title. */
export const entryOf = (title: string) =>
  screen.getByRole('button', { name: new RegExp(`^${title}`) });

const window = Dimensions.get('window');

/** The text size iOS is set to; without it, the one jest starts at (an accessibility size). */
export async function setFontScale(fontScale: number = window.fontScale): Promise<void> {
  await act(async () => Dimensions.set({ window: { ...window, fontScale } }));
}

/** An iPhone of this width, at this text size; `setFontScale` brings back the window of jest. */
export async function setPhone(width: number, fontScale: number = 1): Promise<void> {
  await act(async () => Dimensions.set({ window: { ...window, width, fontScale } }));
}

/**
 * For `describe.each`: the roots are tiles at the standard text sizes, rows at the accessibility ones
 * (library-tiles). The text size of each, for `setPhone(402, scale)`.
 */
export const SHOWN = [
  ['in tiles', 1],
  ['in rows', 2],
] as const;
