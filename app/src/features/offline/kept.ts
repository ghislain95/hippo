// What the iPhone knows of the pages of an edition: in the library, or waiting to be sent
// (news-keep design D6, D7). Read at each change and never stored, so that it is right after a
// deletion, on the other iPhone and after a restored backup. No log in this module (ADR-0027).
import type { components } from '@/api/schema.gen';
import type { CaptureState } from '@/features/offline/captures';
import { normalizeUrl } from '@/features/offline/normalizeUrl';
import { overlayItem, tagIdsByName } from '@/features/offline/overlay';
import { passagesOf } from '@/features/offline/passages';
import { captureStateOf, type Stores, type SyncEngine } from '@/features/offline/sync';

type Item = components['schemas']['Item'];

/** An item of the copy, with its pending writes, as far as its event tells it. */
export type KeptItem = {
  itemId: string;
  /** Kept from an edition; captured otherwise without it. */
  fromEdition: boolean;
  linkOnly: boolean;
  hasFiche: boolean;
  failed: boolean;
  /** In the batch of the night. */
  submitted: boolean;
  isPrivate: boolean;
  /** Deleting it would lose nothing (RG-125). */
  undoable: boolean;
};

/** A capture of an article, waiting in the queue; never a refused one. */
export type KeptCapture = {
  clientId: string;
  state: Exclude<CaptureState['kind'], 'refused'>;
  /** It was sent, whatever the answer; still waiting, it got none. */
  attempted: boolean;
};

/** A page that is in the library, about to be, or both when the answer of its capture was lost. */
export type KeptPage = { url: string; item: KeptItem | null; capture: KeptCapture | null };

/**
 * Whether what becomes of a page is about to be known: its capture is being sent, or its item has not
 * reached the copy yet. Nothing of it can be removed meanwhile.
 */
export const isOnItsWay = ({ item, capture }: KeptPage): boolean =>
  capture?.state === 'sending' || (item === null && capture?.state === 'accepted');

/** Those of these pages that the copy or the queue knows, each under its URL as it was asked. */
export async function keptPages(
  stores: Stores,
  urls: readonly string[],
  isSending: (clientId: string) => boolean,
): Promise<KeptPage[]> {
  const asked = new Set(urls.map(normalizeUrl));
  // The queue first: a capture leaves it once its item is there.
  const captures = new Map<string, KeptCapture>();
  for (const capture of await stores.captures.all()) {
    const url = capture.kind === 'link' ? normalizeUrl(capture.body.url ?? '') : '';
    const { kind: state } = captureStateOf(capture, isSending(capture.clientId));
    if (asked.has(url) && capture.body.source === 'rss' && state !== 'refused') {
      const { clientId, attempted } = capture;
      captures.set(url, { clientId, state, attempted });
    }
  }
  const items = await keptItems(stores, asked);
  return urls.flatMap((url) => {
    const page = normalizeUrl(url);
    const item = items.get(page) ?? null;
    const capture = captures.get(page) ?? null;
    return item === null && capture === null ? [] : [{ url, item, capture }];
  });
}

/** What is known of one page, read when it is called; once it is answered, while it is on its way. */
export async function keptPageOf(engine: SyncEngine, url: string): Promise<KeptPage | null> {
  const stores = await engine.stores();
  if (stores === null) {
    return null;
  }
  let changed: () => void = () => undefined;
  const stop = engine.onApplied(() => changed());
  try {
    for (;;) {
      // Before the read: a change that comes during it is not missed.
      const change = new Promise<void>((resolve) => {
        changed = resolve;
      });
      const [page = null] = await keptPages(stores, [url], engine.isSending);
      if (page === null || !isOnItsWay(page)) {
        return page;
      }
      await change;
    }
  } finally {
    stop();
  }
}

/** The undoings under way, by page: nothing stays of one that is over. */
const undoings = new WeakMap<SyncEngine, Map<string, Promise<boolean>>>();

/**
 * One undoing of a keeping at a time, whichever screen asks: another one meanwhile joins it, and is
 * told the same (news-cards design D12).
 */
export function undoOnce(
  engine: SyncEngine,
  url: string,
  undo: () => Promise<boolean>,
): Promise<boolean> {
  const underWay = undoings.get(engine) ?? new Map<string, Promise<boolean>>();
  undoings.set(engine, underWay);
  const page = normalizeUrl(url);
  const before = underWay.get(page);
  if (before !== undefined) {
    return before;
  }
  const now = undo().finally(() => underWay.delete(page));
  underWay.set(page, now);
  return now;
}

/** The items of these normalised URLs, by it. */
async function keptItems(
  stores: Stores,
  asked: ReadonlySet<string>,
): Promise<ReadonlyMap<string, KeptItem>> {
  // In `summary`, which is small: `item` holds the whole fiche.
  const links = await stores.db.all<{ id: string; url: string }>(
    `SELECT id, json_extract(summary, '$.url') AS url FROM items WHERE kind = 'link'`,
  );
  const items = new Map<string, KeptItem>();
  const tagIds = await tagIdsByName(stores.db);
  for (const { id, url } of links) {
    const page = normalizeUrl(url);
    const row = asked.has(page)
      ? await stores.db.first<{ item: string }>('SELECT item FROM items WHERE id = ?', [id])
      : null;
    if (row !== null) {
      items.set(page, await keptItemOf(stores, JSON.parse(row.item) as Item, tagIds));
    }
  }
  return items;
}

type TagIds = ReadonlyMap<string, number>;

async function keptItemOf(stores: Stores, item: Item, tagIds: TagIds): Promise<KeptItem> {
  return {
    itemId: item.id,
    fromEdition: item.source === 'rss',
    // Absent from an item an older server answered.
    linkOnly: item.link_only === true,
    hasFiche: hasFiche(item),
    failed: item.status === 'failed',
    submitted: item.status === 'submitted',
    isPrivate: item.is_private,
    undoable: await isUndoable(stores, item, tagIds),
  };
}

const hasFiche = ({ fiche }: Item) => fiche !== undefined && fiche !== null;

/** Whether the AI has begun to work on an item: in the batch of the night, or done (RG-125). */
export const isAnalysed = (item: Item) => item.status === 'submitted' || hasFiche(item);

/**
 * Whether deleting an item of the server loses nothing (RG-125): kept from an edition, with neither
 * a fiche, paid or about to be, nor anything of the user, their writes still to send included.
 * `tagIds`, the tags of the copy, is read without it.
 */
export async function isUndoable(stores: Stores, item: Item, tagIds?: TagIds): Promise<boolean> {
  const { shown, extraTagNames } = overlayItem(
    item,
    await stores.queue.pendingFor(item.id),
    tagIds ?? (await tagIdsByName(stores.db)),
  );
  return (
    shown.source === 'rss' &&
    !isAnalysed(shown) &&
    !shown.is_private &&
    !shown.is_pinned &&
    // Absent from an item an older server answered.
    (shown.given_title ?? null) === null &&
    passagesOf(shown).length === 0 &&
    // Without a fiche, only the user gives a type.
    shown.content_type === null &&
    shown.category_id === null &&
    shown.tag_ids.length + extraTagNames.length === 0 &&
    isBlank(shown.user_note) &&
    isBlank(shown.annotations)
  );
}

const isBlank = (text: string | null) => text === null || text.trim() === '';

/**
 * Keeps an article of an edition, through the queue, with or without network (RG-06, RG-125); a
 * page already waiting or in the library is left as it is. Rejects when it cannot be kept.
 */
export async function keepArticle(engine: SyncEngine, url: string): Promise<void> {
  const stores = await engine.stores();
  if (stores === null || (await keptPages(stores, [url], engine.isSending)).length === 0) {
    await engine.capture({ kind: 'link', url, userNote: '', isPrivate: false, source: 'rss' });
  }
}
