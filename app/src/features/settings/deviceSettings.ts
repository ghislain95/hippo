// The only importer of expo-sqlite/kv-store (settings design D2, morning-notification design D8):
// the choices of this iPhone, one key each, in a file of their own, apart from the copy, so that
// erasing or replacing the copy keeps them. Async API only: the synchronous one blocks the
// JavaScript thread (conventions-app, « Copie locale »).
import { SQLiteStorage } from 'expo-sqlite/kv-store';

import type { MorningChoiceStore } from '@/features/notification/choice';
import type { ThemeChoiceStore } from '@/ui/theme/themeChoice';

export type { MorningChoiceStore, ThemeChoiceStore };

/** In expo-sqlite's default folder (`Documents/SQLite`): preferences, no item data. */
const FILE = 'hippo-settings.db';
const THEME_KEY = 'theme';
const MORNING_KEY = 'morningNotification';

let storage: SQLiteStorage | null = null;

/** One connection to the file for the whole app, opened at its first read. */
function settingsFile(): SQLiteStorage {
  storage ??= new SQLiteStorage(FILE);
  return storage;
}

/** The theme's store of the running app. */
export function createThemeChoiceStore(): ThemeChoiceStore {
  const file = settingsFile();
  return {
    read: () => file.getItem(THEME_KEY),
    write: (choice) => file.setItem(THEME_KEY, choice),
  };
}

/** The morning notification's store of the running app, the raw value as `choice` writes it. */
export function createMorningChoiceStore(): MorningChoiceStore {
  const file = settingsFile();
  return {
    read: () => file.getItem(MORNING_KEY),
    write: (raw) => file.setItem(MORNING_KEY, raw),
  };
}
