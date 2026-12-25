import { useEffect, useRef } from 'react';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import { listCategories } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOfflineDatabase } from '@/features/offline/useSyncState';
import { useOpenedItem } from '@/features/offline/useOpenedItem';
import { useToast } from '@/ui/Toast';

import { findInTree } from './categoryChanges';
import { tell } from './dialogs';
import { carriedOver, isHeld, openFiling, sameFiling } from './filing';
import { filedText, filingTexts, NOT_KEPT, typeStays, typeText } from './filingTexts';
import { oneLine } from './names';
import { useChoice } from './useChoice';

const notKept = () => tell(NOT_KEPT);

/**
 * An item given a type from its fiche, by the choice of the type alone (secondary-categories design
 * D8); « Ranger » has its own draft (`sheet/useFilingDraft`). It is read anew when the sheet opens, then
 * followed; each change starts from what is on the screen, and is written at once through the queue,
 * with or without network (RG-102). Once the sheet is gone, whatever closed it, a message says what the
 * item now is, with « Annuler ».
 */
export function useItemFiling(itemId: string) {
  const writes = useItemWrites();
  const database = useOfflineDatabase();
  const show = useToast();
  const { value: read, unavailable } = useOpenedItem(itemId);
  const entry = read?.entry ?? null;
  const tree = read?.tree ?? [];
  const types = read?.types ?? [];
  const readAt = read?.readAt ?? 0;

  const filing = useChoice<Filing>(
    entry === null ? null : { value: openFiling(entry), readAt },
    (choice, now) => {
      const chosen = carriedOver(choice.value, { before: choice.before, now, tree });
      // In the order they were checked, which the server does not keep.
      return sameFiling(chosen, now) ? chosen : now;
    },
  );
  /** Null, without any type, is a value of its own. */
  const type = useChoice<{ key: string | null }>(
    entry === null ? null : { value: { key: entry.item.content_type }, readAt },
    (_, now) => now,
  );
  const now =
    filing.value === null || type.value === null
      ? null
      : { filing: filing.value, contentType: type.value.key };

  /** A change; false when the iPhone could not keep it, which is told. */
  const told = async (chosen: Promise<boolean>): Promise<boolean> => {
    const done = await chosen;
    if (!done) {
      notKept();
    }
    return done;
  };
  const file = (next: Filing) => told(filing.choose(next, () => writes.setFiling(itemId, next)));
  const giveType = (key: string) =>
    told(type.choose({ key }, () => writes.setContentType(itemId, key)));

  /** « Annuler »: what changed goes back to what it was, but a first type, which stays. */
  const undo = async (
    before: { filing: Filing | null; type: { key: string | null } | null },
    named: string,
  ) => {
    const left: string[] = [];
    if (before.filing !== null) {
      const db = await database();
      if (db !== null && !isHeld(before.filing, await listCategories(db))) {
        left.push(filingTexts.notUndone);
      } else {
        await writes.setFiling(itemId, before.filing);
      }
    }
    if (before.type !== null) {
      if (before.type.key === null) {
        left.push(typeStays(named));
      } else {
        await writes.setContentType(itemId, before.type.key);
      }
    }
    // One message at a time: what did not come back is said in one.
    if (left.length > 0) {
      show({ text: left.join(' ') });
    }
  };

  const say = () => {
    if (now === null) {
      return;
    }
    // An item that left where the last gesture put it was changed from elsewhere, or that gesture
    // refused: nothing is said of it, so that « Annuler » does not undo what was not done here.
    const filedHere = filing.choice;
    const isFiled =
      filedHere !== null &&
      sameFiling(filedHere.value, now.filing) &&
      !sameFiling(filedHere.before, now.filing);
    const typedHere = type.choice;
    const isTyped =
      typedHere !== null &&
      typedHere.value.key === now.contentType &&
      typedHere.before.key !== now.contentType;
    const named = oneLine(
      types.find(({ key }) => key === now.contentType)?.name ?? now.contentType ?? '',
    );
    const text = [
      isFiled && filedText(nameOf(now.filing.main, tree)),
      isTyped && typeText(named),
    ].filter((part) => part !== false);
    if (text.length > 0) {
      const before = {
        filing: isFiled ? filedHere.before : null,
        type: isTyped ? typedHere.before : null,
      };
      const undoable = before.filing !== null || before.type?.key !== null;
      show({
        text: text.join(' '),
        undo: undoable ? () => void undo(before, named).catch(notKept) : undefined,
      });
    }
  };
  const leaving = useRef(say);
  useEffect(() => {
    leaving.current = say;
  });
  // A sheet covers the message: it is shown once the sheet is gone.
  useEffect(() => () => leaving.current(), []);

  return {
    /** What the item is now; null until it is read, or when the copy does not hold it. */
    now,
    tree,
    types,
    /** It has a fiche, which keeps its form whatever its type (RG-63). */
    hasFiche: entry?.item.fiche !== undefined && entry.item.fiche !== null,
    gone: read !== undefined && entry === null,
    unavailable,
    file,
    giveType,
  };
}

function nameOf(id: number | null, tree: CategoryNode[]): string | null {
  const found = id === null ? null : findInTree(tree, id);
  return found === null ? null : oneLine(found.category.name);
}
