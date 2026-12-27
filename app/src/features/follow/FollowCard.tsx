import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { StoryThread } from '@/ui/art/StoryThread';
import { editionDay } from '@/ui/dates';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { morningsOf } from './mornings';
import { newMornings } from './texts';
import type { ListRow } from './view';

type Props = {
  row: ListRow;
  now: number;
  /** Its place in the page, from 0: the threads are inked one after the other. */
  order: number;
};

/**
 * A story in the list of the followed events (news-screens design D2): its title, its mornings on a
 * thread of ink, and what they say in words. It opens its thread.
 */
export function FollowCard({ row: { follow, caption, fresh }, now, order }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const { tip, dots, isToday } = morningsOf(follow, editionDay(now));
  const label = [follow.title, caption, newMornings(follow.steps)];
  return (
    <Pressable
      testID="follow-row"
      accessibilityRole="button"
      accessibilityLabel={label.filter((part) => part !== null).join(', ')}
      onPress={() => router.navigate({ pathname: '/follows/[id]', params: { id: follow.id } })}
      raised="card"
      style={({ pressed }) => ({
        gap: theme.spacing.md,
        minHeight: theme.sizes.target,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.colors.border,
        backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
      })}
    >
      <View style={[styles.head, { gap: theme.spacing.md }]}>
        <ThemedText weight="semibold" style={styles.title}>
          {follow.title}
        </ThemedText>
        {/* Its title needs the whole line at the accessibility text sizes. */}
        {large ? null : <Icon name="chevron.right" />}
      </View>
      <StoryThread
        tip={tip}
        dots={dots}
        marked={isToday}
        ink={follow.stoppedAt === null ? 'accent' : 'textMuted'}
        order={order}
      />
      <ThemedText
        size="caption"
        color={fresh ? 'accent' : 'textMuted'}
        weight={fresh ? 'semibold' : 'regular'}
      >
        {caption}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  title: {
    flex: 1,
  },
});
