import { AccessibilityInfo } from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';

import { findInTree } from '../categoryChanges';
import { tell } from '../dialogs';
import { categoriesOf, isFull, makeMain, moveTo, toggle } from '../filing';
import { filingTexts, takenOut, TOO_MANY } from '../filingTexts';
import { oneLine } from '../names';
import { rowLabel } from '../tree/labels';

type Props = {
  tree: CategoryNode[];
  /** The categories of the draft. */
  filing: Filing;
  onChange: (filing: Filing) => void;
  /** The category touched then has VoiceOver's focus, which reads it (`useShownRow`): it is not said twice. */
  focuses: boolean;
};

/** What a touch does to the categories of the draft (filing-sheet design D3). */
export function useCategoryGestures({ tree, filing, onChange, focuses }: Props) {
  const change = (id: number, next: Filing, among?: CategoryNode[]) => {
    onChange(next);
    // VoiceOver reads the row touched, not another one that became the main one. One just created was
    // touched nowhere here: it is always said.
    const isRead = focuses && among === undefined && next.main === id;
    if (next.main !== filing.main && !isRead) {
      const now = next.main === null ? null : findInTree(among ?? tree, next.main);
      if (next.main === null) {
        AccessibilityInfo.announceForAccessibility(filingTexts.unsorted);
      } else if (now !== null) {
        AccessibilityInfo.announceForAccessibility(
          rowLabel([oneLine(now.category.name), filingTexts.mainLabel]),
        );
      }
    }
  };
  return {
    /** Its name: the item goes there. `among`: the tree that holds one just created. */
    move: (id: number, among?: CategoryNode[]) => change(id, moveTo(filing, id), among),
    /** Its plus, or its check: one more, or one less; false when the server would refuse one more. */
    check: (id: number): boolean => {
      if (!categoriesOf(filing).includes(id) && isFull(filing)) {
        tell(TOO_MANY);
        return false;
      }
      change(id, toggle(filing, id));
      return true;
    },
    /** The cross of its chip, which is gone then: VoiceOver is told, or of the new main one. */
    takeOut: (id: number) => {
      const found = findInTree(tree, id);
      if (id !== filing.main && found !== null) {
        AccessibilityInfo.announceForAccessibility(takenOut(oneLine(found.category.name)));
      }
      change(id, toggle(filing, id));
    },
    makeMain: (id: number) => change(id, makeMain(filing, id)),
  };
}
