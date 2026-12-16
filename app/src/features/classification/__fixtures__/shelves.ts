// Helpers of the management scenarios: the shelves of the library shown unfolded on a copy, their
// rows, what the server got.
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import type { SeenWrite } from '@/testing/fakeWrites';
import {
  inTab,
  pressTab,
  renderApp,
  unfoldAll,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

export const shelves = () => inTab('library');

/** A category or type row, by its name. */
export const row = (name: string) =>
  shelves().getByRole('button', { name: new RegExp(`^${escape(name)}, `) });

/** A tag, by its name. */
export const tagRow = (name: string) =>
  shelves().getByRole('button', { name: new RegExp(`^${escape(name)}, \\d+ éléments?$`) });

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Starts the app on a copy and shows its shelves, everything unfolded. */
export async function showShelves(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('library');
  await unfoldAll();
  return app;
}

export const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));

/** The method, path and body of each write the server received. */
export function sent(app: App): [string, string, unknown][] {
  return app.writes.requests.map(({ method, path, body }: SeenWrite) => [method, path, body]);
}
