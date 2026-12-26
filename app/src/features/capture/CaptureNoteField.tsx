import { useEffect, useRef } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { Chip } from '@/ui/Chip';
import { TextArea } from '@/ui/TextArea';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { STARTERS, starterAdded, starterLabel, type Starter } from './starters';
import { captureTexts } from './texts';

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
  const field = useRef<TextInputInstance>(null);
  /** The note a starter has just made, until it is drawn: its cursor is placed then. */
  const begun = useRef<string | null>(null);
  useEffect(() => {
    if (begun.current === value) {
      field.current?.focus();
      // Last: iOS keeps the cursor where it was, which may be in the middle of the note.
      field.current?.setSelection(value.length, value.length);
    }
    begun.current = null;
  }, [value]);

  const begin = (starter: Starter) => {
    const note = starterAdded(value, starter);
    begun.current = note;
    onChangeText(note);
  };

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
      {starters ? (
        <View
          style={[
            styles.starters,
            {
              columnGap: theme.spacing.sm,
              paddingBottom: theme.spacing.sm,
              paddingHorizontal: theme.spacing.lg,
            },
          ]}
        >
          {STARTERS.map((starter) => (
            <Chip
              key={starter}
              label={starterLabel(starter)}
              hint={captureTexts.starterHint}
              disabled={disabled}
              onPress={() => begin(starter)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  starters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
