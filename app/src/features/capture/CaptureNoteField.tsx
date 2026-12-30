import { StyleSheet, View } from 'react-native';

import { Fold } from '@/ui/motion/Fold';
import { TextArea } from '@/ui/TextArea';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { StarterRow } from './StarterRow';
import { captureTexts } from './texts';
import { useStarter } from './useStarter';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Said under the card this field ends. */
  error: string | null;
  disabled: boolean;
  /** Whether its starters are offered: never on a private capture, which no AI reads (RG-12). */
  starters: boolean;
};

/**
 * « Note (facultative) », the capture note of a link or an image (RG-03): the end of the card of
 * what it is about, under a hairline. Its four starters (RG-158) add their words at its end, where
 * the cursor goes: the note stays free.
 */
export function CaptureNoteField({
  value,
  onChangeText,
  placeholder,
  error,
  disabled,
  starters,
}: Props) {
  const theme = useTheme();
  const { field, begin } = useStarter(value, onChangeText);
  return (
    <View style={[styles.field, { borderTopColor: theme.colors.border }]}>
      <ThemedText
        size="caption"
        color="textMuted"
        style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md }}
      >
        {captureTexts.captureNote}
      </ThemedText>
      <TextArea
        label={captureTexts.captureNote}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        error={error}
        rows={[2, 3]}
        disabled={disabled}
        ref={field}
      />
      <Fold
        testID="starters-fold"
        open={starters}
        style={{ paddingBottom: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}
      >
        <StarterRow disabled={disabled} onBegin={begin} />
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
