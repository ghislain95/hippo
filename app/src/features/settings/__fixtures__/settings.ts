// What Réglages draws, for its tests. Imported by tests only.
import type { within } from '@/testing/renderApp';

export { symbolsOf } from '@/ui/__fixtures__/state';

/** The sign of a wait drawn there, silent beside words that say it; null without any. */
export const waitIn = (queries: ReturnType<typeof within>) =>
  queries.queryByTestId('wait-wave', { includeHiddenElements: true });
