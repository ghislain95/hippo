import { Stack, useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { GONE, isShown, transcriptTexts } from './texts';
import { transcriptPieces } from './transcriptPieces';

/** The route of the transcript sheet of a reel: a formSheet above the tabs. */
export function transcriptHref(itemId: string): Href {
  return { pathname: '/transcript/[id]', params: { id: itemId } };
}

/** The end of a text already ends its line: a last line break would draw a blank one. */
const withoutLineEnd = (piece: string) => piece.replace(/\n$/, '');

/**
 * What the voice of a reel says (RG-106, reel-voice design D16): that a machine wrote it, then the
 * whole text, selectable, in pieces that follow each other without a gap, with « OK » to close it.
 * From the copy, so offline too (RG-97).
 */
export function TranscriptSheet({ itemId }: { itemId: string }) {
  const theme = useTheme();
  const router = useRouter();
  const fiche = useFicheEntry(itemId);
  const transcript = fiche.value?.item.reel_sources?.transcript ?? null;
  // Gone, or opened by its address for an item that has none: never an empty sheet.
  const nothing = fiche.settled && !fiche.unavailable && !isShown(transcript);

  return (
    <>
      <Stack.Screen
        options={{
          title: transcriptTexts.title,
          headerRight: () => <HeaderButton label="OK" bold onPress={() => router.back()} />,
        }}
      />
      <ScrollView
        testID="transcript-scroll"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      >
        {fiche.unavailable ? <CopyGate gate="unavailable" /> : null}
        {nothing ? <ThemedText color="textMuted">{GONE}</ThemedText> : null}
        {!isShown(transcript) ? null : (
          <>
            <ThemedText size="caption" color="textMuted">
              {transcriptTexts.warning}
            </ThemedText>
            <View>
              {transcriptPieces(transcript).map((piece, index, { length }) => (
                <ThemedText key={index} selectable>
                  {index < length - 1 ? withoutLineEnd(piece) : piece}
                </ThemedText>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </>
  );
}
