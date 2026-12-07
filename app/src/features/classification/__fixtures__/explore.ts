// Helpers of the management scenarios: Explorer shown on a copy, its rows, what the server got.
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import type { SeenWrite } from '@/testing/fakeWrites';
import { inTab, pressTab, renderApp, type App, type AppOptions } from '@/testing/renderApp';

export const explore = () => inTab('explore');

/** A category or type row, by its name. */
export const row = (name: string) =>
  explore().getByRole('button', { name: new RegExp(`^${escape(name)}, `) });

/** A tag of the cloud, by its name. */
export const tagRow = (name: string) =>
  explore().getByRole('button', { name: new RegExp(`^${escape(name)}, \\d+ éléments?$`) });

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Starts the app on a copy and shows Explorer. */
export async function showExplore(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('explore');
  return app;
}

export const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));

/** The method, path and body of each write the server received. */
export function sent(app: App): [string, string, unknown][] {
  return app.writes.requests.map(({ method, path, body }: SeenWrite) => [method, path, body]);
}
