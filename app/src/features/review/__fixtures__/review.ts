// Helpers of the review scenarios: the review screen shown on a copy, its parts, what the server got.
import { screen, within } from 'expo-router/testing-library';

import { anItem, type Item, type PageContent } from '@/features/offline/__fixtures__/builders';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';
import { allTexts, inTab, renderApp, type App, type AppOptions } from '@/testing/renderApp';
import type { Review } from '@/testing/review';

/** Monday 7 December 2026, 09:41, Paris time. */
export const MONDAY = '2026-12-07T09:41:00+01:00';
export const TITLE = 'Revue de la nuit';

export const at = (time: string) => `2026-12-07T${time}:00Z`;

export const today = () => inTab('today');

/** The review's list itself, its header and footer included. */
export const inReview = () => within(screen.getByTestId('review-screen'));

/** « Terminer » of the header; null when it is not offered. */
export const headerDone = () => today().queryByRole('button', { name: 'Terminer' });

/** « Terminer la revue » below the items. */
export const bottomDone = () => inReview().queryByRole('button', { name: 'Terminer la revue' });

/** A proposal's card, by its kind and id or key. */
export const proposal = (kind: 'category' | 'type', id: number | string) =>
  within(inReview().getByTestId(`proposal:${kind}:${id}`));

/** The testIDs of the proposals, in order. */
export const proposalOrder = () =>
  inReview()
    .queryAllByTestId(/^proposal:/)
    .map((node) => String(node.props.testID));

/** An item's row, by its title. */
export const itemRow = (title: string) =>
  inReview().getByRole('button', { name: new RegExp(`^${escape(title)}, `) });

/** The titles of the rows, in order. */
export const rowTitles = () =>
  inReview()
    .queryAllByTestId('review-item')
    .map((node) => String(node.props.accessibilityLabel).split(', ')[0] ?? '');

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whether `first` is drawn before `second`, both drawn. */
export function drawnBefore(first: string, second: string): boolean {
  const texts = allTexts().map((node) => {
    const children = node.props.children as unknown;
    return Array.isArray(children) ? children.join('') : String(children);
  });
  const a = texts.indexOf(first);
  const b = texts.indexOf(second);
  return a !== -1 && b !== -1 && a < b;
}

/** A copy with an item analysed since its review date: the block is shown. */
export function copyWithBlock(content: PageContent = {}): PageContent {
  return {
    lastReviewAt: '2026-12-04T07:12:00Z',
    ...content,
    items: content.items ?? [anItem({ title: 'Analysé', analyzed_at: at('02:00') })],
  };
}

/** The app opened on the review, which the server answers `answer` (a review, or a write answer). */
export async function showReview(
  answer: Review | WriteAnswer,
  options: AppOptions = {},
): Promise<App> {
  return renderApp({
    now: MONDAY,
    content: copyWithBlock(),
    initialUrl: '/review',
    ...options,
    writes: (writes) => {
      writes.answer('kind' in answer ? answer : writeAnswers.ok(answer));
      options.writes?.(writes);
    },
  });
}

/** Items analysed at the given times. */
export const analysed = (...times: string[]): Item[] =>
  times.map((time) => anItem({ analyzed_at: at(time) }));

/** The method and path of each request the server received, the review's reads included. */
export function requested(app: App): [string, string][] {
  return app.writes.requests.map(({ method, path }: SeenWrite) => [method, path]);
}

/** The method, path and body of each write the server received, the review's reads left out. */
export function sentWrites(app: App): [string, string, unknown][] {
  return app.writes.requests
    .filter(({ method }) => method !== 'GET')
    .map(({ method, path, body }) => [method, path, body]);
}
