import * as Clipboard from 'expo-clipboard';
import { StyleSheet, TextInput, View } from 'react-native';

import { FormSection } from '@/ui/FormSection';
import { Fold } from '@/ui/motion/Fold';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { CaptureNoteField } from './CaptureNoteField';
import { captureTexts } from './texts';

type Props = {
  url: string;
  onChangeUrl: (url: string) => void;
  urlError: string | null;
  note: string;
  onChangeNote: (note: string) => void;
  noteError: string | null;
  /** Whether the starters of the capture note are offered. */
  starters: boolean;
  /** The capture is being kept. */
  disabled: boolean;
};

/** « Lien » (C1): a URL typed or pasted, and its optional capture note, in one card. */
export function LinkForm({
  url,
  onChangeUrl,
  urlError,
  note,
  onChangeNote,
  noteError,
  starters,
  disabled,
}: Props) {
  const theme = useTheme();
  // At the accessibility sizes, « Coller » goes under the field, which keeps its width.
  const stacked = useAccessibilityTextSize();

  const paste = () => {
    clipboardLink()
      .then((text) => {
        if (text !== '') {
          onChangeUrl(text);
        }
      })
      // iOS gave nothing: the field stays as it is, and nothing is logged (design D12).
      .catch(() => undefined);
  };

  return (
    <FormSection error={noteError}>
      <View style={stacked ? undefined : styles.row}>
        <TextInput
          accessibilityLabel={captureTexts.url}
          accessibilityHint={urlError ?? undefined}
          value={url}
          onChangeText={onChangeUrl}
          placeholder="https://"
          placeholderTextColor={theme.colors.textMuted}
          editable={!disabled}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
          textContentType="URL"
          style={[
            stacked ? undefined : styles.field,
            {
              minHeight: theme.sizes.target,
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.md,
              fontSize: theme.textSizes.body,
              color: theme.colors.text,
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={paste}
          drop={null}
          style={({ pressed }) => [
            styles.paste,
            {
              alignSelf: stacked ? 'flex-start' : undefined,
              minHeight: theme.sizes.target,
              marginHorizontal: stacked ? theme.spacing.lg : theme.spacing.xs,
              marginVertical: theme.spacing.xs,
              paddingHorizontal: theme.spacing.lg,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.soft,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <ThemedText size="callout" weight="semibold" color={disabled ? 'textMuted' : 'text'}>
            {captureTexts.paste}
          </ThemedText>
        </Pressable>
      </View>
      <Fold
        testID="url-error-fold"
        open={urlError !== null}
        style={{ paddingBottom: theme.spacing.md, paddingHorizontal: theme.spacing.lg }}
      >
        {urlError === null ? null : (
          <ThemedText size="caption" color="danger">
            {urlError}
          </ThemedText>
        )}
      </Fold>
      <CaptureNoteField
        value={note}
        onChangeText={onChangeNote}
        placeholder={
          starters ? captureTexts.linkNotePlaceholder : captureTexts.privateLinkNotePlaceholder
        }
        error={noteError}
        starters={starters}
        disabled={disabled}
      />
    </FormSection>
  );
}

/**
 * The trimmed text of the clipboard, else its URL: some apps copy a link without any text. What it
 * holds is asked first (`hasStrings`, `hasURLs`, which read nothing), then one content only is read:
 * iOS may ask the user at each read.
 */
async function clipboardLink(): Promise<string> {
  if (await Clipboard.hasStringAsync()) {
    return (await Clipboard.getStringAsync()).trim();
  }
  return (await Clipboard.hasUrlAsync()) ? ((await Clipboard.getUrlAsync()) ?? '') : '';
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  field: {
    flex: 1,
  },
  paste: {
    justifyContent: 'center',
  },
});
