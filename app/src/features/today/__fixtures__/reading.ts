// « À lire » as the tests of its large card and of its buttons read it. Imported by tests only;
// every title is fictitious.
import { fireEvent, within } from 'expo-router/testing-library';

import { aCover, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { inTab, settle, styleOf, textOf, type App, type AppOptions } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

/** The pictures and the buttons are hidden from VoiceOver, so from the queries too. */
export const hidden = { includeHiddenElements: true };

const today = () => inTab('today');
type Host = ReturnType<ReturnType<typeof today>['getByTestId']>;

/** « Élément 1 », the newest, to « Élément n », each with its fiche and its cover. */
export const items = (count: number, overrides: Partial<Item> = {}): Item[] =>
  Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Élément ${i + 1}`,
      created_at: `2026-11-${String(20 - i).padStart(2, '0')}T09:00:00Z`,
      cover: aCover(`C${i + 1}`),
      ...overrides,
    }),
  );

/** Neither the syncs nor the writes are answered. */
export const unanswered: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

/** The writes of the queue, as they will be sent. */
export const queued = async (app: App) =>
  (await app.queue.pending()).map(({ itemId, kind, body }) => ({ itemId, kind, body }));

/** The cards of « À lire », each with its buttons, in order; under a sheet too. */
const parts = () => today().queryAllByTestId('reading-part', hidden);
const cardIn = (part: Host) => within(part).getByTestId('reading-card', hidden);
const titleOf = (card: Host) => String(card.props.accessibilityLabel).split(', ')[0] ?? '';

export const readingTitles = () => parts().map((part) => titleOf(cardIn(part)));

function partOf(title: string): Host {
  const part = parts().find((one) => titleOf(cardIn(one)) === title);
  if (part === undefined) {
    throw new Error(`${title} is not in « À lire »`);
  }
  return part;
}

export const cardOf = (title: string) => cardIn(partOf(title));

/** The row of buttons under a card; null without any. */
export const buttonsRow = (title: string) =>
  within(partOf(title)).queryByTestId('card-buttons', hidden);

const buttonsUnder = (title: string) => {
  const row = buttonsRow(title);
  return row === null ? [] : within(row).getAllByRole('button', hidden);
};

/** The words of the buttons under a card, the first on the leading side. */
export const wordsUnder = (title: string) => buttonsUnder(title).map(textOf);

export function buttonUnder(title: string, word: string): Host {
  const button = buttonsUnder(title).find((one) => textOf(one) === word);
  if (button === undefined) {
    throw new Error(`No « ${word} » under ${title}, only ${wordsUnder(title).join(', ')}`);
  }
  return button;
}

/** A finger on a button, or on a card: nothing but what the touch itself starts. */
export async function touch(element: Host, thenWait = 50): Promise<void> {
  await fireEvent.press(element);
  await settle(thenWait);
}

/** How each card is drawn, in order: large, its cover beside its title, or without a cover. */
export const shapes = () =>
  parts().map((part) => {
    const card = within(cardIn(part));
    if (card.queryByTestId('cover-card-picture', hidden) !== null) {
      return 'large';
    }
    const cover = card.queryByTestId('cover', hidden);
    return cover === null
      ? 'no picture'
      : styleOf(cover).width === tokens.sizes.row
        ? 'beside'
        : 'another';
  });
