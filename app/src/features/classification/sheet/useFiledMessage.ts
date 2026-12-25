import { useCallback, useEffect, useRef } from 'react';

import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { listCategories } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOfflineDatabase } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

import { findInTree } from '../categoryChanges';
import { tell } from '../dialogs';
import { isHeld, sameFiling } from '../filing';
import {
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

type Written = {
  /** What the item was when the sheet opened. */
  before: Draft;
  /** What it is, with what was kept. */
  after: Draft;
  /** To name them. */
  tree: CategoryNode[];
  types: readonly components['schemas']['ContentType'][];
};

/**
 * What « Ranger » says of an item it wrote, with « Annuler » (filing-sheet design D2): once the sheet is
 * gone, whatever closed it, since it covers the message. Called after each write; the last one is said,
 * from what the item was before the first.
 */
export function useFiledMessage(itemId: string): (written: Written) => void {
  const writes = useItemWrites();
  const database = useOfflineDatabase();
  const show = useToast();
  const last = useRef<Written | null>(null);
  const leaving = useRef<() => void>(undefined);
  /** Pulled down while the button was writing. */
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      leaving.current?.();
    };
  }, []);

  return useCallback(
    (written) => {
      const { before } = last.current ?? written;
      last.current = { ...written, before };
      const { after, tree, types } = written;
      const isFiled = !sameFiling(before.filing, after.filing);
      const isTyped = before.contentType !== after.contentType;
      const isTagged = !sameTags(before.tags, after.tags);
      const { main } = after.filing;
      const category = main === null ? null : oneLine(findInTree(tree, main)?.category.name ?? '');
      const type = oneLine(
        types.find(({ key }) => key === after.contentType)?.name ?? after.contentType ?? '',
      );

      const undo = async () => {
        // One message at a time: what does not come back is said in one.
        const left: string[] = [];
        const back: Promise<unknown>[] = [];
        const db = isFiled ? await database() : null;
        if (isFiled) {
          if (db !== null && !isHeld(before.filing, await listCategories(db))) {
            left.push(filingTexts.notUndone);
          } else {
            back.push(writes.setFiling(itemId, before.filing));
          }
        }
        if (isTyped) {
          // The server clears no type: a first one stays.
          if (before.contentType === null) {
            left.push(typeStays(type));
          } else {
            back.push(writes.setContentType(itemId, before.contentType));
          }
        }
        if (isTagged) {
          back.push(writes.setTags(itemId, [...before.tags]));
        }
        await Promise.all(back);
        if (left.length > 0) {
          show({ text: left.join(' ') });
        }
      };

      const said = [
        isFiled && filedText(category),
        isTyped && typeText(type),
        isTagged && TAGS_CHANGED,
      ].filter((part) => part !== false);
      const undoable = isFiled || isTagged || before.contentType !== null;
      leaving.current = () => {
        if (said.length > 0) {
          show({
            text: said.join(' '),
            undoAfter: UNDO_AFTER_MS,
            undo: undoable ? () => void undo().catch(() => tell(NOT_KEPT)) : undefined,
          });
        }
      };
      if (gone.current) {
        leaving.current();
      }
    },
    [database, itemId, show, writes],
  );
}
