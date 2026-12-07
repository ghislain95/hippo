// The only importer of expo-sqlite/kv-store (settings design D2): one key in its own file, apart
// from the copy, so that erasing or replacing the copy keeps the choice. Async API only: the
// synchronous one blocks the JavaScript thread (conventions-app, « Copie locale »).
import { SQLiteStorage } from 'expo-sqlite/kv-store';

import type { ThemeChoiceStore } from '@/ui/theme/themeChoice';

export type { ThemeChoiceStore };

/** In expo-sqlite's default folder (`Documents/SQLite`): one preference, no item data. */
const FILE = 'hippo-settings.db';
const KEY = 'theme';

/** The store of the running app; the file is opened at its first read. */
export function createThemeChoiceStore(): ThemeChoiceStore {
  const storage = new SQLiteStorage(FILE);
  return {
    read: () => storage.getItem(KEY),
    write: (choice) => storage.setItem(KEY, choice),
  };
}
