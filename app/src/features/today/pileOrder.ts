// What is in the pile of « À lire », and which card is in front (RG-100, today-pile design D2). The items
// are those of the copy, newest first, seen as a circle that starts at the card in front: after the last
// one comes the first. Nothing of it is kept from a launch to the next. Pure.

type Readable = { summary: { id: string } };

/** The side a card goes off by. */
export type Way = 'right' | 'left';

export type PileCard<Entry> = {
  /** The item and how many times it left the front: it may go off in front and wait behind at once. */
  key: string;
  entry: Entry;
  /** The side it went off by, and comes back from. */
  way: Way;
};

export type Pile<Entry extends Readable> = {
  /** Those of the copy, newest first. */
  entries: readonly Entry[];
  /** The cards that left the front, in order, as they were. */
  passed: readonly PileCard<Entry>[];
  /** The item in front; null without any. */
  front: string | null;
  /** The items an action took out, until the copy says so. */
  taken: readonly string[];
  /**
   * The item that comes back, until another card is passed: the copy may still lose it a moment, or hold
   * it later.
   */
  wanted: string | null;
  /** The side by which each item left last. */
  ways: Readonly<Record<string, Way>>;
  /** The card the user brought in front, where VoiceOver goes; null when the copy changed it. */
  focus: string | null;
};

const idOf = (entry: Readable) => entry.summary.id;

/** The items still in the pile, newest first. */
const left = <Entry extends Readable>({ entries, taken }: Pile<Entry>) =>
  entries.filter((entry) => !taken.includes(idOf(entry)));

/** The same, from the one in front on. */
function circleOf<Entry extends Readable>(pile: Pile<Entry>): Entry[] {
  const all = left(pile);
  const at = Math.max(
    0,
    all.findIndex((entry) => idOf(entry) === pile.front),
  );
  return [...all.slice(at), ...all.slice(0, at)];
}

const keyOf = <Entry extends Readable>({ passed }: Pile<Entry>, id: string) =>
  `${id}:${passed.filter(({ entry }) => idOf(entry) === id).length}`;

export function startPile<Entry extends Readable>(entries: readonly Entry[]): Pile<Entry> {
  const [newest] = entries;
  return {
    entries,
    passed: [],
    front: newest === undefined ? null : idOf(newest),
    taken: [],
    wanted: null,
    ways: {},
    focus: null,
  };
}

/** The cards of the pile, those that left first: the one in front is at `passed.length`. */
export function cardsOf<Entry extends Readable>(pile: Pile<Entry>): PileCard<Entry>[] {
  const waiting = circleOf(pile).map((entry) => {
    const id = idOf(entry);
    return { key: keyOf(pile, id), entry, way: pile.ways[id] ?? 'right' };
  });
  return [...pile.passed, ...waiting];
}

/**
 * The place of the item in front among those of the copy, from 1, and their number, which only the copy
 * changes; null when it is alone.
 */
export function placeOf<Entry extends Readable>(
  pile: Pile<Entry>,
): { place: number; count: number } | null {
  const all = left(pile);
  return all.length < 2
    ? null
    : {
        place: all.findIndex((entry) => idOf(entry) === pile.front) + 1,
        count: pile.entries.length,
      };
}

/**
 * The card of this item leaves the front by a side: `takenOut` by an action, or put behind the last.
 * Nothing when it is not in front any more, nor for one that has no other to give way to.
 */
export function passCard<Entry extends Readable>(
  pile: Pile<Entry>,
  id: string,
  way: Way,
  takenOut: boolean,
): Pile<Entry> {
  const [entry, next] = circleOf(pile);
  if (entry === undefined || idOf(entry) !== id || (next === undefined && !takenOut)) {
    return pile;
  }
  const passed = {
    ...pile,
    passed: [...pile.passed, { key: keyOf(pile, id), entry, way }],
    front: next === undefined ? null : idOf(next),
    taken: takenOut ? [...pile.taken, id] : pile.taken,
    wanted: null,
    ways: { ...pile.ways, [id]: way },
  };
  return { ...passed, focus: passed.front === null ? null : keyOf(passed, passed.front) };
}

/** An item taken out comes back in front, at once or as soon as the copy holds it. */
export function bringBack<Entry extends Readable>(pile: Pile<Entry>, id: string): Pile<Entry> {
  const wanting = { ...pile, taken: pile.taken.filter((one) => one !== id), wanted: id };
  return withWanted(wanting) ?? wanting;
}

/**
 * The copy was read again. A newer item comes in front, unless a finger is on the card there (`touched`):
 * it then waits for its turn.
 */
export function followCopy<Entry extends Readable>(
  pile: Pile<Entry>,
  entries: readonly Entry[],
  touched = false,
): Pile<Entry> {
  const held = new Set(entries.map(idOf));
  const known = new Set(pile.entries.map(idOf));
  const now = { ...pile, entries, taken: pile.taken.filter((id) => held.has(id)) };
  // The user asked for it: even with a finger on the card in front, whose gesture is its own.
  const back = withWanted(now);
  if (back !== null) {
    return back;
  }
  const all = left(now);
  const newest = all[0] === undefined ? null : idOf(all[0]);
  if (newest !== null && !known.has(newest) && !touched) {
    return { ...now, front: newest, wanted: null, focus: null };
  }
  if (all.some((entry) => idOf(entry) === pile.front)) {
    return now;
  }
  // The one that followed it, or the first that remains.
  const there = new Set(all.map(idOf));
  const next = circleOf(pile)
    .map(idOf)
    .find((id) => there.has(id));
  return { ...now, front: next ?? newest, focus: null };
}

/** The key of the card in front; null without any. */
export const frontKeyOf = <Entry extends Readable>(pile: Pile<Entry>) =>
  pile.front === null ? null : keyOf(pile, pile.front);

/** The pile with the item that comes back in front; null when there is none to bring there. */
function withWanted<Entry extends Readable>(pile: Pile<Entry>): Pile<Entry> | null {
  const { wanted, front, passed } = pile;
  if (wanted === null || wanted === front || !left(pile).some((entry) => idOf(entry) === wanted)) {
    return null;
  }
  const last = passed.at(-1);
  const isLast = last !== undefined && idOf(last.entry) === wanted;
  const back = { ...pile, front: wanted, passed: isLast ? passed.slice(0, -1) : passed };
  return { ...back, focus: keyOf(back, wanted) };
}
