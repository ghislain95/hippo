import { useCallback, useEffect, useRef } from 'react';

import { listCategories } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOfflineDatabase } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

import { findInTree } from '../categoryChanges';
import { leftEmpty, type Created, type Library } from '../creation';
import { tell } from '../dialogs';
import { announceFiled } from '../filedEvents';
import { isHeld, sameFiling } from '../filing';
import {
  existsNow,
  filedText,
  filingTexts,
  NOT_KEPT,
  TAGS_CHANGED,
  typeStays,
  typeText,
} from '../filingTexts';
import { oneLine } from '../names';
import { sameTags } from '../tagChoice';
import type { Draft } from './useFilingDraft';

/** As under the cards of « À lire »: the second of a double touch on the button would undo it. */
const UNDO_AFTER_MS = 400;

/** What the item was when the sheet opened, and what it is, with what was kept. */
type Written = { before: Draft; after: Draft };

/** An item given nothing. */
const UNTOUCHED = { filing: { main: null, others: [] }, contentType: null };

/**
 * What « Ranger » says once the sheet is gone, whatever closed it, since it covers the message
 * (filing-sheet design D2): what the item is now, with « Annuler », then what was created and that it is
 * not given. Answers what to call before each write of the item and after it, which tells whether the
 * sheet was gone by then (`late`); the last one is said, from what the item was before the first.
 */
export function useFiledMessage(
  itemId: string,
  library: Library & { created: Created },
): { begins: () => void; ends: (written: Written) => { late: boolean } } {
  const writes = useItemWrites();
  const database = useOfflineDatabase();
  const show = useToast();
  const last = useRef<Written | null>(null);
  /** The item is being written: what is said waits for it, even once the sheet is pulled down. */
  const isFiling = useRef(false);
  const gone = useRef(false);

  const say = () => {
    const { created, tree, types } = library;
    const empty = leftEmpty(created, last.current?.after ?? UNTOUCHED, library).map(existsNow);
    if (last.current === null) {
      if (empty.length > 0) {
        show({ text: empty.join(' ') });
      }
      return;
    }
    const { before, after } = last.current;
    const isFiled = !sameFiling(before.filing, after.filing);
    const isTyped = before.contentType !== after.contentType;
    const isTagged = !sameTags(before.tags, after.tags);
    const { main } = after.filing;
    const category = main === null ? null : oneLine(findInTree(tree, main)?.category.name ?? '');
    const type = oneLine(
      types.find(({ key }) => key === after.contentType)?.name ?? after.contentType ?? '',
    );

    const undo = async () => {
      // Before it is written: a card of the review comes back from where it went.
      announceFiled({ kind: 'unfiled', itemId });
      // One message at a time: what does not come back is said in one.
      const left: string[] = [];
      const back: Promise<unknown>[] = [];
      const now = { ...after };
      const db = isFiled ? await database() : null;
      if (isFiled) {
        if (db !== null && !isHeld(before.filing, await listCategories(db))) {
          left.push(filingTexts.notUndone);
        } else {
          back.push(writes.setFiling(itemId, before.filing));
          now.filing = before.filing;
        }
      }
      if (isTyped) {
        // The server clears no type: a first one stays.
        if (before.contentType === null) {
          left.push(typeStays(type));
        } else {
          back.push(writes.setContentType(itemId, before.contentType));
          now.contentType = before.contentType;
        }
      }
      if (isTagged) {
        back.push(writes.setTags(itemId, [...before.tags]));
      }
      await Promise.all(back);
      // What was created is not undone: it has just lost its only item.
      const emptied = leftEmpty(created, now, library).map(existsNow);
      left.push(...emptied.filter((text) => !empty.includes(text)));
      if (left.length > 0) {
        show({ text: left.join(' ') });
      }
    };

    const said = [
      isFiled && filedText(category),
      isTyped && typeText(type),
      isTagged && TAGS_CHANGED,
    ].filter((part) => part !== false);
    const undoable = said.length > 0 && (isFiled || isTagged || before.contentType !== null);
    if (said.length + empty.length > 0) {
      show({
        text: [...said, ...empty].join(' '),
        undoAfter: UNDO_AFTER_MS,
        undo: undoable ? () => void undo().catch(() => tell(NOT_KEPT)) : undefined,
      });
    }
  };

  const leaving = useRef(say);
  useEffect(() => {
    leaving.current = say;
  });
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (!isFiling.current) {
        leaving.current();
      }
    };
  }, []);

  return {
    begins: useCallback(() => {
      isFiling.current = true;
    }, []),
    ends: useCallback((written) => {
      isFiling.current = false;
      last.current = { ...written, before: last.current?.before ?? written.before };
      if (gone.current) {
        leaving.current();
      }
      return { late: gone.current };
    }, []),
  };
}
