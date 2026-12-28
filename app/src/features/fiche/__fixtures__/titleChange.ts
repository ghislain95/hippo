// The title of a fiche touched, written and kept as a user does (item-title), on the app's real routes.
// Imported by tests only.
import { fireEvent, screen, within } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { press, settle, type App, type AppOptions } from '@/testing/renderApp';

export const HIPPO = 'Pain sans pétrissage';
export const MINE = 'Le pain du dimanche';
/** An item whose user changed the title. */
export const mine: Partial<Item> = { title: MINE, given_title: HIPPO, user_edited: ['title'] };

const hidden = { includeHiddenElements: true };

export const aTitled = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: HIPPO,
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

/** What is written waits in the queue: the server of the tests does not hold it. */
export const offline: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.networkOff = true;
  },
};

/** The fiche open, and what makes the writes of the iPhone, or the reads of its copy, fail from now on. */
export async function openTitled(
  overrides: Partial<Item> = {},
): Promise<
  App & { breakQueue: (broken: boolean) => void; breakCopy: (broken: boolean) => void; item: Item }
> {
  const item = aTitled(overrides);
  const queue = { broken: false };
  const copy = { broken: false };
  const read = <T>(answer: () => Promise<T>) =>
    copy.broken ? Promise.reject(new Error('Injected failure')) : answer();
  const app = await openFiche([item], {
    ...offline,
    openDb: (db) =>
      Promise.resolve({
        ...db,
        all: (sql, params) => read(() => db.all(sql, params)),
        first: (sql, params) => read(() => db.first(sql, params)),
        write: (task) => db.write(task),
        close: () => db.close(),
      } as typeof db),
    openQueue: async (db) => {
      const { db: faulty, faults } = faultyDb(db);
      faults.beforeWrite = () => {
        if (queue.broken) {
          throw new Error('Injected failure');
        }
      };
      return faulty;
    },
  });
  return {
    ...app,
    item,
    breakQueue: (broken) => (queue.broken = broken),
    breakCopy: (broken) => (copy.broken = broken),
  };
}

const header = () => within(screen.getByTestId('fiche-header', hidden));
/** The title in the fiche, under the layer or not. */
export const titleHeading = () => header().getByRole('header', hidden);
export const titleShown = () => String(titleHeading().props.accessibilityLabel);
export const layer = () => screen.queryByTestId('passage-layer', hidden);
export const field = () => screen.queryByLabelText('Titre');
export const button = (name: string) => screen.getByRole('button', { name });
export const mark = () => header().queryByRole('button', { name: 'Modifié par toi', ...hidden });
export const stroke = () => header().queryByTestId('margin-stroke', hidden);

/** Touches the title of the fiche, as a finger does: on its text. */
export const touchTitle = () => press(within(titleHeading()).getByText(titleShown()));

/** Touches it, then « Modifier ». */
export async function startWriting(): Promise<void> {
  await touchTitle();
  await press(button('Modifier'));
}

export const type = (text: string) => fireEvent.changeText(field()!, text);

/** Until the layer has left, the mascot with it. */
export async function settleLayer(): Promise<void> {
  // Each of its phases starts the next one once it is drawn.
  for (let phase = 0; phase < 5; phase += 1) {
    await settle(400);
  }
}

/** The writes of the title that wait, in order. */
export const titlesWritten = async (app: App) =>
  (await app.queue.pending())
    .filter(({ kind }) => kind === 'title')
    .map(({ body }) => (body as { title?: string | null }).title);
