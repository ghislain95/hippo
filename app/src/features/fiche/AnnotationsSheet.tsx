import { Stack, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, TextInput } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { CopyGate } from '@/features/offline/CopyGate';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { annotationTexts, GONE } from './texts';
import { useFicheEntry } from '@/features/offline/useFicheEntry';

/** The route of the annotations sheet of an item: a formSheet above the tabs. */
export function annotationsHref(itemId: string): Href {
  return { pathname: '/annotations/[id]', params: { id: itemId } };
}

/**
 * The annotations sheet (F4, RG-78): the text as it stands with the pending writes, « Enregistrer »
 * written to the queue, with or without network (RG-102); a blank text clears them (RG-09).
 * Closing with changes asks first; the text is never edited by a sync meanwhile.
 */
export function AnnotationsSheet({ itemId }: { itemId: string }) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const writes = useItemWrites();
  const fiche = useFicheEntry(itemId);
  const [initial, setInitial] = useState<string | null>(null);
  const [text, setText] = useState('');

  // The text is taken once, at the first fresh read of the copy: a sync does not reset it.
  if (initial === null && fiche.settled && fiche.value) {
    const stored = fiche.value.item.annotations ?? '';
    setInitial(stored);
    setText(stored);
  }
  const dirty = initial !== null && text !== initial;
  const gone = fiche.settled && fiche.value === null;

  const save = () => {
    if (!dirty) {
      close();
      return;
    }
    // Rejects only when the copy is unavailable: nothing more can be done from here.
    writes.setAnnotations(itemId, text).then(close, close);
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
          headerLeft: () => <HeaderButton label={annotationTexts.cancel} onPress={cancel} />,
          headerRight: () => (
            <HeaderButton
              label={annotationTexts.save}
              bold
              disabled={initial === null}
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
        {fiche.unavailable ? <CopyGate gate="unavailable" /> : null}
        {gone ? <ThemedText color="textMuted">{GONE}</ThemedText> : null}
        {initial === null ? null : (
          <>
            <TextInput
              accessibilityLabel={annotationTexts.title}
              value={text}
              onChangeText={setText}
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
