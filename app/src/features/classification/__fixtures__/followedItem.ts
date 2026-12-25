// A server that applies the writes of one item, as the real one does: each sync brings the item as
// it left it. Imported by tests only.
import { act } from 'expo-router/testing-library';

import { lastPage, type Item, type Tag } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { writeAnswers, type FakeWrites, type SeenWrite } from '@/testing/fakeWrites';
import { settle, type App, type AppOptions } from '@/testing/renderApp';

type Answering = Required<Pick<AppOptions, 'server' | 'writes'>>;

/**
 * The answers of a server that holds `item`, and follows the `PATCH` it receives. `tags` are those it
 * knows: a `PATCH` names them, an item holds their ids.
 */
export function following(item: Item, tags: readonly Tag[] = []): Answering {
  let held = item;
  return {
    server: (server) => {
      server.fallback = () => answers.page(lastPage({ items: [held] }, 'T2'));
    },
    writes: (writes: FakeWrites) => {
      writes.fallback = ({ method, body }: SeenWrite) => {
        if (method !== 'PATCH') {
          return writeAnswers.problem(599);
        }
        const { tags: names, ...given } = body as Partial<Item> & { tags?: string[] };
        const tagged =
          names === undefined
            ? {}
            : { tag_ids: tags.filter(({ name }) => names.includes(name)).map(({ id }) => id) };
        held = { ...held, ...given, ...tagged };
        return writeAnswers.ok(held);
      };
    },
  };
}

/** The bodies of the `PATCH` the server received, in order. */
export const patches = (app: App): unknown[] =>
  app.writes.requests.filter(({ method }) => method === 'PATCH').map(({ body }) => body);

/**
 * Nothing is written in the copy any more, as during the replacement of a full sync, until the
 * function answered is called; the queue still is.
 */
export function busyCopy(app: App): () => Promise<void> {
  let free: () => void = () => undefined;
  void app.db.write(
    () =>
      new Promise<void>((resolve) => {
        free = resolve;
      }),
  );
  return async () => {
    await act(async () => free());
    await settle();
  };
}
