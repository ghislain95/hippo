// The swipe setting of the editions in the copy (edition-redesign design D13, RG-134): the one row
// of `gesture_setting`, the setting as the server answered it, asked after each sync the server
// answered. No log in this module.
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { boundedRequest } from '@/features/offline/boundedRequest';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { isRecord } from '@/features/offline/editions';

export type EditionGestures = components['schemas']['EditionGestures'];
export type EditionGestureAction = components['schemas']['EditionGestureAction'];

/** What a user who never changed the setting has (RG-134): read on the right, dismiss on the left. */
export const DEFAULT_GESTURES: EditionGestures = { right: 'read', left: 'dismiss' };

const ACTIONS: readonly unknown[] = [
  'read',
  'keep',
  'follow',
  'dismiss',
  'none',
] satisfies EditionGestureAction[];

/** The setting the copy holds; the defaults without any. */
export async function heldGestures(db: CacheExecutor): Promise<EditionGestures> {
  const row = await db.first<{ body: string }>('SELECT body FROM gesture_setting WHERE id = 1');
  const body: unknown = row === null ? null : JSON.parse(row.body);
  return isGestures(body) ? { right: body.right, left: body.left } : DEFAULT_GESTURES;
}

/**
 * Stores the setting as the server answered it; true when it changed what the copy held. `stale`,
 * asked inside the write, keeps the copy as it is when it answers true.
 */
export async function storeGestures(
  db: CacheDb,
  gestures: EditionGestures,
  stale: () => boolean = () => false,
): Promise<boolean> {
  const text = JSON.stringify({ right: gestures.right, left: gestures.left });
  return db.write(async (tx) => {
    if (stale()) {
      return false;
    }
    const row = await tx.first<{ body: string }>('SELECT body FROM gesture_setting WHERE id = 1');
    if (row?.body === text) {
      return false;
    }
    await tx.run(
      `INSERT INTO gesture_setting (id, body) VALUES (1, ?)
       ON CONFLICT (id) DO UPDATE SET body = excluded.body`,
      [text],
    );
    return true;
  });
}

export type GestureRefresh = {
  db: CacheDb;
  client: ApiClient;
  /** Cancels the refresh. */
  signal: AbortSignal;
  timeoutMs: number;
  /** What the screens show changed. */
  changed: () => void;
  /**
   * Whether Réglages kept a setting since this refresh started: a read made before that write
   * never stores over it (the next sync reads the setting again).
   */
  superseded: () => boolean;
};

/**
 * Asks the setting and stores it (D13). A server older than the app, or one that answers out of the
 * contract, changes nothing; without answer it rejects, the setting held kept.
 */
export async function refreshGestures({
  db,
  client,
  signal,
  timeoutMs,
  changed,
  superseded,
}: GestureRefresh): Promise<void> {
  const { data } = await boundedRequest(
    timeoutMs,
    (bounded) => client.GET('/api/news/gestures', { signal: bounded }),
    signal,
  );
  if (isGestures(data) && (await storeGestures(db, data, superseded))) {
    changed();
  }
}

function isGestures(body: unknown): body is EditionGestures {
  return isRecord(body) && ACTIONS.includes(body.right) && ACTIONS.includes(body.left);
}
