import type { Filing } from '@/features/offline/itemCategories';
import { analysisDateOf, keptPlace } from '@/features/offline/queries';
import type { KeptPlace } from '@/features/offline/reading';
import type { SyncEngine } from '@/features/offline/sync';

export type ForcedReadStatus = 'read' | 'to_read';

/**
 * The writes of an item of RG-102 (item-fiche design D7), with or without network: each one is
 * written to the queue, then shown by the copy, then told to the screens, then sent by the
 * replay. Each rejects only when the copy is unavailable.
 */
export type ItemWrites = {
  setPinned(itemId: string, pinned: boolean): Promise<void>;
  /** Trimmed at its edges (RG-09); a blank text clears the annotations. */
  setAnnotations(itemId: string, text: string): Promise<void>;
  /** Every category of the item, always together (RG-50); no main one moves it to À trier. */
  setFiling(itemId: string, filing: Filing): Promise<void>;
  setContentType(itemId: string, key: string): Promise<void>;
  /** Names already normalised and checked (RG-58), five at most. */
  setTags(itemId: string, names: readonly string[]): Promise<void>;
  /** A fiche to read is opened (RG-75); nothing when the queue already knows how far it was read. */
  startReading(itemId: string, analyzedAt: string): Promise<void>;
  /**
   * A position measured on the fiche analysed at `analyzedAt`: only a fiche records one (RG-76);
   * `notify: false` keeps the screens around
   * from reading the copy again (a timer's position that changes no status).
   */
  recordPosition(
    itemId: string,
    position: number,
    analyzedAt: string,
    options: { notify: boolean },
  ): Promise<void>;
  /** Tells the screens around of the positions recorded with `notify: false`. */
  tellScreens(): void;
  forceReadStatus(itemId: string, status: ForcedReadStatus): Promise<void>;
  /**
   * The place of an item, for a gesture that takes it away (fiche-read design D6): read before that
   * gesture, never at its « Annuler », or a reanalysis in between would date it on a new fiche (RG-62).
   * Null without a place, or without an analysis it was measured on.
   */
  placeOf(itemId: string): Promise<KeptPlace | null>;
  /**
   * « Annuler » of that gesture: the item has its place again, never shown to read on the way. Analysed
   * again since, it is read without a place: a new fiche leaves the reading status as it was (RG-62).
   */
  restorePlace(itemId: string, place: KeptPlace): Promise<void>;
  /** After an immediate analysis that succeeded: its pending positions are dropped (RG-62). */
  dropPositions(itemId: string): Promise<void>;
  /** After a deletion that succeeded: its writes dropped, the item removed from the copy. */
  forgetItem(itemId: string): Promise<void>;
  /** The writes of the item the server has not accepted yet. */
  pendingCount(itemId: string): Promise<number>;
};

/** The item writes of an engine: its queue, its copy and its replay. */
export function createItemWrites(engine: SyncEngine): ItemWrites {
  const notified = { notify: true };
  return {
    setPinned: (itemId, pinned) =>
      engine.writeItem(itemId, (queue, ms) => queue.setPinned(itemId, pinned, ms), notified),
    setAnnotations: (itemId, text) =>
      engine.writeItem(itemId, (queue, ms) => queue.setAnnotations(itemId, text, ms), notified),
    setFiling: (itemId, filing) =>
      engine.writeItem(itemId, (queue, ms) => queue.setFiling(itemId, filing, ms), notified),
    setContentType: (itemId, key) =>
      engine.writeItem(itemId, (queue, ms) => queue.setContentType(itemId, key, ms), notified),
    setTags: (itemId, names) =>
      engine.writeItem(itemId, (queue, ms) => queue.setTags(itemId, names, ms), notified),
    startReading: (itemId, analyzedAt) =>
      engine.writeItem(itemId, (queue, ms) => queue.startReading(itemId, analyzedAt, ms), notified),
    recordPosition: (itemId, position, analyzedAt, options) =>
      engine.writeItem(
        itemId,
        (queue, ms) => queue.recordPosition(itemId, position, analyzedAt, ms),
        options,
      ),
    tellScreens: () => engine.tellScreens(),
    forceReadStatus: (itemId, status) =>
      engine.writeItem(itemId, (queue, ms) => queue.forceReadStatus(itemId, status, ms), notified),
    placeOf: async (itemId) => {
      const stores = await engine.stores();
      return stores === null ? null : keptPlace(stores.db, itemId);
    },
    restorePlace: async (itemId, place) => {
      const stores = await engine.stores();
      const same =
        stores === null || (await analysisDateOf(stores.db, itemId)) === place.analyzedAt;
      await engine.writeItem(
        itemId,
        (queue, ms) =>
          same ? queue.restorePlace(itemId, place, ms) : queue.forceReadStatus(itemId, 'read', ms),
        notified,
      );
    },
    dropPositions: (itemId) =>
      engine.writeItem(itemId, (queue) => queue.dropPositions(itemId), notified),
    forgetItem: (itemId) => engine.forgetItem(itemId),
    pendingCount: async (itemId) => {
      const stores = await engine.stores();
      return stores === null ? 0 : stores.queue.pendingCount(itemId);
    },
  };
}
