import { Stack, useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { machineTextsOf, reelSourcesOf, type MachinePart } from './sources';
import { GONE, transcriptTexts } from './texts';
import { transcriptPieces } from './transcriptPieces';

/** The route of the sheet of a reel, its transcript and its screen: a formSheet above the tabs. */
export function transcriptHref(itemId: string): Href {
  return { pathname: '/transcript/[id]', params: { id: itemId } };
}

/** The end of a text already ends its line: a last line break would draw a blank one. */
const withoutLineEnd = (piece: string) => piece.replace(/\n$/, '');

/**
 * What a machine heard and read of a reel (RG-106, RG-107, reel-voice design D16, reel-images design
 * D13): that a machine wrote it, then its transcript alone, or « Voix », « Lu à l'écran » and
 * « Montré », each only with its text, whole and selectable, with « OK » to close it. Plain texts:
 * an address read on screen is never a link. From the copy, so offline too (RG-97).
 */
export function TranscriptSheet({ itemId }: { itemId: string }) {
  const theme = useTheme();
  const router = useRouter();
  const fiche = useFicheEntry(itemId);
  const texts = machineTextsOf(fiche.value ? reelSourcesOf(fiche.value.item) : null);
  // Gone, or opened by its address for an item that has none: never an empty sheet.
  const nothing = fiche.settled && !fiche.unavailable && texts === null;

  return (
    <>
      <Stack.Screen
        options={{
          // No title of its own before the copy is read: it would change once it is.
          title: texts?.title ?? (fiche.settled ? transcriptTexts.title : ''),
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
        {texts === null ? null : (
          <>
            <ThemedText size="caption" color="textMuted">
              {texts.warning}
            </ThemedText>
            {texts.parts.map((part) => (
              <Part key={part.title ?? ''} part={part} />
            ))}
          </>
        )}
      </ScrollView>
    </>
  );
}

/** A part of the sheet: its title, then its text in pieces that follow each other without a gap. */
function Part({ part }: { part: MachinePart }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {part.title === null ? null : (
        <ThemedText size="callout" weight="semibold" accessibilityRole="header">
          {part.title}
        </ThemedText>
      )}
      <View>
        {transcriptPieces(part.text).map((piece, index, { length }) => (
          <ThemedText key={index} selectable>
            {index < length - 1 ? withoutLineEnd(piece) : piece}
          </ThemedText>
        ))}
      </View>
    </View>
  );
}
