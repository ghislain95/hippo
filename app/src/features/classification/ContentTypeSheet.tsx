import { View } from 'react-native';

import { listContentTypes } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { correctTexts } from './correctTexts';
import { oneLine } from './names';

type Props = {
  /** The type chosen; null when the item has none. */
  selected: string | null;
  onChoose: (key: string) => void;
};

/**
 * The type choice of the Corriger sheet (F2): every type of the copy, « Proposé » on a proposal.
 * A step of the sheet: it edits the draft, never writes.
 */
export function ContentTypeSheet({ selected, onChoose }: Props) {
  const theme = useTheme();
  const types = useCopyQuery(['correct', 'types'], listContentTypes);
  if (types.value === undefined) {
    return null;
  }
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View
        testID="type-choices"
        style={{ borderRadius: theme.radius.control, overflow: 'hidden' }}
      >
        {types.value.map((type) => (
          <ChoiceRow
            key={type.key}
            label={oneLine(type.name)}
            count={type.item_count}
            selected={selected === type.key}
            badge={type.status === 'proposed' ? correctTexts.proposedType : undefined}
            onPress={() => onChoose(type.key)}
          />
        ))}
      </View>
      <ThemedText size="caption" color="textMuted">
        {correctTexts.correctionKept}
      </ThemedText>
    </View>
  );
}
