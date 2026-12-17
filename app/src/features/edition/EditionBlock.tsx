import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { HeldMornings, StoredEdition } from '@/features/offline/editions';
import { Icon } from '@/ui/Icon';
import { Notice } from '@/ui/Notice';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { MorningEdition } from './MorningEdition';
import { shownEdition } from './shown';
import { editionTexts, missingTexts } from './texts';

type Props = {
  now: number;
  held: HeldMornings & { edition: StoredEdition | null };
  /** « J'ai terminé » was pressed. */
  onFinished: () => void;
  /** The edition shown gave way to another, or to none, or was read on the other iPhone. */
  onChanged: () => void;
};

/**
 * What Aujourd'hui shows of the morning editions (RG-122, RG-124): the one of the edition day, or
 * what is known of it, then the way to the previous ones. Nothing before any edition.
 */
export function EditionBlock({ now, held, onFinished, onChanged }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const shown = shownEdition(now, held);
  const { edition: stored } = held;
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
    <View testID="edition" style={{ gap: theme.spacing.sm }}>
      {shown.kind === 'missing' ? (
        <Notice icon="newspaper" text={missingTexts[shown.why]} />
      ) : stored === null ? (
        <Notice icon="newspaper" text={editionTexts.gone} />
      ) : (
        <MorningEdition
          key={version}
          stored={stored}
          past={shown.past}
          onFinished={onFinished}
          onReadElsewhere={onChanged}
        />
      )}
      {shown.others ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/editions')}
          style={({ pressed }) => [
            styles.past,
            {
              gap: theme.spacing.xs,
              minHeight: theme.sizes.target,
              paddingHorizontal: theme.spacing.md,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <ThemedText size="callout" color="textMuted" style={styles.pastText}>
            {editionTexts.pastMornings}
          </ThemedText>
          <Icon name="chevron.right" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  past: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    maxWidth: '100%',
  },
  pastText: {
    flexShrink: 1,
  },
});
