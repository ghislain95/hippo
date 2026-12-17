import type { components } from '@/api/schema.gen';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';

// The shopping list of the copy and what changes it (RG-109, shopping-list design D3). No log in
// this module: what the user buys never leaves it (ADR-0027).

export type ShoppingList = components['schemas']['ShoppingList'];
export type ShoppingLine = components['schemas']['ShoppingLine'];
export type ShoppingChange = components['schemas']['ShoppingChange'];

/** A gesture on the list, as a screen makes it: its ids are given once it is queued. */
export type ShoppingGesture =
  | {
      /** The lines of this recipe become these, at least one. */
      kind: 'putRecipe';
      itemId: string;
      title: string;
      /** Null when the fiche gives no single number (RG-108). */
      portions: number | null;
      /** `id` is null for a new line; `factor` is what its quantity is multiplied by. */
      lines: readonly {
        id: string | null;
        name: string;
        quantity: string | null;
        factor: number;
      }[];
    }
  | { kind: 'addLine'; name: string }
  | { kind: 'tick'; ids: readonly string[]; ticked: boolean }
  | { kind: 'remove'; ids: readonly string[] };

/** The bounds of the contract: one change out of them would be refused. */
const MAX_NAME = 500;
const MAX_QUANTITY = 200;
const MAX_LINES = 200;
const MAX_IDS = 500;

/** The gestures as the contract takes them, within its bounds, the typed texts trimmed (RG-09). */
export async function changesOf(
  gestures: readonly ShoppingGesture[],
  newId: () => Promise<string>,
): Promise<ShoppingChange[]> {
  const changes: ShoppingChange[] = [];
  for (const gesture of gestures) {
    switch (gesture.kind) {
      case 'putRecipe': {
        const { itemId, title, portions } = gesture;
        const lines = [];
        for (const { id, name, quantity, factor } of gesture.lines.slice(0, MAX_LINES)) {
          lines.push({
            id: id ?? (await newId()),
            name: cut(name, MAX_NAME),
            quantity: cut(quantity ?? '', MAX_QUANTITY) || null,
            factor,
          });
        }
        const recipe = { item_id: itemId, title: cut(title, MAX_NAME), portions, lines };
        changes.push({ id: await newId(), put_recipe: recipe });
        break;
      }
      case 'addLine':
        changes.push({
          id: await newId(),
          add_line: { id: await newId(), name: cut(gesture.name, MAX_NAME) },
        });
        break;
      case 'tick':
        for (const ids of chunks(gesture.ids)) {
          changes.push({ id: await newId(), tick: { ids, ticked: gesture.ticked } });
        }
        break;
      case 'remove':
        for (const ids of chunks(gesture.ids)) {
          changes.push({ id: await newId(), remove: { ids } });
        }
        break;
    }
  }
  return changes;
}

/** By characters, as the server counts them: an emoji is never cut in two. */
function cut(text: string, length: number): string {
  return Array.from(text.trim()).slice(0, length).join('');
}

function chunks(ids: readonly string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / MAX_IDS) }, (_, at) =>
    ids.slice(at * MAX_IDS, (at + 1) * MAX_IDS),
  );
}

/**
 * The list once the changes are applied in their order, as the server does (design D2): a change
 * whose id was already applied is skipped. Both play the cases of `shopping-changes.json`.
 */
export function applyChanges(
  lines: readonly ShoppingLine[],
  changes: readonly ShoppingChange[],
): ShoppingLine[] {
  const applied = new Set<string>();
  let list = [...lines];
  for (const change of changes) {
    if (!applied.has(change.id)) {
      applied.add(change.id);
      list = applyChange(list, change);
    }
  }
  return list;
}

function applyChange(lines: ShoppingLine[], change: ShoppingChange): ShoppingLine[] {
  const { put_recipe: put, add_line: added, tick, remove } = change;
  if (put !== undefined) {
    const { item_id, title: recipe_title, portions } = put;
    const recipe = { item_id, recipe_title, portions };
    const asked = new Map(put.lines.map((line) => [line.id, line]));
    const held = new Set(lines.map(({ id }) => id));
    // Never a tick: an iPhone without network would erase those of the other one.
    return [
      ...lines
        .filter((line) => line.item_id !== item_id || asked.has(line.id))
        .map((line) => (asked.has(line.id) ? { ...line, ...asked.get(line.id), ...recipe } : line)),
      ...put.lines
        .filter(({ id }) => !held.has(id))
        .map((line) => ({ ...line, ...recipe, ticked: false })),
    ];
  }
  if (added !== undefined) {
    const byHand = { item_id: null, recipe_title: null, portions: null, factor: null };
    return lines.some(({ id }) => id === added.id)
      ? lines
      : [...lines, { ...added, quantity: null, ticked: false, ...byHand }];
  }
  if (tick !== undefined) {
    const ids = new Set(tick.ids);
    return lines.map((line) => (ids.has(line.id) ? { ...line, ticked: tick.ticked } : line));
  }
  const gone = new Set(remove?.ids);
  return lines.filter(({ id }) => !gone.has(id));
}

/** The list as the server answered it last; null when it never did. */
export async function heldShoppingList(db: CacheExecutor): Promise<ShoppingList | null> {
  const row = await db.first<{ body: string }>('SELECT body FROM shopping_list WHERE id = 1');
  return row === null ? null : (JSON.parse(row.body) as ShoppingList);
}

/** Replaces the list held; false when it was the same. */
export async function storeShoppingList(tx: CacheExecutor, list: ShoppingList): Promise<boolean> {
  const body = JSON.stringify(list);
  const held = await tx.first<{ body: string }>('SELECT body FROM shopping_list WHERE id = 1');
  if (held?.body === body) {
    return false;
  }
  await tx.run(
    'INSERT INTO shopping_list (id, body) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET body = excluded.body',
    [body],
  );
  return true;
}

/** A body shaped as a ShoppingList: one a screen could not draw would take it down each time. */
export function isShoppingList(body: unknown): body is ShoppingList {
  return isRecord(body) && Array.isArray(body.lines) && body.lines.every(isLine);
}

function isLine(line: unknown): boolean {
  return (
    isRecord(line) &&
    typeof line.id === 'string' &&
    typeof line.name === 'string' &&
    typeof line.ticked === 'boolean' &&
    [line.quantity, line.item_id, line.recipe_title].every(isNullOr('string')) &&
    [line.portions, line.factor].every(isNullOr('number'))
  );
}

const isNullOr = (type: 'string' | 'number') => (value: unknown) =>
  value === null || typeof value === type;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
