import { View } from 'react-native';

import { countItems, listCategories } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { CategoryDot } from '@/ui/CategoryDot';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { correctTexts } from './correctTexts';
import { oneLine } from './names';

type Props = {
  /** The category chosen; null for À trier. */
  selected: number | null;
  onChoose: (categoryId: number | null) => void;
};

/**
 * The category choice of the Corriger sheet (F2, RG-13, RG-73): « À trier » first, then the tree
 * with its dots, counts and « Proposée ». A step of the sheet: it edits the draft, never writes.
 */
export function CategorySheet({ selected, onChoose }: Props) {
  const theme = useTheme();
  const copy = useCopyQuery(['correct', 'categories'], async (db) => ({
    tree: await listCategories(db),
    unsorted: await countItems(db, { unsorted: true }),
  }));
  if (copy.value === undefined) {
    return null;
  }
  const { tree, unsorted } = copy.value;
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View
        testID="category-choices"
        style={{ borderRadius: theme.radius.control, overflow: 'hidden' }}
      >
        <ChoiceRow
          label={correctTexts.unsorted}
          count={unsorted}
          selected={selected === null}
          onPress={() => onChoose(null)}
        />
        {tree.map((root) => (
          <View key={root.id}>
            <ChoiceRow
              label={oneLine(root.name)}
              count={root.item_count}
              selected={selected === root.id}
              leading={<CategoryDot colour={root.display_color} />}
              badge={root.status === 'proposed' ? correctTexts.proposedCategory : undefined}
              onPress={() => onChoose(root.id)}
            />
            {root.subcategories.map((sub) => (
              <ChoiceRow
                key={sub.id}
                label={oneLine(sub.name)}
                count={sub.item_count}
                selected={selected === sub.id}
                nested
                leading={<CategoryDot colour={sub.display_color} />}
                badge={sub.status === 'proposed' ? correctTexts.proposedCategory : undefined}
                onPress={() => onChoose(sub.id)}
              />
            ))}
          </View>
        ))}
      </View>
      <ThemedText size="caption" color="textMuted">
        {correctTexts.correctionKept}
      </ThemedText>
    </View>
  );
}
