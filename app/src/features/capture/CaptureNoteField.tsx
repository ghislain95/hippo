import { StyleSheet, View } from 'react-native';

import { TextArea } from '@/ui/TextArea';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { captureTexts } from './texts';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Said under the card this field ends. */
  error: string | null;
  disabled: boolean;
};

/**
 * « Note (facultative) », the capture note of a link or an image (RG-03): the end of the card of
 * what it is about, under a hairline.
 */
export function CaptureNoteField({ value, onChangeText, placeholder, error, disabled }: Props) {
  const theme = useTheme();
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
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
