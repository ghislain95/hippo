import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { WritePending } from '@/features/classification/WritePending';
import { menuTexts } from '@/features/fiche/texts';
import type { EditionGestureAction } from '@/features/offline/useGestures';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { FormSection } from '@/ui/FormSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { GESTURE_CHOICES, gestureNames, gestureTexts, type GestureSide } from './texts';
import { useGestureSending, useGestureWrite } from './useGestureWrite';
import { useShownGestures } from './useShownGestures';

type Props = { side: GestureSide };

/**
 * The choice of what a swipe does (RG-134, edition-redesign design D13): the five actions, the
 * current one checked. A touch on another sends both sides at once, online only; once the server
 * answered, the sheet closes. Without an answer, or refused, it says so and nothing changes. A copy
 * that cannot be read lists no choice: the other side would be sent at a value not known.
 */
export function GestureSideSheet({ side }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const gestures = useShownGestures();
  const write = useGestureWrite();
  const sending = useGestureSending();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const [unsaved, setUnsaved] = useState(false);

  const choose = async (action: EditionGestureAction) => {
    if (gestures === null || gestures === 'unknown' || sending || offline) {
      return;
    }
    if (action === gestures[side]) {
      close();
      return;
    }
    setUnsaved(false);
    const outcome = await write({ ...gestures, [side]: action });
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
        <WritePending pending={sending} />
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
              {GESTURE_CHOICES.map((action) => (
                <ChoiceRow
                  key={action}
                  label={gestureNames[action]}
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
