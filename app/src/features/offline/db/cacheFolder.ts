const DEFAULT_TAIL = /\/Documents\/SQLite\/?$/;

/**
 * The folder of the offline copy, derived from expo-sqlite's default database folder
 * (`<app>/Documents/SQLite`, which iOS backs up): `<app>/Library/Caches/SQLite`, never backed
 * up (RG-92, design D2). Any other shape gives null: the copy is then not opened rather than
 * put in a guessed folder.
 */
export function cacheFolderFrom(defaultFolder: string | null | undefined): string | null {
  if (!defaultFolder || !defaultFolder.startsWith('/') || !DEFAULT_TAIL.test(defaultFolder)) {
    return null;
  }
  return defaultFolder.replace(DEFAULT_TAIL, '/Library/Caches/SQLite');
}
