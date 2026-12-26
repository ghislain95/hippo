import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { lineText } from '@/features/follow/texts';
import type { HeldMornings } from '@/features/offline/editions';
import { listedFollows } from '@/features/follow/view';
import { activeCount } from '@/features/offline/follows';
import type { ShownEdition } from '@/features/offline/useEditions';
import { useFollows } from '@/features/offline/useFollows';
import { ThreadGap } from '@/ui/art/InkThread';
import { Icon } from '@/ui/Icon';
import { RevealColumn } from '@/ui/motion/Reveal';
import { Notice } from '@/ui/Notice';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import type { Bring } from '@/ui/useBring';

import { MorningEdition } from './MorningEdition';
import { blockState } from './shown';
import { awaitedText, editionTexts } from './texts';

type Props = {
  now: number;
  held: HeldMornings & { edition: ShownEdition | null };
  /** « J'ai terminé » was pressed. */
  onFinished: () => void;
  /** The edition shown gave way to another, or to none, or was read on the other iPhone. */
  onChanged: () => void;
  /** For the lines of the edition (`EditionView`). */
  bring: Bring;
};

/**
 * What Aujourd'hui shows of the morning editions (RG-122, RG-124): the one of the day, or the one of
 * yesterday until it is there, under what is known of it from 05:00 (edition-redesign design D7),
 * or that alone; then the ways to the followed events (RG-128), when there is any, to the
 * previous mornings and to « Ta veille ». Nothing before any edition: the ink thread that comes before
 * the block is told here, in the column of the screen.
 */
export function EditionBlock({ now, held, onFinished, onChanged, bring }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const shown = blockState(now, held);
  const { edition: stored } = held;
  // Those the list shows, and counts.
  const follows = listedFollows(useFollows().value ?? []);
  // What is unfolded belongs to one edition; the same day may be made again.
  const version = stored === null ? null : `${stored.edition.date} ${stored.edition.made_at}`;

  const lastVersion = useRef(version);
  useEffect(() => {
    if (lastVersion.current !== null && lastVersion.current !== version) {
      onChanged();
    }
    lastVersion.current = version;
  }, [onChanged, version]);

  if (shown.kind === 'nothing') {
    return null;
  }
  return (
    <>
      <ThreadGap gap="lg" />
      <RevealColumn testID="edition" style={{ gap: theme.spacing.sm }}>
        {shown.kind === 'edition' && shown.awaited !== null ? (
          <Notice icon="newspaper" text={awaitedText(shown.awaited, true)} />
        ) : null}
        {shown.kind === 'missing' ? (
          shown.why === null ? null : (
            <Notice icon="newspaper" text={awaitedText(shown.why, false)} />
          )
        ) : stored === null ? (
          <Notice icon="newspaper" text={editionTexts.gone} />
        ) : (
          <MorningEdition
            key={version}
            stored={stored}
            past={shown.past}
            onFinished={onFinished}
            onReadElsewhere={onChanged}
            bring={bring}
          />
        )}
        {follows.length === 0 ? null : (
          <BlockLink
            label={lineText(activeCount(follows))}
            highlighted
            onPress={() => router.navigate('/follows')}
          />
        )}
        {shown.others ? (
          <BlockLink
            label={editionTexts.pastMornings}
            onPress={() => router.navigate('/editions')}
          />
        ) : null}
        <BlockLink label={editionTexts.news} onPress={() => router.navigate('/news')} />
      </RevealColumn>
    </>
  );
}

/**
 * A line under the edition, which opens another screen of the tab; the followed events stand out.
 */
function BlockLink({
  label,
  highlighted = false,
  onPress,
}: {
  label: string;
  highlighted?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        {
          gap: theme.spacing.xs,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.md,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <ThemedText
        size="callout"
        color={highlighted ? 'accent' : 'textMuted'}
        weight={highlighted ? 'semibold' : 'regular'}
        style={styles.linkText}
      >
        {label}
      </ThemedText>
      <Icon name="chevron.right" color={highlighted ? 'accent' : 'textMuted'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    maxWidth: '100%',
  },
  linkText: {
    flexShrink: 1,
  },
});
