import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { Notice, NoticeKey } from './notices';

const icons: Record<NoticeKey, IconName> = {
  private: 'lock.fill',
  partial: 'exclamationmark.triangle',
  truncated: 'scissors',
  reanalysis: 'moon',
};

/** The notices above a fiche (G2), in the order `noticesOf` gives. */
export function FicheNotices({ notices }: { notices: Notice[] }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FoldRows gap={theme.spacing.sm}>
        {notices.map((notice) => (
          <View
            key={notice.key}
            style={[
              styles.notice,
              {
                gap: theme.spacing.sm,
                padding: theme.spacing.md,
                borderRadius: theme.radius.control,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
              },
            ]}
          >
            <Icon name={icons[notice.key]} size="callout" />
            <View style={[styles.text, { gap: theme.spacing.xxs }]}>
              <ThemedText size="callout" weight="semibold">
                {notice.title}
              </ThemedText>
              {notice.lines.map((line) => (
                <ThemedText key={line} size="callout" color="textMuted">
                  {line}
                </ThemedText>
              ))}
            </View>
          </View>
        ))}
      </FoldRows>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
  },
});
