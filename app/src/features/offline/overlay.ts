import type { components } from '@/api/schema.gen';
import { writeItemRow } from '@/features/offline/apply';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import { otherCategoryIds } from '@/features/offline/itemCategories';
import { answeredAlone } from '@/features/offline/noteRequests';
import { editedPassages } from '@/features/offline/passages';
import type { QueuedWrite } from '@/features/offline/queue/WriteQueue';
import { nextReading, type ReadingState, type ReadingWrite } from '@/features/offline/reading';
import { tablesOf, type CopyTarget } from '@/features/offline/schema';
import { cleanTitle } from '@/features/offline/titleText';

type Item = components['schemas']['Item'];

/** An item as the copy shows it, and the names of its new tags the copy holds no tag for. */
export type Overlay = { shown: Item; extraTagNames: string[] };

/**
 * The server's item with its writes of the queue applied in `seq` order, pending and accepted
 * alike (item-fiche design D5): title, pin, annotations, capture note with what it added and, cleared,
 * what it asked, categories, type, what the user did to the passages of the fiche, tags (each name to the
 * id of the copy's tag of that exact name, a name without tag kept apart), and the reading as the server
 * will compute it (RG-75, `nextReading`), dated when the write was made. A position measured on another
 * fiche than the item's (another analysis date) is ignored (RG-62). Pure; the writes of other items are
 * ignored.
 */
export function overlayItem(
  item: Item,
  writes: readonly QueuedWrite[],
  tagIdsByName: ReadonlyMap<string, number>,
): Overlay {
  const shown: Item = { ...item };
  let extraTagNames: string[] = [];
  const own = writes.filter((write) => write.itemId === item.id).sort((a, b) => a.seq - b.seq);
  for (const write of own) {
    switch (write.kind) {
      case 'title':
        if (write.body.title !== undefined) {
          applyTitle(shown, write.body.title);
        }
        break;
      case 'pin':
        if (write.body.is_pinned !== undefined) {
          shown.is_pinned = write.body.is_pinned;
        }
        break;
      case 'annotations':
        if (write.body.annotations !== undefined) {
          shown.annotations = write.body.annotations;
        }
        break;
      case 'user_note':
        if (write.body.user_note !== undefined) {
          shown.user_note = write.body.user_note;
          // Absent from an item an older server answered.
          if (item.note_added) {
            shown.note_added = goesOnFrom(shown.user_note, item.user_note) ? item.note_added : null;
          }
          if (item.requests) {
            shown.requests =
              shown.user_note === null ? answeredAlone(item.requests) : item.requests;
          }
        }
        break;
      case 'category':
        if (write.body.category_id !== undefined) {
          shown.category_id = write.body.category_id;
        }
        // As the server does (secondary-categories design D2): a write of an older app, without the
        // others, keeps them.
        if (write.body.secondary_category_ids !== undefined) {
          shown.secondary_category_ids = write.body.secondary_category_ids;
        }
        shown.secondary_category_ids = otherCategoryIds(shown);
        break;
      case 'content_type':
        if (write.body.content_type !== undefined) {
          shown.content_type = write.body.content_type;
        }
        break;
      case 'passage':
        // One too many, or one an older server does not know, is shown until it is refused.
        shown.passages = [...editedPassages(shown, write.body)];
        break;
      case 'tags': {
        const ids: number[] = [];
        extraTagNames = [];
        for (const name of write.body.tags ?? []) {
          const id = tagIdsByName.get(name);
          if (id === undefined) {
            if (!extraTagNames.includes(name)) {
              extraTagNames.push(name);
            }
          } else if (!ids.includes(id)) {
            ids.push(id);
          }
        }
        shown.tag_ids = ids;
        break;
      }
      case 'unread':
      case 'reading': {
        const reading: ReadingWrite = {};
        if (write.body.read_status !== undefined) {
          reading.status = write.body.read_status;
        }
        if (write.body.read_progress !== undefined && write.analyzedAt === item.analyzed_at) {
          reading.position = write.body.read_progress;
        }
        if (reading.status !== undefined || reading.position !== undefined) {
          applyReading(shown, nextReading(readingOf(shown), reading, write.writtenMs));
        }
        break;
      }
    }
  }
  return { shown, extraTagNames };
}

/**
 * A title written, or Hippo's put back, as the server does it (item-title design D2): the one of Hippo
 * written again puts it back, and null changes nothing where it is already there. Two titles that say the
 * same are the same, whatever their spaces: the one of Hippo may hold several in a row.
 */
function applyTitle(item: Item, title: string | null): void {
  // Absent from an item an older server answered: its title is Hippo's.
  const own = (item.given_title as string | null | undefined) ?? null;
  const given = own ?? item.title;
  const others = item.user_edited.filter((field) => field !== 'title');
  if (title !== null && cleanTitle(title) !== cleanTitle(given)) {
    if (cleanTitle(title) === cleanTitle(item.title)) {
      return;
    }
    item.title = title;
    item.given_title = given;
    item.user_edited = [...others, 'title'];
  } else if (own !== null) {
    item.title = own;
    item.given_title = null;
    item.user_edited = others;
  }
}

/**
 * Whether a note written here is the one of the server, whole, and what follows it: « 100 € » is not
 * « 10 » and more. Else what the AI took from that one (`note_added`) leaves at once, before the
 * server judges it: « pas testé » holds « testé » and says the contrary (RG-155, capture-note design D7).
 */
function goesOnFrom(note: string | null, former: string | null): boolean {
  const [written, whole] = [note ?? '', former ?? ''];
  return written.startsWith(whole) && !/^[\p{L}\p{N}]/u.test(written.slice(whole.length));
}

function readingOf(item: Item): ReadingState {
  return {
    status: item.read_status,
    progress: item.read_progress,
    readAt: item.read_at,
    progressAt: item.read_progress_at,
  };
}

function applyReading(item: Item, reading: ReadingState): void {
  item.read_status = reading.status;
  item.read_progress = reading.progress;
  item.read_at = reading.readAt;
  item.read_progress_at = reading.progressAt;
}

/** The ids of the copy's tags by their exact name. */
export async function tagIdsByName(
  db: CacheExecutor,
  target: CopyTarget = 'live',
): Promise<Map<string, number>> {
  const rows = await db.all<{ id: number; name: string }>(
    `SELECT id, name FROM ${tablesOf(target).tags}`,
  );
  return new Map(rows.map((row) => [row.name, row.id]));
}

/**
 * Writes again the rows of `itemIds` (by default, every item of `writes`) from their server's
 * item and `writes` (item-fiche design D5), inside a write of the copy: an item without any
 * write left gets the columns of its server's item back; an item the target does not hold is
 * left alone. Idempotent.
 */
export async function recomputeOverlay(
  tx: CacheExecutor,
  target: CopyTarget,
  writes: readonly QueuedWrite[],
  itemIds: readonly string[] = [...new Set(writes.map((write) => write.itemId))],
): Promise<void> {
  if (itemIds.length === 0) {
    return;
  }
  const t = tablesOf(target);
  const tags = await tagIdsByName(tx, target);
  for (const id of itemIds) {
    const row = await tx.first<{ item: string }>(`SELECT item FROM ${t.items} WHERE id = ?`, [id]);
    if (row === null) {
      continue;
    }
    const server = JSON.parse(row.item) as Item;
    const { shown, extraTagNames } = overlayItem(server, writes, tags);
    await writeItemRow(tx, t, server, shown, extraTagNames);
  }
}
