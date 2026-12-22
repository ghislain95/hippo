import { AccessibilityInfo, View } from 'react-native';

import { flattenTree, type CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { findInTree } from './categoryChanges';
import { tell } from './dialogs';
import { categoriesOf, isFull, makeMain, toggle } from './filing';
import { filingTexts, TOO_MANY } from './filingTexts';
import { oneLine } from './names';
import { CategoryTree } from './tree/CategoryTree';
import { FilingRow } from './tree/FilingRow';
import { rowLabel } from './tree/labels';
import { shownRows } from './tree/shownRows';
import { categoryKey, useUnfolded } from './tree/useUnfolded';

type Props = {
  tree: CategoryNode[];
  /** The categories of the item. */
  filing: Filing;
  onChange: (filing: Filing) => void;
  footnote?: string;
};

/** The categories above each one checked: what is unfolded when the sheet opens. */
function aboveChecked(tree: CategoryNode[], filing: Filing): number[] {
  const checked = new Set(categoriesOf(filing));
  return flattenTree(tree)
    .filter(({ category }) => checked.has(category.id))
    .flatMap(({ parents }) => parents.map(({ id }) => id));
}

/**
 * The categories of an item, checked in the tree of the library (RG-50, secondary-categories design
 * D8): in « Ranger », which writes each change, and in « Corriger », which keeps them until « OK ».
 * What it unfolds is its own: checking one unfolds nothing, and the shelves do not move.
 */
export function FilingTree({ tree, filing, onChange, footnote }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { unfolded, toggle: unfold } = useUnfolded(() => aboveChecked(tree, filing));
  const { main, others } = filing;

  const change = (next: Filing) => {
    onChange(next);
    // VoiceOver reads the box touched, not another one that became the main one.
    if (next.main !== main) {
      const now = next.main === null ? null : findInTree(tree, next.main);
      AccessibilityInfo.announceForAccessibility(
        now === null
          ? filingTexts.unsorted
          : rowLabel([oneLine(now.category.name), filingTexts.mainLabel]),
      );
    }
  };
  const check = (id: number, checked: boolean) => {
    if (!checked && isFull(filing)) {
      tell(TOO_MANY);
    } else {
      change(toggle(filing, id));
    }
  };

  if (tree.length === 0) {
    return <ThemedText color="textMuted">{filingTexts.noCategory}</ThemedText>;
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FormSection footnote={footnote}>
        <CategoryTree rows={shownRows(tree, unfolded)} reducedMotion={reducedMotion}>
          {(row, { id, display_color: colour }, place) => {
            const checked = id === main || others.includes(id);
            return (
              <FilingRow
                {...row}
                place={place}
                colour={colour}
                checked={checked}
                main={id === main}
                onCheck={() => check(id, checked)}
                onToggle={() => unfold(categoryKey(id))}
                onMakeMain={() => change(makeMain(filing, id))}
              />
            );
          }}
        </CategoryTree>
      </FormSection>
      {/* Under the tree: nothing that is touched moves when it appears. */}
      {main === null ? (
        <ThemedText size="callout" style={{ marginHorizontal: theme.spacing.lg }}>
          {filingTexts.unsorted}
        </ThemedText>
      ) : null}
    </View>
  );
}
