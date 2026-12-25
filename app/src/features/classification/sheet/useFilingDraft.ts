import { useRef, useState } from 'react';

import type { Filing } from '@/features/offline/itemCategories';
import type { FicheEntry } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOpenedItem } from '@/features/offline/useOpenedItem';

import { tell } from '../dialogs';
import { carriedOver, openFiling, sameFiling } from '../filing';
import { NOT_KEPT } from '../filingTexts';
import { sameTags } from '../tagChoice';
import { useCloseSheet } from '../useCloseSheet';
import { useFiledMessage } from './useFiledMessage';

/** What the sheet shows until its button is pressed: the categories, the type, the tags by name. */
export type Draft = { filing: Filing; contentType: string | null; tags: readonly string[] };

function draftOf(entry: FicheEntry): Draft {
  return {
    filing: openFiling(entry),
    contentType: entry.item.content_type,
    tags: entry.tags.map((tag) => tag.name),
  };
}

/**
 * How long the button writes before the sheet shows it. The usual write is over sooner: shown at once,
 * each filing would end on a sheet that turns grey.
 */
const SHOWN_AFTER_MS = 300;

const isKept = ({ status }: PromiseSettledResult<unknown>) => status === 'fulfilled';

/**
 * The draft of « Ranger » (filing-sheet design D2). The item is followed until something is changed; a
 * sync then does not reset the draft, only a category that left the copy leaves it. `save` writes each
 * kind that changed, alone, through the queue, with or without network (RG-102), then closes the sheet;
 * it stays open for what the iPhone could not keep, and pressed again writes that alone. While it
 * writes, nothing is chosen: that would be neither written nor said.
 */
export function useFilingDraft(itemId: string) {
  const writes = useItemWrites();
  const close = useCloseSheet();
  const written = useFiledMessage(itemId);
  const { value: read, unavailable } = useOpenedItem(itemId);
  const [changed, setChanged] = useState<{ opened: Draft; draft: Draft } | null>(null);
  const writing = useRef(false);
  const [inactive, setInactive] = useState(false);

  const entry = read?.entry ?? null;
  const tree = read?.tree ?? [];
  const types = read?.types ?? [];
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

  const save = async () => {
    if (opened === null || draft === null || writing.current) {
      return;
    }
    writing.current = true;
    const showing = setTimeout(() => setInactive(true), SHOWN_AFTER_MS);
    // Asked together: each is in the queue even if the copy is slow to show the one before.
    const [filing, contentType, tags] = await Promise.allSettled([
      sameFiling(draft.filing, opened.filing) ? null : writes.setFiling(itemId, draft.filing),
      draft.contentType === null || draft.contentType === opened.contentType
        ? null
        : writes.setContentType(itemId, draft.contentType),
      sameTags(draft.tags, opened.tags) ? null : writes.setTags(itemId, [...draft.tags]),
    ]);
    clearTimeout(showing);
    // What is in the queue is what the item is now.
    const after: Draft = {
      filing: isKept(filing) ? draft.filing : opened.filing,
      contentType: isKept(contentType) ? draft.contentType : opened.contentType,
      tags: isKept(tags) ? draft.tags : opened.tags,
    };
    written({ before: opened, after, tree, types });
    if ([filing, contentType, tags].every(isKept)) {
      close();
      return;
    }
    setChanged({ opened: after, draft });
    writing.current = false;
    setInactive(false);
    tell(NOT_KEPT);
  };

  return {
    /** What the item was when the sheet opened, but what was written since; null as `draft`. */
    opened,
    /** Null until the item is read, or when the copy does not hold it. */
    draft,
    tree,
    types,
    /** It has a fiche, which keeps its form whatever its type (RG-63). */
    hasFiche: entry?.item.fiche !== undefined && entry.item.fiche !== null,
    gone: read !== undefined && entry === null,
    unavailable,
    /** While the button writes, from its touch until the sheet has left. */
    isWriting: () => writing.current,
    /** The same, once it lasts: what chooses and what writes is shown inactive. */
    inactive,
    change,
    save,
  };
}
