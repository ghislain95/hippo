// The swipe settings in the copy (edition-redesign design D13, RG-134; reading-gestures design D4,
// RG-137): one row of `gesture_settings` per kind, the setting as the server answered it, asked
// after each sync the server answered. No log in this module.
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { boundedRequest } from '@/features/offline/boundedRequest';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { isRecord } from '@/features/offline/editions';

export type EditionGestures = components['schemas']['EditionGestures'];
export type EditionGestureAction = components['schemas']['EditionGestureAction'];
export type ItemGestures = components['schemas']['ItemGestures'];
export type ItemGestureAction = components['schemas']['ItemGestureAction'];

/** The actions of each swipe setting, by what it swipes: the lines of an edition, the cards of « À lire ». */
type GestureActions = { edition: EditionGestureAction; item: ItemGestureAction };
export type GestureKind = keyof GestureActions;
/** The action of a side, for a kind. */
export type GestureAction<K extends GestureKind> = GestureActions[K];
/** A swipe setting: `EditionGestures` for `edition`, `ItemGestures` for `item`. */
export type Gestures<K extends GestureKind> = { right: GestureAction<K>; left: GestureAction<K> };

/**
 * What a user who never changed a setting has: for the edition, read on the right and dismiss on
 * the left (RG-134); for « À lire », read on the right and pin on the left (RG-137).
 */
export const DEFAULT_GESTURES: { readonly [K in GestureKind]: Gestures<K> } = {
  edition: { right: 'read', left: 'dismiss' },
  item: { right: 'read', left: 'pin' },
};

type Kind<K extends GestureKind> = {
  /** Every action the contract allows on a side. */
  actions: readonly GestureAction<K>[];
  /**
   * Reads the setting from the server; each path is a literal, so the client keeps its types. Its
   * answer is checked against `actions` before it is stored.
   */
  read: (client: ApiClient, signal: AbortSignal) => Promise<{ data?: unknown }>;
};

export const KINDS: { readonly [K in GestureKind]: Kind<K> } = {
  edition: {
    actions: ['read', 'keep', 'follow', 'dismiss', 'none'],
    read: (client, signal) => client.GET('/api/news/gestures', { signal }),
  },
  item: {
    actions: ['read', 'pin', 'annotate', 'correct', 'none'],
    read: (client, signal) => client.GET('/api/item-gestures', { signal }),
  },
};

/** The settings, in the order a sync asks them. */
export const GESTURE_KINDS: readonly GestureKind[] = ['edition', 'item'];

/** The setting of `kind` the copy holds; its defaults without any. */
export async function heldGestures<K extends GestureKind>(
  db: CacheExecutor,
  kind: K,
): Promise<Gestures<K>> {
  const row = await db.first<{ body: string }>('SELECT body FROM gesture_settings WHERE kind = ?', [
    kind,
  ]);
  const body: unknown = row === null ? null : JSON.parse(row.body);
  return isGestures(kind, body) ? sidesOf(body) : DEFAULT_GESTURES[kind];
}

/**
 * Stores the setting of `kind` as the server answered it; true when it changed what the copy held.
 * `stale`, asked inside the write, keeps the copy as it is when it answers true.
 */
export async function storeGestures<K extends GestureKind>(
  db: CacheDb,
  kind: K,
  gestures: Gestures<K>,
  stale: () => boolean = () => false,
): Promise<boolean> {
  const text = JSON.stringify(sidesOf(gestures));
  return db.write(async (tx) => {
    if (stale()) {
      return false;
    }
    const row = await tx.first<{ body: string }>(
      'SELECT body FROM gesture_settings WHERE kind = ?',
      [kind],
    );
    if (row?.body === text) {
      return false;
    }
    await tx.run(
      `INSERT INTO gesture_settings (kind, body) VALUES (?, ?)
       ON CONFLICT (kind) DO UPDATE SET body = excluded.body`,
      [kind, text],
    );
    return true;
  });
}

export type GestureRefresh = {
  /** Which setting. */
  kind: GestureKind;
  db: CacheDb;
  client: ApiClient;
  /** Cancels the refresh. */
  signal: AbortSignal;
  timeoutMs: number;
  /** What the screens show changed. */
  changed: () => void;
  /**
   * Whether Réglages kept this setting since this refresh started: a read made before that write
   * never stores over it (the next sync reads the setting again).
   */
  superseded: () => boolean;
};

/**
 * Asks a setting and stores it (edition-redesign D13, reading-gestures D4). A server older than the
 * app, or one that answers out of the contract, changes nothing; without answer it rejects, the
 * setting held kept.
 */
export async function refreshGestures({
  kind,
  db,
  client,
  signal,
  timeoutMs,
  changed,
  superseded,
}: GestureRefresh): Promise<void> {
  const { data } = await boundedRequest(
    timeoutMs,
    (bounded) => KINDS[kind].read(client, bounded),
    signal,
  );
  if (isGestures(kind, data) && (await storeGestures(db, kind, data, superseded))) {
    changed();
  }
}

/** Only the two sides, whatever else the object holds. */
function sidesOf<K extends GestureKind>({ right, left }: Gestures<K>): Gestures<K> {
  return { right, left };
}

function isGestures<K extends GestureKind>(kind: K, body: unknown): body is Gestures<K> {
  const actions: readonly unknown[] = KINDS[kind].actions;
  return isRecord(body) && actions.includes(body.right) && actions.includes(body.left);
}
