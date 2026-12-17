import { Stack, type Href } from 'expo-router';
import { ScrollView } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { GONE, transcriptTexts } from './texts';

/** The route of the transcript sheet of a reel: a formSheet above the tabs. */
export function transcriptHref(itemId: string): Href {
  return { pathname: '/transcript/[id]', params: { id: itemId } };
}

/**
 * What the voice of a reel says (RG-106, reel-voice design D16): that a machine wrote it, then the
 * whole text, selectable. From the copy, so offline too (RG-97).
 */
export function TranscriptSheet({ itemId }: { itemId: string }) {
  const theme = useTheme();
  const fiche = useFicheEntry(itemId);
  const transcript = fiche.value?.item.reel_sources?.transcript ?? null;
  const gone = fiche.settled && fiche.value === null;

  return (
    <>
      <Stack.Screen options={{ title: transcriptTexts.title }} />
      <ScrollView
        testID="transcript-scroll"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      >
        {fiche.unavailable ? <CopyGate gate="unavailable" /> : null}
        {gone ? <ThemedText color="textMuted">{GONE}</ThemedText> : null}
        {transcript === null ? null : (
          <>
            <ThemedText size="caption" color="textMuted">
              {transcriptTexts.warning}
            </ThemedText>
            <ThemedText selectable>{transcript}</ThemedText>
          </>
        )}
      </ScrollView>
    </>
  );
}
