// What the user did to the passages of a fiche, laid on the one of Hippo (RG-164, RG-165, ADR-0062,
// fiche-passages design D3). Pure. Mirrors `fiche.Show` (backend/internal/fiche/show.go) and
// `planPassages` (backend/internal/store/passages.go): both languages play the cases of
// backend/internal/fiche/testdata/passages.json, where a rule changes first.
import type { components } from '@/api/schema.gen';
import { searchText } from '@/features/offline/searchText';
import { trimSpaces } from '@/features/offline/titleText';

type Item = components['schemas']['Item'];
type Fiche = components['schemas']['Fiche'];
type ItemPatch = components['schemas']['ItemPatch'];
export type Passage = components['schemas']['Passage'];

const NONE: readonly Passage[] = [];

/**
 * What the user did to the fiche of an item, in the order of the last write of each: nothing on one an
 * older server answered, or an older app copied, without the member.
 */
export function passagesOf(item: { passages?: readonly Passage[] }): readonly Passage[] {
  return item.passages ?? NONE;
}

/** The fiche of an item as its user reads it, and where what the user did to it is. */
export type ShownFiche = {
  /** The one Hippo wrote, never changed: what a recipe keeps while it is open follows it. */
  hippo: Item['fiche'];
  /** In the format of the one of Hippo, that one itself when nothing of it changes. Without annotation. */
  fiche: Item['fiche'];
  /**
   * The paths, in the fiche of Hippo, of the passages that have a place there, by id: one changed then
   * removed keeps both.
   */
  places: ReadonlyMap<string, string>;
  /**
   * What each entry shown is, by the member of its list: its path in the fiche of Hippo, or the id of the
   * one the user added. It stays when an entry comes above; only the lists the user touched are there.
   */
  keys: ReadonlyMap<string, readonly string[]>;
  /** Those that have a place, in the order of the fiche. */
  annotations: readonly Passage[];
  /** What has no place, but the removals, by id: what is read under « Noté par toi ». */
  left: readonly Passage[];
  /** The passages of Hippo something was done to, by path: for the lines of the app alone (`passageRows`). */
  touched: ReadonlyMap<string, PassageSlot>;
  /** Which analysis it is of. */
  analyzedAt: string | null;
};

type Laid = Pick<Item, 'fiche' | 'analyzed_at'> & { passages?: readonly Passage[] };

/** The last one laid of each fiche of Hippo, and what else it was made from. */
const laid = new WeakMap<object, Omit<Laid, 'fiche'> & { shown: ShownFiche }>();

/**
 * The fiche of an item with the passages of its user laid on it. The same object while its fiche, its
 * analysis and its passages are the same ones, whatever else of the item changes: the copy gives a new
 * item at each position of the reading, and no template is drawn again for it.
 */
export function shownFiche(item: Laid): ShownFiche {
  const { fiche, analyzed_at } = item;
  // What a server stored may be of any shape.
  if (typeof fiche !== 'object' || fiche === null) {
    return lay(item);
  }
  const before = laid.get(fiche);
  if (
    before !== undefined &&
    before.analyzed_at === analyzed_at &&
    isSameList(passagesOf(before), passagesOf(item))
  ) {
    return before.shown;
  }
  const shown = lay(item);
  laid.set(fiche, { analyzed_at, passages: item.passages, shown });
  return shown;
}

/** What each entry shown of a list is (`ShownFiche.keys`), one the user touched or not. */
export function entryKeys(
  keys: ShownFiche['keys'],
  member: string,
  shown: readonly unknown[],
): readonly string[] {
  return keys.get(member) ?? shown.map((_, index) => `${member}/${index}`);
}

function isSameList(a: readonly Passage[], b: readonly Passage[]): boolean {
  return a === b || (a.length === 0 && b.length === 0);
}

/** A member of a fiche that holds passages (design D2): a value of prose, whole. */
type Field = {
  member: string;
  /**
   * One text; a list of them; a list of objects that hold one in their member `inner`; or a list of
   * ingredients, whose name and quantity are one passage.
   */
  kind: 'single' | 'list' | 'within' | 'ingredients';
  inner?: string;
  /** Its schema lets the text be null. */
  nullable?: boolean;
};

const one = (member: string): Field => ({ member, kind: 'single' });
const oneOrNull = (member: string): Field => ({ member, kind: 'single', nullable: true });
const entries = (member: string): Field => ({ member, kind: 'list' });
const bodies = (member: string): Field => ({ member, kind: 'within', inner: 'body' });

/**
 * The passages of each template. Neither the headings, the code, the links nor the facts are; a template
 * that is not there is shown by the fallback, and nothing of it is a passage.
 */
const FIELDS: ReadonlyMap<unknown, readonly Field[]> = new Map([
  ['tech_article', [one('tldr'), entries('key_changes'), bodies('details'), entries('pitfalls')]],
  [
    'tutorial',
    [
      one('goal'),
      entries('prerequisites'),
      bodies('steps'),
      oneOrNull('expected_result'),
      entries('troubleshooting'),
      bodies('extra_sections'),
    ],
  ],
  [
    'tip',
    [
      one('tip'),
      entries('steps'),
      entries('materials'),
      entries('warnings'),
      bodies('extra_sections'),
    ],
  ],
  [
    'recipe',
    [
      { member: 'ingredients', kind: 'ingredients' },
      entries('steps'),
      entries('tips'),
      bodies('extra_sections'),
    ],
  ],
  [
    'place',
    [
      one('what_to_do'),
      entries('practical_info'),
      oneOrNull('best_time'),
      bodies('extra_sections'),
    ],
  ],
  [
    'resource',
    [
      one('what_it_is'),
      entries('use_cases'),
      oneOrNull('when_to_use'),
      { member: 'alternatives', kind: 'within', inner: 'note', nullable: true },
      bodies('extra_sections'),
    ],
  ],
  ['note', [one('idea'), entries('key_points'), entries('leads'), bodies('extra_sections')]],
  ['generic', [one('summary'), bodies('sections'), entries('key_points')]],
]);

/** Whether `path` is a passage of this field, whatever its index. */
function holds({ member, kind, inner }: Field, path: string): boolean {
  const [first, index, last, ...more] = path.split('/');
  if (first !== member || more.length > 0) {
    return false;
  }
  if (kind === 'single') {
    return index === undefined;
  }
  return index !== undefined && /^[0-9]+$/.test(index) && last === inner;
}

/** A passage of the fiche of Hippo, with what the user did to it. */
export type PassageSlot = {
  path: string;
  /** Its index in a list. */
  entry: number;
  text: string;
  /** Of an ingredient, empty without one. */
  quantity: string;
  changed: Passage | null;
  annotated: Passage | null;
  /** The ids of its removals: one by iPhone that removed it. */
  removed: string[];
  added: Passage[];
};

/** A member of the fiche with its passages: none in a value of another shape than its template says. */
type Board = { field: Field; value: unknown; slots: PassageSlot[] };

type Fields = Readonly<Record<string, unknown>>;

/** The member `key` of an object; undefined without it, or in anything else. */
function memberOf(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Fields)[key]
    : undefined;
}

function boardOf(field: Field, value: unknown): Board {
  const { member, kind, inner = '' } = field;
  const slots: PassageSlot[] = [];
  const add = (path: string, entry: number, text: unknown, quantity?: unknown) => {
    if (typeof text === 'string') {
      slots.push({
        path,
        entry,
        text,
        quantity: typeof quantity === 'string' ? quantity : '',
        changed: null,
        annotated: null,
        removed: [],
        added: [],
      });
    }
  };
  if (kind === 'single') {
    add(member, 0, value);
  } else if (Array.isArray(value)) {
    value.forEach((entry: unknown, index) => {
      const path = `${member}/${index}`;
      switch (kind) {
        case 'within':
          add(`${path}/${inner}`, index, memberOf(entry, inner));
          break;
        case 'ingredients':
          add(path, index, memberOf(entry, 'name'), memberOf(entry, 'quantity'));
          break;
        case 'list':
          add(path, index, entry);
      }
    });
  }
  return { field, value, slots };
}

/** In the order of the fiche, not of its template: the annotations follow it. */
function boardsOf(fiche: Item['fiche']): Board[] {
  const fields = FIELDS.get(memberOf(fiche, 'template')) ?? [];
  return Object.entries(fiche ?? {}).flatMap(([member, value]): Board[] => {
    const field = fields.find((each) => each.member === member);
    return field === undefined ? [] : [boardOf(field, value)];
  });
}

/**
 * Every passage of the fiche of Hippo with what the user did to it, by what its template draws at once:
 * the member of a list, else the path of a text on its own.
 */
export function passageSlots({
  hippo,
  touched,
}: Pick<ShownFiche, 'hippo' | 'touched'>): ReadonlyMap<string, readonly PassageSlot[]> {
  const fields = new Map<string, readonly PassageSlot[]>();
  for (const { field, slots } of boardsOf(hippo)) {
    const now = slots.map((slot) => touched.get(slot.path) ?? slot);
    if (field.kind === 'within') {
      now.forEach((slot) => fields.set(slot.path, [slot]));
    } else {
      fields.set(field.member, now);
    }
  }
  return fields;
}

/** The paths of the passages of a fiche of Hippo. */
export const passagePaths = (fiche: Item['fiche']): string[] =>
  boardsOf(fiche).flatMap(({ slots }) => slots.map(({ path }) => path));

/**
 * The place of a passage: where it was written when the words of Hippo are still there, else the first
 * entry of the same list that holds exactly them.
 */
function placeOf(boards: readonly Board[], passage: Passage): PassageSlot | undefined {
  const { path, hippo_text, hippo_quantity } = passage;
  const same = boards
    .find(({ field }) => holds(field, path))
    ?.slots.filter(
      ({ text, quantity }) => text === hippo_text && quantity === (hippo_quantity ?? ''),
    );
  return same?.find((slot) => slot.path === path) ?? same?.[0];
}

/** Gives a passage its place, and answers the one that loses this place to it. */
function take(slot: PassageSlot, passage: Passage): Passage | null {
  let before: Passage | null = null;
  switch (passage.change) {
    case 'changed':
      [before, slot.changed] = [slot.changed, passage];
      break;
    case 'annotated':
      [before, slot.annotated] = [slot.annotated, passage];
      break;
    case 'added':
      slot.added.push(passage);
      break;
    case 'removed':
      slot.removed.push(passage.id);
  }
  return before;
}

const isTouched = ({ changed, removed, added }: PassageSlot) =>
  changed !== null || removed.length > 0 || added.length > 0;

/** By code unit, as the server does: the id of what is added is its place (`newUlidBetween`). */
const byId = (a: Passage, b: Passage) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function lay(item: Laid): ShownFiche {
  const { fiche, analyzed_at } = item;
  const passages = passagesOf(item);
  const places = new Map<string, string>();
  const keys = new Map<string, readonly string[]>();
  const annotations: Passage[] = [];
  const left: Passage[] = [];
  const touched = new Map<string, PassageSlot>();
  const same = { hippo: fiche, places, keys, annotations, left, touched, analyzedAt: analyzed_at };
  if (passages.length === 0) {
    return { ...same, fiche };
  }

  const boards = boardsOf(fiche);
  const leave = (passage: Passage) => {
    places.delete(passage.id);
    left.push(passage);
  };
  for (const passage of passages) {
    const slot = isSameDate(passage.analyzed_at, analyzed_at)
      ? placeOf(boards, passage)
      : undefined;
    if (slot === undefined) {
      if (passage.change !== 'removed') {
        leave(passage);
      }
      continue;
    }
    places.set(passage.id, slot.path);
    const before = take(slot, passage);
    if (before !== null) {
      leave(before);
    }
  }

  const written: Record<string, unknown> = {};
  for (const { field, value, slots } of boards) {
    for (const slot of slots) {
      if (slot.annotated !== null) {
        if (slot.removed.length > 0) {
          leave(slot.annotated);
        } else {
          annotations.push(slot.annotated);
        }
      }
      slot.added.sort(byId);
      if (isTouched(slot) || slot.annotated !== null) {
        touched.set(slot.path, slot);
      }
    }
    if (!slots.some(isTouched)) {
      continue;
    }
    if (field.kind === 'single') {
      written[field.member] = textOf(field, slots[0]!);
    } else {
      const shown = entriesOf(field, value as readonly unknown[], slots);
      written[field.member] = shown.map(({ entry }) => entry);
      keys.set(
        field.member,
        shown.map(({ key }) => key),
      );
    }
  }
  left.sort(byId);
  return {
    ...same,
    // Each member keeps its place, and its type: a text for a text, a list for a list.
    fiche: Object.keys(written).length === 0 ? fiche : ({ ...fiche, ...written } as Fiche),
  };
}

/** What a slot shows of the passage itself; null once it is removed. */
function baseOf({ text, quantity, changed, removed }: PassageSlot) {
  if (removed.length > 0) {
    return null;
  }
  return changed === null
    ? { text, quantity }
    : { text: changed.text ?? '', quantity: changed.quantity ?? '' };
}

/**
 * A text on its own, what was added being a paragraph more. Without anything left, it is null when its
 * schema lets it be, else empty.
 */
function textOf({ nullable }: Field, slot: PassageSlot): string | null {
  const base = baseOf(slot)?.text ?? '';
  const paragraphs = [...(base === '' ? [] : [base]), ...slot.added.map(({ text }) => text ?? '')];
  return paragraphs.length === 0 && nullable === true ? null : paragraphs.join('\n\n');
}

/** The entries shown of a list, each with its key. */
function entriesOf(
  field: Field,
  value: readonly unknown[],
  slots: readonly PassageSlot[],
): { key: string; entry: unknown }[] {
  const { member, kind, inner = '' } = field;
  const byEntry = new Map(slots.map((slot) => [slot.entry, slot]));
  return value.flatMap((entry, index) => {
    const key = `${member}/${index}`;
    const slot = byEntry.get(index);
    if (slot === undefined || !isTouched(slot)) {
      return [{ key, entry }];
    }
    if (kind === 'within') {
      return [{ key, entry: { ...(entry as Fields), [inner]: textOf(field, slot) } }];
    }
    const base = baseOf(slot);
    const isIngredient = kind === 'ingredients';
    return [
      ...(base === null
        ? []
        : [{ key, entry: isIngredient ? ingredientOf(entry as Fields, slot) : base.text }]),
      ...slot.added.map(({ id, text, quantity }) => ({
        key: id,
        // In the group of the one above it, a removed one included.
        entry: isIngredient
          ? { name: text ?? '', quantity, group: memberOf(entry, 'group') ?? null, note: null }
          : (text ?? ''),
      })),
    ];
  });
}

/** An ingredient with the name and the quantity of the user; its group and its note stay. */
function ingredientOf(entry: Fields, { changed }: PassageSlot): Fields {
  return changed === null
    ? entry
    : { ...entry, name: changed.text ?? '', quantity: changed.quantity };
}

/** Whether two dates are the same moment, however each is written. */
function isSameDate(a: string, b: string | null): boolean {
  return a === b || (b !== null && Date.parse(a) === Date.parse(b));
}

/**
 * What the search finds of the fiche of an item (RG-95, design D5), as `Shown.SearchText` does: the
 * version of the user, then what he annotated and what has no place. What he took the place of is not
 * found, the one of Hippo being read behind a touch only.
 */
export function shownText(item: Laid): string {
  const { fiche, annotations, left } = shownFiche(item);
  return [
    fiche ? searchText(fiche) : '',
    ...[...annotations, ...left].flatMap(({ quantity, text }) => [quantity ?? '', text ?? '']),
  ]
    .filter((line) => line !== '')
    .join('\n');
}

/** What a write does to the passages of an item: the two members of `ItemPatch`. */
export type PassageEdit = Pick<ItemPatch, 'passage' | 'removed_passage'>;

/**
 * The passages of an item once a write is made, as the server does it (design D4): the removal first, one
 * of an unknown id changing nothing. A passage replaces the one of its id and becomes the last, unless it
 * is the same word for word, even with its own removal. One that says what Hippo wrote removes the one of
 * its id; a removal written on a fiche replaced meanwhile is not kept. The same list when nothing changes.
 */
export function editedPassages(
  item: Pick<Item, 'analyzed_at'> & { passages?: readonly Passage[] },
  { passage, removed_passage: removed }: PassageEdit,
): readonly Passage[] {
  const before = passagesOf(item);
  const isThere = passage !== undefined && before.some((each) => isSame(each, passage));
  const kept =
    removed === undefined || (isThere && removed === passage.id)
      ? before
      : without(before, removed);
  if (
    passage === undefined ||
    isThere ||
    (passage.change === 'removed' && !isSameDate(passage.analyzed_at, item.analyzed_at))
  ) {
    return kept;
  }
  const others = without(kept, passage.id);
  return saysHippo(passage) ? others : [...others, passage];
}

function without(passages: readonly Passage[], id: string): readonly Passage[] {
  return passages.some((each) => each.id === id)
    ? passages.filter((each) => each.id !== id)
    : passages;
}

function isSame(a: Passage, b: Passage): boolean {
  return (
    a.id === b.id &&
    a.change === b.change &&
    isSameDate(a.analyzed_at, b.analyzed_at) &&
    a.path === b.path &&
    a.hippo_text === b.hippo_text &&
    a.hippo_quantity === b.hippo_quantity &&
    a.text === b.text &&
    a.quantity === b.quantity
  );
}

/** Whether it changes a passage into what Hippo wrote there, the edges aside: his may not be trimmed. */
function saysHippo({ change, text, quantity, hippo_text, hippo_quantity }: Passage): boolean {
  return (
    change === 'changed' &&
    trimSpaces(text ?? '') === trimSpaces(hippo_text) &&
    trimSpaces(quantity ?? '') === trimSpaces(hippo_quantity ?? '')
  );
}
