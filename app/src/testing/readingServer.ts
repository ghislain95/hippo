// A server that holds items and applies to them the reading writes it receives, as the contract says
// (`editing.NextReading`): each sync answers them as they then are. Its rules are written here, never
// taken from the app's own (`features/offline/reading.ts`), whose mistake it would share. Imported by
// tests only.
import { lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers, type FakeSyncServer } from '@/features/offline/__fixtures__/fakeServer';
import { writeAnswers, type FakeWrites, type SeenWrite } from '@/testing/fakeWrites';

type ReadingBody = { read_status?: 'read' | 'to_read'; read_progress?: number };

const PROGRESS = /^\/api\/items\/([^/]+)\/progress$/;

function readAs(item: Item, { read_status: forced, read_progress: position }: ReadingBody): Item {
  if (forced === 'to_read') {
    return {
      ...item,
      read_status: 'to_read',
      read_progress: 0,
      read_at: null,
      read_progress_at: null,
    };
  }
  const now = new Date().toISOString();
  const progress = position ?? item.read_progress;
  const read = item.read_status === 'read' || forced === 'read' || progress >= 0.95;
  const status = read ? 'read' : 'in_progress';
  const changes = status !== item.read_status || progress !== item.read_progress;
  return {
    ...item,
    read_status: status,
    read_progress: progress,
    read_at: read ? (item.read_at ?? now) : null,
    read_progress_at: changes ? now : item.read_progress_at,
  };
}

/** For `renderApp`, its `options`; for the harness of the copy, each called with its server. */
export function readingServer(...held: Item[]) {
  const items = new Map(held.map((item) => [item.id, item]));
  const answer = ({ method, path, body }: SeenWrite) => {
    const item = items.get(PROGRESS.exec(path)?.[1] ?? '');
    if (method !== 'PUT' || item === undefined) {
      return writeAnswers.problem(599);
    }
    const next = readAs(item, body as ReadingBody);
    items.set(item.id, next);
    return writeAnswers.ok(next);
  };
  return {
    options: {
      server: (server: FakeSyncServer) => {
        server.fallback = () => answers.page(lastPage({ items: [...items.values()] }, 'T3'));
      },
      writes: (writes: FakeWrites) => {
        writes.fallback = answer;
      },
    },
    /** What it answers a write, for a test that cuts the network between two. */
    answer,
    /** The first item as it is now. */
    item: (): Item => items.get(held[0]!.id)!,
    /** What it holds changes otherwise: another analysis, a write of the other iPhone. */
    holds: (item: Item): void => {
      items.set(item.id, item);
    },
  };
}
