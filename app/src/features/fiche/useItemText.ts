import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import type { components } from '@/api/schema.gen';
import { tell } from '@/features/classification/dialogs';
import { NOT_KEPT } from '@/features/classification/filingTexts';
import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { useOpenedItem } from '@/features/offline/useOpenedItem';

import { textSheetTexts } from './texts';

type Item = components['schemas']['Item'];

type Options = {
  /** The text of the item this sheet changes; null without one. */
  textOf: (item: Item) => string | null;
  /**
   * Writes the text to the queue, `from` being the one the sheet started from. What it answers is
   * called once the sheet has closed.
   */
  keep: (change: { text: string; from: string }) => Promise<(() => void) | void>;
};

export type ItemText = {
  /** The item with its pending writes, followed; null until it is read, and once it is gone. */
  item: Item | null;
  /** The copy cannot be read. */
  unavailable: boolean;
  /** The item was deleted meanwhile, or the copy never had it. */
  gone: boolean;
  /** The text is there to be changed. */
  ready: boolean;
  text: string;
  setText: (text: string) => void;
  dirty: boolean;
  keeping: boolean;
  save: () => void;
  cancel: () => void;
};

/**
 * A text of an item changed in a sheet of its own (F4): the text as it stands with the pending
 * writes, « Enregistrer » written to the queue, with or without network (RG-102). Closing with
 * changes asks first; the text is never edited by a sync meanwhile. Nothing changes while it is being
 * kept; a text the iPhone could not keep is said, and stays in the sheet, as does that of an item
 * deleted meanwhile.
 */
export function useItemText(itemId: string, { textOf, keep }: Options): ItemText {
  const router = useRouter();
  const close = useCloseSheet();
  const { value: opened, unavailable } = useOpenedItem(itemId);
  const [initial, setInitial] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [keeping, setKeeping] = useState(false);
  /** A text could not be kept: the queue may hold it all the same, the first one is to write too. */
  const [failed, setFailed] = useState(false);
  // Not the state above: a second press may come before the next drawing, and offer a second analysis.
  const saving = useRef(false);
  const item = opened?.entry?.item ?? null;

  // The text is taken once, as the last write left it: a sync does not reset it.
  if (initial === null && item !== null) {
    const stored = textOf(item) ?? '';
    setInitial(stored);
    setText(stored);
  }
  const dirty = initial !== null && (failed || text !== initial);

  const save = () => {
    if (saving.current) {
      return;
    }
    if (initial === null || !dirty) {
      close();
      return;
    }
    saving.current = true;
    setKeeping(true);
    keep({ text, from: initial }).then(
      (then) => {
        // Covered by another screen, the sheet stays: it starts again from this text.
        saving.current = false;
        setKeeping(false);
        setFailed(false);
        setInitial(text);
        close();
        then?.();
      },
      () => {
        saving.current = false;
        setKeeping(false);
        setFailed(true);
        tell(NOT_KEPT);
      },
    );
  };
  const cancel = () => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert(textSheetTexts.discard, undefined, [
      { text: textSheetTexts.keep, style: 'cancel' },
      { text: textSheetTexts.abandon, style: 'destructive', onPress: () => router.back() },
    ]);
  };

  return {
    item,
    unavailable,
    gone: opened !== undefined && opened.entry === null,
    ready: initial !== null,
    text,
    setText,
    dirty,
    keeping,
    save,
    cancel,
  };
}
