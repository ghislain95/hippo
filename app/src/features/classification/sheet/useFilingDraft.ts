import { useState } from 'react';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import type { FicheEntry } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOpenedItem } from '@/features/offline/useOpenedItem';

import { useAwaitedCategories } from '../awaitedCategories';
import { tell } from '../dialogs';
import { announceFiled } from '../filedEvents';
import { carriedOver, openFiling, sameFiling } from '../filing';
import { NOT_KEPT } from '../filingTexts';
import { sameTags } from '../tagChoice';
import { useCloseSheet } from '../useCloseSheet';
import { useFiledMessage } from './useFiledMessage';
import { useLibrary } from './useLibrary';
import type { Writing } from './useWriting';

/** What the sheet shows until its button is pressed: the categories, the type, the tags by name. */
export type Draft = { filing: Filing; contentType: string | null; tags: readonly string[] };

function draftOf(entry: FicheEntry): Draft {
  return {
    filing: openFiling(entry),
    contentType: entry.item.content_type,
    tags: entry.tags.map((tag) => tag.name),
  };
}

const NO_TREE: CategoryNode[] = [];

const isKept = ({ status }: PromiseSettledResult<unknown>) => status === 'fulfilled';

/**
 * The draft of « Ranger » (filing-sheet design D2). The item is followed until something is changed; a
 * sync then does not reset the draft, only a category that left the copy leaves it. `save` writes each
 * kind that changed, alone, through the queue, with or without network (RG-102), then closes the sheet;
 * it stays open for what the iPhone could not keep, and pressed again writes that alone.
 */
export function useFilingDraft(itemId: string, { hold }: Pick<Writing, 'hold'>) {
  const writes = useItemWrites();
  const close = useCloseSheet();
  const { value: read, unavailable } = useOpenedItem(itemId);
  // A category just created stays in the draft: the tree holds it before the copy does.
  // So does one created on the shelves, that no sync has brought.
  const { tree: held } = useAwaitedCategories(read?.tree ?? NO_TREE);
  const library = useLibrary(read === undefined ? undefined : { tree: held, types: read.types });
  const message = useFiledMessage(itemId, library);
  const [changed, setChanged] = useState<{ opened: Draft; draft: Draft } | null>(null);

  const entry = read?.entry ?? null;
  const { tree } = library;
  const now = entry === null ? null : draftOf(entry);
  const kept = (values: Draft): Draft | null =>
    changed === null || now === null
      ? null
      : {
          ...values,
          filing: carriedOver(values.filing, {
            before: changed.opened.filing,
            now: now.filing,
            tree,
          }),
        };
  const opened = changed === null ? now : kept(changed.opened);
  const draft = changed === null ? now : kept(changed.draft);

  const change = (next: Partial<Draft>) => {
    if (opened !== null && draft !== null) {
      setChanged({ opened, draft: { ...draft, ...next } });
    }
  };

  /** Writes `values` over `before`; whether the sheet leaves, everything being kept. */
  const write = async (before: Draft, values: Draft): Promise<boolean> => {
    message.begins();
    const changes = {
      filing: !sameFiling(values.filing, before.filing),
      contentType: values.contentType !== null && values.contentType !== before.contentType,
      tags: !sameTags(values.tags, before.tags),
    };
    // Asked together: each is in the queue even if the copy is slow to show the one before.
    const [filing, contentType, tags] = await Promise.allSettled([
      changes.filing ? writes.setFiling(itemId, values.filing) : null,
      changes.contentType && values.contentType !== null
        ? writes.setContentType(itemId, values.contentType)
        : null,
      changes.tags ? writes.setTags(itemId, [...values.tags]) : null,
    ]);
    // What is in the queue is what the item is now.
    const after: Draft = {
      filing: isKept(filing) ? values.filing : before.filing,
      contentType: isKept(contentType) ? values.contentType : before.contentType,
      tags: isKept(tags) ? values.tags : before.tags,
    };
    const { late } = message.ends({ before, after });
    if ([filing, contentType, tags].every(isKept)) {
      const changed = Object.values(changes).includes(true);
      announceFiled({ kind: 'filed', itemId, late, changed });
      close();
      return true;
    }
    setChanged({ opened: after, draft: values });
    tell(NOT_KEPT);
    return false;
  };

  return {
    /** What the item was when the sheet opened, but what was written since; null as `draft`. */
    opened,
    /** Null until the item is read, or when the copy does not hold it. */
    draft,
    /** The library of the copy with what was created here (`useLibrary`). */
    ...library,
    /** It has a fiche, which keeps its form whatever its type (RG-63). */
    hasFiche: entry?.item.fiche !== undefined && entry.item.fiche !== null,
    gone: read !== undefined && entry === null,
    unavailable,
    change,
    save: () => {
      if (opened !== null && draft !== null) {
        void hold(() => write(opened, draft));
      }
    },
  };
}
