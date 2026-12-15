import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { formatOf, type Photo } from './captureForm';
import { CaptureNoteField } from './CaptureNoteField';
import { captureTexts, imageCaption } from './texts';

type Props = {
  photo: Photo;
  choosing: boolean;
  onChoose: () => void;
  /** Why the photo cannot be saved. */
  photoError: string | null;
  note: string;
  onChangeNote: (note: string) => void;
  noteError: string | null;
  /** The capture is being kept. */
  disabled: boolean;
};

/** « Image » (C3, C4): a photo of the library, chosen in the iOS picker, and its capture note. */
export function ImageForm({
  photo,
  choosing,
  onChoose,
  photoError,
  note,
  onChangeNote,
  noteError,
  disabled,
}: Props) {
  const theme = useTheme();
  return (
    <>
      <FormSection>
        <View style={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}>
          {choosing ? (
            <View
              style={[styles.choosing, { gap: theme.spacing.sm, minHeight: theme.sizes.target }]}
            >
              <ActivityIndicator accessible={false} color={theme.colors.textMuted} />
              <ThemedText size="callout" color="textMuted" style={styles.choosingText}>
                {captureTexts.choosing}
              </ThemedText>
            </View>
          ) : photo.kind === 'chosen' ? (
            <ChosenPhoto photo={photo} error={photoError} onChoose={onChoose} disabled={disabled} />
          ) : (
            <>
              {photoError === null ? null : (
                <ThemedText size="callout" color="danger">
                  {photoError}
                </ThemedText>
              )}
              <Button
                label={captureTexts.choosePhoto}
                kind="secondary"
                disabled={disabled}
                onPress={onChoose}
              />
            </>
          )}
        </View>
      </FormSection>
      <CaptureNoteField
        value={note}
        onChangeText={onChangeNote}
        placeholder={captureTexts.imageNotePlaceholder}
        error={noteError}
        disabled={disabled}
      />
    </>
  );
}

type ChosenProps = {
  photo: Extract<Photo, { kind: 'chosen' }>;
  error: string | null;
  onChoose: () => void;
  disabled: boolean;
};

/** The photo chosen: its thumbnail, its format and size, then what makes it fit or not. */
function ChosenPhoto({ photo, error, onChoose, disabled }: ChosenProps) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  const format = formatOf(photo.extension);
  const side = theme.sizes.target * 2;
  return (
    <View style={[stacked ? undefined : styles.row, { gap: theme.spacing.md }]}>
      {/* Decorative: the caption tells what was chosen. */}
      <Image
        source={{ uri: photo.uri }}
        accessible={false}
        resizeMode="cover"
        style={{
          width: side,
          height: side,
          borderRadius: theme.radius.control,
          backgroundColor: theme.colors.background,
        }}
      />
      <View style={stacked ? undefined : styles.caption}>
        {format === null ? null : (
          <ThemedText weight="semibold">{imageCaption(format, photo.size)}</ThemedText>
        )}
        <ThemedText
          size="callout"
          color={error === null ? 'textMuted' : 'danger'}
          weight={error === null ? 'regular' : 'semibold'}
        >
          {error ?? captureTexts.original}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onChoose}
          style={({ pressed }) => [
            styles.another,
            { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <ThemedText size="callout" color={disabled ? 'textMuted' : 'accent'}>
            {captureTexts.chooseAnother}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  caption: {
    flex: 1,
  },
  choosing: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  choosingText: {
    flexShrink: 1,
  },
  another: {
    justifyContent: 'center',
  },
});
