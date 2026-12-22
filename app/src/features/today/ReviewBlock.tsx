import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { ReviewCounts } from '@/features/offline/queries';
import { blockLabel, blockLine, REVIEW_TITLE } from '@/features/review/texts';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  counts: ReviewCounts;
};

/**
 * « Revue de la nuit » (RG-70, review design D5): what the AI filed since the last review, from the
 * copy only, as one button that opens the review. Its counts go under its title when both do not
 * fit on one line (news-today design D6).
 */
export function ReviewBlock({ counts }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={blockLabel(counts)}
      onPress={() => router.navigate('/review')}
      style={({ pressed }) => [
        styles.card,
        {
          gap: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          minHeight: theme.sizes.target,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      {/* At the accessibility sizes, its width cut « éléments ». */}
      {large ? null : (
        <View
          testID="review-icon"
          style={[
            styles.icon,
            {
              padding: theme.spacing.sm,
              borderRadius: theme.radius.control,
              backgroundColor: tint(theme.colors.accent, theme.colors.surface),
            },
          ]}
        >
          <Icon name="moon.stars" size="subheading" color="accent" />
        </View>
      )}
      <View
        testID="review-texts"
        style={[styles.texts, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xxs }]}
      >
        <ThemedText weight="semibold">{REVIEW_TITLE}</ThemedText>
        <ThemedText size="caption" color="textMuted">
          {blockLine(counts)}
        </ThemedText>
      </View>
      <Icon name="chevron.right" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
