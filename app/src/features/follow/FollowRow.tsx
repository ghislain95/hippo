import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { KeepBox } from '@/features/edition/KeepBox';
import { KeepText } from '@/features/edition/KeepText';
import { RowAction } from '@/features/edition/RowAction';
import { controlLabel } from '@/features/edition/texts';
import { Icon } from '@/ui/Icon';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { FOLLOW_ICON } from './icon';
import { followTexts } from './texts';
import { useFollow } from './useFollow';

type Edition = components['schemas']['Edition'];
type EditionStory = components['schemas']['EditionStory'];

type Props = {
  /** An event of `edition`, as it was read with it: its place is found by its identity. */
  story: EditionStory;
  edition: Edition;
  /** « Suivre » was touched while it could not follow: the limit is said as long as it holds. */
  asked: boolean;
};

/**
 * On the card of an event, under what is kept of it (RG-128, news-cards design D7): that it is followed
 * and since when, or why it cannot be; nothing while it is not, nor for an edition of a server older
 * than the follows. « Suivre » itself, and what undoes it, are in the bar. A child of the column of the
 * card, whose gap it takes.
 */
export function FollowRow({ story, edition, asked }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { state } = useFollow(story, edition);

  const box = () => {
    switch (state.kind) {
      case 'none':
      case 'notFollowed':
        return null;
      case 'refused':
        return (
          <KeepBox key="refused" testID="follow-box" order={3}>
            <KeepText>
              <ThemedText size="caption" color="textMuted">
                {followTexts.refused}
              </ThemedText>
            </KeepText>
          </KeepBox>
        );
      case 'limit':
        return !asked ? null : (
          <KeepBox key="limit" testID="follow-box" order={3}>
            <KeepText>
              <ThemedText size="caption">{followTexts.limit}</ThemedText>
            </KeepText>
            <RowAction
              label={followTexts.seeAll}
              accessibilityLabel={controlLabel(followTexts.seeAll, story)}
              onPress={() => router.navigate('/follows')}
            />
          </KeepBox>
        );
      case 'followed':
      case 'waiting':
        return (
          <KeepBox key="followed" testID="follow-box" order={3}>
            <KeepText label={`${followTexts.followed}, ${state.detail}`}>
              <View style={[styles.title, { gap: theme.spacing.xs }]}>
                <Icon name={FOLLOW_ICON} size="callout" color="accent" />
                <ThemedText size="callout" weight="semibold" color="accent" style={styles.label}>
                  {followTexts.followed}
                </ThemedText>
              </View>
              <ThemedText size="caption" color="textMuted">
                {state.detail}
              </ThemedText>
            </KeepText>
          </KeepBox>
        );
    }
  };
  return (
    // Anew once what is followed is read: what it says then is simply there.
    <FoldRows key={state.kind === 'none' ? 'reading' : 'read'} gap={theme.spacing.lg}>
      {box()}
    </FoldRows>
  );
}

const styles = StyleSheet.create({
  label: {
    flexShrink: 1,
  },
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
