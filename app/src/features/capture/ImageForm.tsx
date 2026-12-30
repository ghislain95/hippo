import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { FormSection } from '@/ui/FormSection';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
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
  /** Whether the starters of the capture note are offered. */
  starters: boolean;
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
  starters,
  disabled,
}: Props) {
  const theme = useTheme();
  return (
    <FormSection error={noteError}>
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}>
        {/* One at a time: the one that comes unfolds as the one before folds. */}
        <FoldRows gap={theme.spacing.sm}>
          {choosing ? (
            <View
              key="choosing"
              style={[styles.choosing, { gap: theme.spacing.sm, minHeight: theme.sizes.target }]}
            >
              <ActivityIndicator accessible={false} color={theme.colors.textMuted} />
              <ThemedText size="callout" color="textMuted" style={styles.choosingText}>
                {captureTexts.choosing}
              </ThemedText>
            </View>
          ) : photo.kind === 'chosen' ? (
            <ChosenPhoto
              key="chosen"
              photo={photo}
              error={photoError}
              onChoose={onChoose}
              disabled={disabled}
            />
          ) : (
            <View key="none" style={{ gap: theme.spacing.sm }}>
              <Fold open={photoError !== null} gap={theme.spacing.sm}>
                {photoError === null ? null : (
                  <ThemedText size="callout" color="danger">
                    {photoError}
                  </ThemedText>
                )}
              </Fold>
              <Button
                label={captureTexts.choosePhoto}
                kind="secondary"
                disabled={disabled}
                onPress={onChoose}
              />
            </View>
          )}
        </FoldRows>
      </View>
      <CaptureNoteField
        value={note}
        onChangeText={onChangeNote}
        placeholder={
          starters ? captureTexts.imageNotePlaceholder : captureTexts.privateImageNotePlaceholder
        }
        error={noteError}
        starters={starters}
        disabled={disabled}
      />
    </FormSection>
  );
}

type ChosenProps = {
  photo: Extract<Photo, { kind: 'chosen' }>;
  error: string | null;
  onChoose: () => void;
  disabled: boolean;
};

/**
 * The photo chosen, whole: a wrong choice is seen before « Enregistrer ». Under it its format and its
 * size, then what makes it fit or not.
 */
function ChosenPhoto({ photo, error, onChoose, disabled }: ChosenProps) {
  const theme = useTheme();
  const format = formatOf(photo.extension);
  return (
    <View style={{ gap: theme.spacing.md }}>
      {/* Decorative: the caption tells what was chosen. */}
      <Image
        testID="photo-preview"
        source={{ uri: photo.uri }}
        accessible={false}
        accessibilityElementsHidden
        resizeMode="contain"
        style={{
          width: '100%',
          height: theme.sizes.photoPreview,
          borderRadius: theme.radius.control,
          backgroundColor: theme.colors.background,
        }}
      />
      <View>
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
