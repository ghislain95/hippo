import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { filingTexts } from '../filingTexts';
import { oneLine } from '../names';

type Props = {
  types: readonly components['schemas']['ContentType'][];
  /** The type of the draft; null when it has none. */
  selected: string | null;
  onChoose: (key: string) => void;
  /** Said under them, for an item that has a fiche. */
  footnote?: string;
  /** Nothing is chosen while the sheet writes. */
  disabled: boolean;
};

/** « Type » in « Ranger » (RG-57, RG-73): the types an item can be given, « Proposé » on a proposal. */
export function TypeChoices({ types, selected, onChoose, footnote, disabled }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <FormSection footnote={footnote}>
        <View testID="type-choices">
          {types.map((type) => (
            <ChoiceRow
              key={type.key}
              label={oneLine(type.name)}
              count={type.item_count}
              selected={selected === type.key}
              badge={type.status === 'proposed' ? filingTexts.proposedType : undefined}
              disabled={disabled}
              onPress={() => onChoose(type.key)}
            />
          ))}
        </View>
      </FormSection>
      <ThemedText size="caption" color="textMuted" style={{ marginHorizontal: theme.spacing.lg }}>
        {filingTexts.correctionKept}
      </ThemedText>
    </View>
  );
}
