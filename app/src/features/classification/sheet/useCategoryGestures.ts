import { AccessibilityInfo } from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';

import { findInTree } from '../categoryChanges';
import { tell } from '../dialogs';
import { categoriesOf, isFull, makeMain, moveTo, toggle } from '../filing';
import { filingTexts, TOO_MANY } from '../filingTexts';
import { oneLine } from '../names';
import { rowLabel } from '../tree/labels';

type Props = {
  tree: CategoryNode[];
  /** The categories of the draft. */
  filing: Filing;
  onChange: (filing: Filing) => void;
  /** The category touched then has VoiceOver's focus, which reads it (`useShownRow`). */
  focuses: boolean;
};

/** What a touch does to the categories of the draft (filing-sheet design D3). */
export function useCategoryGestures({ tree, filing, onChange, focuses }: Props) {
  const change = (id: number, next: Filing) => {
    onChange(next);
    // VoiceOver reads the row touched, not another one that became the main one.
    if (next.main !== filing.main && !(focuses && next.main === id)) {
      const now = next.main === null ? null : findInTree(tree, next.main);
      AccessibilityInfo.announceForAccessibility(
        now === null
          ? filingTexts.unsorted
          : rowLabel([oneLine(now.category.name), filingTexts.mainLabel]),
      );
    }
  };
  return {
    /** Its name: the item goes there. */
    move: (id: number) => change(id, moveTo(filing, id)),
    /** Its box: one more, or one less; false when the server would refuse one more. */
    check: (id: number): boolean => {
      if (!categoriesOf(filing).includes(id) && isFull(filing)) {
        tell(TOO_MANY);
        return false;
      }
      change(id, toggle(filing, id));
      return true;
    },
    makeMain: (id: number) => change(id, makeMain(filing, id)),
  };
}
