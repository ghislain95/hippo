import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, useWindowDimensions, type ViewInstance } from 'react-native';

import type { components } from '@/api/schema.gen';
import type { ItemWrites } from '@/features/offline/itemWrites';
import { shownFiche } from '@/features/offline/passages';
import { newUlid, newUlidBetween } from '@/features/offline/queue/newUlid';
import { afterDrawn } from '@/ui/afterDrawn';
import type { WayMade } from '@/ui/motion/MakesWay';
import type { SpokenAction } from '@/ui/menuAccessibility';
import { useTheme } from '@/ui/theme/useTheme';
import { UNDO_AFTER_MS, useToast } from '@/ui/Toast';

import { addedLookOf, noteLook } from './editing/looks';
import {
  countPassages,
  lineAbove,
  linesUnder,
  mineRow,
  NO_PASSAGE,
  placeAfter,
  rowIn,
  rowsOf,
  type LiftableRow,
  type PassageCount,
  type PassageValues,
} from './editing/passageRows';
import type { FreedRoom, PassageMove, Passages, PassageTarget } from './editing/passagesContext';
import { besideOthers, draftOf, passageWriteOf, removalOf } from './editing/passageWrites';
import { firstOnScreen, underOf, type Frame } from './editing/place';
import type { Lift } from './editing/useLift';
import { createLive } from './live';
import { notKept } from './notKept';
import { goneTexts, passageTexts } from './texts';

type Item = components['schemas']['Item'];
type Row = LiftableRow;

/** The height of a line, in sizes of its text, as iOS draws it. */
const LINE = 1.3;
const NO_WAY: ReadonlyMap<string, WayMade> = new Map();

export type PassageChange = {
  /** For the passages in the fiche. */
  inFiche: Passages;
  /** What can be lifted: on the page, or about to be written. */
  targetOf: (id: string) => PassageTarget | null;
  count: PassageCount;
  /** Lifts the first one that is seen, between the bars. */
  raiseFirst: (room: { top: number; covered: number }) => void;
  /** Opens what is noted on it, or an empty card for it. */
  annotate: (row: Row) => void;
  /** Opens an empty card for a passage after it. */
  add: (row: Row) => void;
  /**
   * Keeps these words, written on this line as it was then: the line that says them, by its `id`, null when it
   * said them already. Rejects when nothing was kept.
   */
  keep: (opened: Row, words: PassageValues) => Promise<string | null>;
  /** Puts Hippo's words back: whether they are. What could not be done has said so, as `remove`. */
  putBack: (row: Row) => Promise<boolean>;
  /** What the user alone wrote says so, with « Annuler »: nothing else keeps it. */
  remove: (row: Row) => Promise<boolean>;
};

/**
 * What the fiche of an item does with its passages (RG-164, fiche-passages design D9, D10): writes to the
 * queue, one record a passage, and says so to VoiceOver. `measure`: where a passage is on the screen.
 */
export function usePassageChange(
  item: Item | null,
  writes: ItemWrites,
  { hidden, raise, write: open }: Lift,
  measure: (id: string) => Frame | null,
): PassageChange {
  const { height, fontScale } = useWindowDimensions();
  const { spacing, textSizes } = useTheme();
  const show = useToast();
  const [moved] = useState(() => createLive<PassageMove | null>(null));
  const [ways] = useState(() => createLive(NO_WAY));
  const [room] = useState(() => createLive<FreedRoom | null>(null));
  const [boxes] = useState(() => new Map<string, ViewInstance>());
  /** What a line of the user is about to leave empty: told once the fiche is drawn without it. */
  const [freed] = useState(() => createLive<FreedRoom | null>(null));
  const [targets] = useState(() => new Map<string, PassageTarget>());
  const [near] = useState(() => new Map<string, string>());
  /** The one that is about to be written, by its `id`: one at a time. */
  const [draft] = useState(() => new Map<string, PassageTarget>());
  /** The item as last drawn: no passage is drawn again for each of its changes. */
  const now = useRef(item);
  useEffect(() => {
    now.current = item;
  }, [item]);

  /** Tells the lines what is done to one of them. */
  const tell = useCallback(
    (id: string, done: PassageMove['done']) =>
      moved.set({ id, done, run: (moved.get()?.run ?? 0) + 1 }),
    [moved],
  );
  /** Writes to the item, the passage as it is there now: another iPhone may have changed it. */
  const edit = useCallback(async (row: Row, make: (itemId: string, row: Row) => Promise<void>) => {
    if (now.current === null) {
      // Deleted from the other iPhone, or a copy that does not answer: the words stay where they are.
      throw new Error('no item to write to');
    }
    const here = rowIn(shownFiche(now.current), row.id);
    await make(now.current.id, here ?? row);
  }, []);
  /** The same for a gesture that has no words to lose: whether it was done, once it has said it was not. */
  const did = useCallback(
    async (done: Promise<void>, said: string | null) => {
      try {
        await done;
      } catch {
        moved.set(null);
        freed.set(null);
        notKept();
        return false;
      }
      if (said !== null) {
        AccessibilityInfo.announceForAccessibility(said);
      }
      return true;
    },
    [freed, moved],
  );

  const beforeGone = useCallback(
    ({ id, mine }: Row) => {
      freed.set(null);
      const own = boxes.get(id)?.getBoundingClientRect();
      if (own === undefined) {
        return;
      }
      if (mine === null) {
        // « Passage retiré » comes in its place, and folds it.
        room.set({ of: id, host: id, space: own.height });
        return;
      }
      const host = now.current && lineAbove(rowsOf(shownFiche(now.current)), id);
      const above = host === null ? undefined : boxes.get(host)?.getBoundingClientRect();
      if (host !== null && above !== undefined) {
        // From the end of one to the end of the other: the gap of their list goes too.
        const space = own.y + own.height - above.y - above.height;
        freed.set({ of: id, host, space });
      }
    },
    [boxes, freed, room],
  );
  // Before iOS shows the fiche without the line: what is under it is first seen where it was.
  useLayoutEffect(() => {
    const gone = freed.get();
    if (gone !== null && item !== null && rowIn(shownFiche(item), gone.of) === null) {
      freed.set(null);
      room.set(gone);
    }
  }, [freed, item, room]);

  /** Where the lines are that something is about to push as it comes back. */
  const pushed = useRef<{ id: string; tops: Map<string, number> } | null>(null);
  const beforeBack = useCallback(
    (row: Row) => {
      const rows = now.current === null ? null : rowsOf(shownFiche(now.current));
      const isThere = row.mine === null;
      const under = rows === null ? [] : linesUnder(rows, isThere ? row.id : (row.near ?? ''));
      const tops = under.flatMap((id): [string, number][] => {
        const place = measure(id);
        return place === null ? [] : [[id, place.y]];
      });
      pushed.current = { id: row.id, tops: new Map(tops) };
      tell(row.id, 'restored');
    },
    [measure, tell],
  );
  const laidOut = useCallback(
    (id: string) => {
      const before = pushed.current;
      if (before?.id !== id) {
        return;
      }
      pushed.current = null;
      const made = [...before.tops].flatMap(([line, top]): [string, WayMade][] => {
        const from = top - (measure(line)?.y ?? top);
        return Math.abs(from) < 1 ? [] : [[line, { from }]];
      });
      ways.set(new Map(made));
    },
    [measure, ways],
  );

  const targetOf = useCallback(
    (id: string) => targets.get(id) ?? draft.get(id) ?? null,
    [draft, targets],
  );
  /** The name of what comes right after this line, what is there already included (design D3). */
  const nameAfter = useCallback((row: Row) => {
    const rows = now.current === null ? null : rowsOf(shownFiche(now.current));
    return rows === null ? newUlid() : newUlidBetween(...placeAfter(rows, row));
  }, []);

  const keep = useCallback(
    async (opened: Row, words: PassageValues) => {
      let done: string | null = null;
      let line = opened.id;
      await edit(opened, async (itemId, here) => {
        // Removed on the other iPhone meanwhile: words that are kept are read (design D10). First: a second try
        // would write the words twice.
        for (const removal of here.removals) {
          await writes.removePassage(itemId, removal);
          done = passageTexts.kept;
        }
        // Beside the words of another iPhone, an addition is read right after theirs.
        const isAdded = here.kind === 'passage' && here.mine !== null;
        const newId = isAdded ? nameAfter(here) : newUlid();
        const write = passageWriteOf(besideOthers(here, opened, newId), words, newId);
        if (write !== null && 'removed' in write) {
          await writes.removePassage(itemId, write.removed);
          done = passageTexts.hippoBack;
        } else if (write !== null) {
          const { id, change } = write.passage;
          await writes.setPassage(itemId, write.passage);
          done =
            change === 'annotated'
              ? passageTexts.annotated
              : opened.mine !== null && opened.text === ''
                ? passageTexts.added
                : passageTexts.kept;
          if (opened.mine !== null && id !== opened.id) {
            line = id;
            const { kind, near: beside } = opened;
            const look = targetOf(opened.id)?.look;
            if (look !== undefined) {
              // Until the fiche has it: the layer goes there.
              draft.set(id, {
                row: mineRow(write.passage, { kind, near: beside }),
                look,
                isNew: true,
              });
            }
          }
          tell(line, 'kept');
        }
      });
      if (done !== null) {
        AccessibilityInfo.announceForAccessibility(done);
      }
      return done === null ? null : line;
    },
    [draft, edit, nameAfter, targetOf, tell, writes],
  );
  const putBack = useCallback(
    (row: Row) =>
      did(
        edit(row, async (itemId, { changed }) => {
          if (changed !== null) {
            await writes.removePassage(itemId, changed.id);
          }
        }),
        passageTexts.hippoBack,
      ),
    [did, edit, writes],
  );
  const remove = useCallback(
    (row: Row) =>
      did(
        edit(row, async (itemId, { hippo, mine, ...here }) => {
          if (mine !== null) {
            beforeGone(row);
            await writes.removePassage(itemId, mine.id);
            tell(row.id, 'removed');
            const offerBack = () =>
              show({
                text: goneTexts[here.kind],
                undoAfter: UNDO_AFTER_MS,
                undo: () => {
                  beforeBack({ ...here, hippo, mine });
                  writes.setPassage(itemId, mine).catch(() => {
                    // Nothing else holds these words: the message comes back with them.
                    moved.set(null);
                    notKept(offerBack);
                  });
                },
              });
            offerBack();
          } else if (hippo !== null) {
            // Before it is written: the line that comes in its place is drawn with it.
            beforeGone(row);
            tell(row.id, 'removed');
            await writes.setPassage(itemId, removalOf(hippo, newUlid()));
          }
        }),
        // The message of the app is read by itself.
        row.mine === null ? passageTexts.removed : null,
      ),
    [beforeBack, beforeGone, did, edit, moved, show, tell, writes],
  );
  const restore = useCallback(
    (row: Row) =>
      void did(
        edit(row, async (itemId, { removals }) => {
          beforeBack(row);
          for (const removal of removals) {
            await writes.removePassage(itemId, removal);
          }
        }),
        passageTexts.restored,
      ),
    [beforeBack, did, edit, writes],
  );

  const line = LINE * textSizes.body * fontScale;
  const begin = useCallback(
    (row: Row, change: 'annotated' | 'added') => {
      const [target, place] = [targets.get(row.id), measure(row.id)];
      const drawn = draftOf(row, change, change === 'added' ? nameAfter(row) : newUlid());
      if (target === undefined || place === null || drawn === null) {
        return;
      }
      const isNote = change === 'annotated';
      const look = isNote ? noteLook : addedLookOf(target.look, drawn.ingredient !== null);
      draft.clear();
      draft.set(drawn.id, { row: drawn, look, isNew: true });
      near.set(drawn.id, row.id);
      // As its text will be in the fiche, that of an annotation in from the edge of its ground.
      const aside = isNote ? spacing.md : 0;
      open(drawn.id, underOf(place, { gap: spacing.xl, aside, line }));
    },
    [draft, line, measure, nameAfter, near, open, spacing, targets],
  );
  const annotate = useCallback(
    (row: Row) => (row.annotation === null ? begin(row, 'annotated') : open(row.annotation.id)),
    [begin, open],
  );
  const add = useCallback((row: Row) => begin(row, 'added'), [begin]);

  const actionsOf = useCallback(
    (row: Row): readonly SpokenAction[] => {
      const { kind, mine, changed } = row;
      const isPassage = kind === 'passage';
      return [
        { key: 'write', title: passageTexts.write, onPress: () => open(row.id) },
        ...(isPassage && mine === null
          ? [{ key: 'annotate', title: passageTexts.annotate, onPress: () => annotate(row) }]
          : []),
        ...(isPassage ? [{ key: 'add', title: passageTexts.add, onPress: () => add(row) }] : []),
        ...(changed === null
          ? []
          : [{ key: 'back', title: passageTexts.putBack, onPress: () => void putBack(row) }]),
        {
          key: 'remove',
          title: kind === 'left' ? passageTexts.delete : passageTexts.remove,
          onPress: () => void remove(row),
        },
      ];
    },
    [add, annotate, open, putBack, remove],
  );

  const inFiche = useMemo<Passages>(
    () => ({ hidden, moved, ways, room, boxes, laidOut, targets, near, raise, restore, actionsOf }),
    [actionsOf, boxes, hidden, laidOut, moved, near, raise, restore, room, targets, ways],
  );
  const raiseFirst = useCallback(
    ({ top, covered }: { top: number; covered: number }) => {
      // The menu that closes holds the screen for a moment.
      afterDrawn(() => {
        const ids = [...targets.values()].flatMap(({ row }) =>
          row.kind === 'passage' ? [row.id] : [],
        );
        const first = firstOnScreen(ids.map(measure), { top, bottom: height - covered });
        if (first !== null) {
          raise(ids[first]!);
        }
      });
    },
    [height, measure, raise, targets],
  );
  const count = useMemo(
    () => (item === null ? NO_PASSAGE : countPassages(shownFiche(item))),
    [item],
  );
  return { inFiche, targetOf, count, raiseFirst, annotate, add, keep, putBack, remove };
}
