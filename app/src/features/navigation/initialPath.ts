/**
 * The path a link opens on a cold start. An item is in both tabs, and the router would take the
 * first in alphabetical order: it opens in Aujourd'hui, the tab the app opens on, where going back
 * shows it.
 */
export function initialPath(path: string): string {
  const item = /^(?:[a-z][a-z0-9+.-]*:\/\/\/?|\/)(item\/.+)$/i.exec(path)?.[1];
  return item === undefined ? path : `/(tabs)/(today)/${item}`;
}
