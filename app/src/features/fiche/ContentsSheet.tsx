import { Stack, useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { CopyGate } from '@/features/offline/CopyGate';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { HeaderButton } from '@/ui/HeaderButton';
import { Pressable } from '@/ui/motion/Pressable';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { BACK, contentsOf, TOP } from './contents';
import { announceChoice } from './contentsChoice';
import { backLabel, backText, contentsLineLabel, contentsTexts, GONE } from './texts';
import { useLinksOf } from './useLinkRemoval';

/** Where the reader is when the sheet opens. Its address never holds a title. */
type Reader = {
  /** The analysis of the fiche these were measured on. */
  on: string | null;
  /** The key of the last title that reached the top; null before the first. */
  at: string | null;
  /** The percentage « Revenir » goes back to, if any. */
  back: number | null;
};

/** The route of the « Sommaire » of a fiche: a formSheet above the tabs. */
export function contentsHref(itemId: string, { on, at, back }: Reader): Href {
  return {
    pathname: '/contents/[id]',
    params: {
      id: itemId,
      ...(on === null ? {} : { on }),
      ...(at === null ? {} : { at }),
      ...(back === null ? {} : { back: String(back) }),
    },
  };
}

type Props = {
  itemId: string;
  on?: string;
  at?: string;
  back?: string;
};

/**
 * The « Sommaire » of a fiche (RG-149, fiche-redesign design D1): « Revenir à N % » after a jump,
 * « Début de la fiche » and the title of each section it shows, then what is below it, each whole;
 * « Tu es ici » where the reader is. Nothing is said to be read. A line closes the sheet and takes
 * the fiche there. From the copy, so offline too (RG-97).
 */
export function ContentsSheet({ itemId, on, at, back }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const fiche = useFicheEntry(itemId);
  const entry = fiche.value ?? null;
  const item = entry?.item ?? null;
  const linked = useLinksOf(entry).length > 0;
  const contents = useMemo(() => (item === null ? null : contentsOf(item, linked)), [item, linked]);
  const analyzedAt = item?.analyzed_at ?? null;
  // Analysed again while open: where the reader was on the fiche before means nothing on this one.
  const same = analyzedAt === (on ?? null);
  const here = same ? (at ?? TOP) : null;

  const choose = (key: string) => {
    announceChoice({ itemId, on: analyzedAt, key });
    close();
  };
  const line = (key: string, title: string, rank?: { section: number; of: number }) => (
    <ContentsLine
      key={key}
      title={title}
      label={contentsLineLabel(title, { rank, here: key === here })}
      here={key === here}
      onPress={() => choose(key)}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: contentsTexts.title,
          headerRight: () => <HeaderButton label="OK" bold onPress={() => router.back()} />,
        }}
      />
      <ScrollView
        testID="contents-scroll"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        {fiche.unavailable ? <CopyGate gate="unavailable" /> : null}
        {fiche.settled && !fiche.unavailable && item === null ? (
          <ThemedText color="textMuted">{GONE}</ThemedText>
        ) : null}
        {contents === null ? null : (
          <>
            {same && back !== undefined ? (
              <RowGroup>
                <ContentsLine
                  title={backText(Number(back))}
                  label={backLabel(Number(back))}
                  onPress={() => choose(BACK)}
                />
              </RowGroup>
            ) : null}
            <RowGroup>
              {line(TOP, contentsTexts.top)}
              {contents.sections.map(({ key, title }, index) =>
                line(key, title, { section: index + 1, of: contents.sections.length }),
              )}
            </RowGroup>
            {contents.below.length === 0 ? null : (
              <RowGroup>{contents.below.map(({ key, title }) => line(key, title))}</RowGroup>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

type LineProps = {
  title: string;
  /** What VoiceOver reads. */
  label: string;
  here?: boolean;
  onPress: () => void;
};

/** A line of the « Sommaire »: a title, whole at any length, and « Tu es ici » under it. */
function ContentsLine({ title, label, here = false, onPress }: LineProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        gap: theme.spacing.xxs,
        justifyContent: 'center',
        minHeight: theme.sizes.target,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
      })}
    >
      <ThemedText weight={here ? 'semibold' : 'regular'}>{title}</ThemedText>
      {here ? (
        <ThemedText size="caption" weight="semibold" color="accent">
          {contentsTexts.here}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}
