import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { CategoryNode, CategoryRowOfTree } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Created } from '../creation';
import { categoriesOf } from '../filing';
import { filingTexts, notFound } from '../filingTexts';
import { pathAbove } from '../names';
import { CategoryTree } from '../tree/CategoryTree';
import { ItemCategoryRow } from '../tree/ItemCategoryRow';
import { shownRows } from '../tree/shownRows';
import { categoryKey, type FoldKey } from '../tree/useUnfolded';

type Props = {
  tree: CategoryNode[];
  /** The categories of the draft. */
  filing: Filing;
  /** What the field finds, in its order; null with nothing typed, for the tree. */
  found: CategoryRowOfTree[] | null;
  unfolded: ReadonlySet<FoldKey>;
  onMove: (id: number) => void;
  onCheck: (id: number) => void;
  onMakeMain: (id: number) => void;
  onFold: (key: FoldKey) => void;
  /** The one to bring in sight, and where its row is told. */
  shown: { id: number | null; ref: Ref<ViewInstance> };
  /** Those created in the sheet. */
  created: Created['categories'];
  /** Nothing is chosen while the sheet writes; a branch still unfolds. */
  disabled: boolean;
};

/**
 * « Catégorie » in « Ranger » (filing-sheet design D3, D4): the tree of the library or, with a text in
 * the field, what it finds, one under the other with where each is.
 */
export function CategoryChoices({
  tree,
  filing,
  found,
  unfolded,
  onMove,
  onCheck,
  onMakeMain,
  onFold,
  shown,
  created,
  disabled,
}: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const aside = { marginHorizontal: theme.spacing.lg };

  if (tree.length === 0 || found?.length === 0) {
    return (
      <ThemedText color="textMuted" style={aside}>
        {tree.length === 0 ? filingTexts.noCategory : notFound.category}
      </ThemedText>
    );
  }
  const checked = new Set(categoriesOf(filing));
  // One found shows its own « Proposée », never what a folded one hides.
  const rows = found?.map((row) => ({ ...row, unfolded: true })) ?? shownRows(tree, unfolded);
  const paths = new Map(found?.map(({ category, parents }) => [category.id, pathAbove(parents)]));
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FormSection
        title={found === null ? filingTexts.touches : undefined}
        footnote={found === null ? filingTexts.correctionKept : undefined}
      >
        <CategoryTree rows={rows} reducedMotion={reducedMotion}>
          {(row, { id, display_color: colour }, place) => (
            <ItemCategoryRow
              {...row}
              {...(found === null ? {} : { depth: 0, expanded: undefined, path: paths.get(id) })}
              ref={id === shown.id ? shown.ref : undefined}
              place={place}
              colour={colour}
              checked={checked.has(id)}
              main={id === filing.main}
              onMove={() => onMove(id)}
              onCheck={() => onCheck(id)}
              onMakeMain={() => onMakeMain(id)}
              onFold={() => onFold(categoryKey(id))}
              isNew={created.some((each) => each.id === id)}
              disabled={disabled}
            />
          )}
        </CategoryTree>
      </FormSection>
      {/* Under the tree: nothing that is touched moves when it appears. */}
      {filing.main === null && found === null ? (
        <ThemedText size="callout" style={aside}>
          {filingTexts.unsorted}
        </ThemedText>
      ) : null}
    </View>
  );
}
