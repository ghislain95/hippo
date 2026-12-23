import { Stack, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, TextInput } from 'react-native';

import { tell } from '@/features/classification/dialogs';
import { NOT_KEPT } from '@/features/classification/filingTexts';
import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { CopyGate } from '@/features/offline/CopyGate';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOpenedItem } from '@/features/offline/useOpenedItem';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { annotationTexts, GONE } from './texts';

/** The route of the annotations sheet of an item: a formSheet above the tabs. */
export function annotationsHref(itemId: string): Href {
  return { pathname: '/annotations/[id]', params: { id: itemId } };
}

/**
 * The annotations sheet (F4, RG-78): the text as it stands with the pending writes, « Enregistrer »
 * written to the queue, with or without network (RG-102); a blank text clears them (RG-09).
 * Closing with changes asks first; the text is never edited by a sync meanwhile. Nothing changes
 * while it is being kept; a text the iPhone could not keep is said, and stays in the sheet, as does
 * that of an item deleted meanwhile.
 */
export function AnnotationsSheet({ itemId }: { itemId: string }) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const writes = useItemWrites();
  const { value: opened, unavailable } = useOpenedItem(itemId);
  const [initial, setInitial] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [keeping, setKeeping] = useState(false);
  /** A text could not be kept: the queue may hold it all the same, the first one is to write too. */
  const [failed, setFailed] = useState(false);

  // The text is taken once, as the last write left it: a sync does not reset it.
  if (initial === null && opened !== undefined && opened.entry !== null) {
    const stored = opened.entry.item.annotations ?? '';
    setInitial(stored);
    setText(stored);
  }
  const dirty = initial !== null && (failed || text !== initial);
  const gone = opened !== undefined && opened.entry === null;

  const save = () => {
    if (!dirty) {
      close();
      return;
    }
    setKeeping(true);
    writes.setAnnotations(itemId, text).then(
      () => {
        // Covered by another screen, the sheet stays: it starts again from this text.
        setKeeping(false);
        setFailed(false);
        setInitial(text);
        close();
      },
      () => {
        setKeeping(false);
        setFailed(true);
        tell(NOT_KEPT);
      },
    );
  };
  const cancel = () => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert(annotationTexts.discard, undefined, [
      { text: annotationTexts.keep, style: 'cancel' },
      { text: annotationTexts.abandon, style: 'destructive', onPress: () => router.back() },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: annotationTexts.title,
          // A swipe down would drop the changes without asking.
          gestureEnabled: !dirty,
          headerLeft: () => (
            <HeaderButton label={annotationTexts.cancel} disabled={keeping} onPress={cancel} />
          ),
          headerRight: () => (
            <HeaderButton
              label={annotationTexts.save}
              bold
              disabled={initial === null || keeping || gone}
              onPress={save}
            />
          ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      >
        {unavailable ? <CopyGate gate="unavailable" /> : null}
        {gone ? <ThemedText color="textMuted">{GONE}</ThemedText> : null}
        {initial === null ? null : (
          <>
            <TextInput
              accessibilityLabel={annotationTexts.title}
              value={text}
              onChangeText={setText}
              editable={!keeping}
              multiline
              autoFocus
              textAlignVertical="top"
              style={{
                minHeight: theme.sizes.target * 4,
                padding: theme.spacing.md,
                borderRadius: theme.radius.control,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
                color: theme.colors.text,
                fontSize: theme.textSizes.body,
              }}
            />
            <ThemedText size="caption" color="textMuted">
              {annotationTexts.help}
            </ThemedText>
          </>
        )}
      </ScrollView>
    </>
  );
}
