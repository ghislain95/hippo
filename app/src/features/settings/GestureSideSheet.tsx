import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { WritePending } from '@/features/classification/WritePending';
import { menuTexts } from '@/features/fiche/texts';
import type { GestureAction, GestureKind, Gestures } from '@/features/offline/useGestures';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { FormSection } from '@/ui/FormSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { GESTURE_CHOICES, gestureNames, gestureTexts, type GestureSide } from './texts';
import { useGestureSending, useGestureWrite } from './useGestureWrite';
import { useShownGestures } from './useShownGestures';

type Props<K extends GestureKind> = { kind: K; side: GestureSide };

/**
 * The choice of what a swipe does, for the edition (RG-134, edition-redesign design D13) or for
 * « À lire » (RG-137, reading-gestures design D5): the five actions, the current one checked. A
 * touch on another sends both sides of that setting at once, online only; once the server
 * answered, the sheet closes. Without an answer, or refused, it says so and nothing changes. A copy
 * that cannot be read lists no choice: the other side would be sent at a value not known.
 */
export function GestureSideSheet<K extends GestureKind>({ kind, side }: Props<K>) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const gestures = useShownGestures(kind);
  const write = useGestureWrite(kind);
  const names: Readonly<Record<GestureAction<K>, string>> = gestureNames[kind];
  const choices: readonly GestureAction<K>[] = GESTURE_CHOICES[kind];
  const sending = useGestureSending();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const [unsaved, setUnsaved] = useState(false);

  const choose = async (action: GestureAction<K>) => {
    if (gestures === null || gestures === 'unknown' || sending || offline) {
      return;
    }
    if (action === gestures[side]) {
      close();
      return;
    }
    setUnsaved(false);
    const changed: Gestures<K> = { ...gestures, [side]: action };
    const outcome = await write(changed);
    if (outcome === 'done') {
      close();
    } else if (outcome === 'unsaved') {
      setUnsaved(true);
      AccessibilityInfo.announceForAccessibility(gestureTexts.unsaved);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: gestureTexts.side[side],
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () => null,
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        <Fold open={sending} gap={theme.spacing.lg}>
          <WritePending pending={sending} />
        </Fold>
        {gestures === 'unknown' ? (
          <ThemedText testID="gestures-unknown" color="textMuted">
            {gestureTexts.unknown}
          </ThemedText>
        ) : gestures === null ? null : (
          <FormSection
            error={unsaved ? gestureTexts.unsaved : null}
            footnote={offline ? menuTexts.needsNetwork : undefined}
          >
            <View testID="gesture-choices">
              {choices.map((action) => (
                <ChoiceRow
                  key={action}
                  label={names[action]}
                  selected={action === gestures[side]}
                  disabled={sending || offline}
                  onPress={() => void choose(action)}
                />
              ))}
            </View>
          </FormSection>
        )}
      </ScrollView>
    </>
  );
}
