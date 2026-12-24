import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { ThemedText } from './ThemedText';
import { Title } from './Title';
import { useTheme } from './theme/useTheme';

type Props = {
  /** The symbol above the title; an activity indicator without it. */
  icon?: IconName;
  title: string;
  text: string;
  /** Its button, if any. */
  children?: ReactNode;
};

/** A whole-screen message: an empty list, a first sync, an unreachable server. */
export function StateMessage({ icon, title, text, children }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.state,
        {
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.xl,
          paddingVertical: theme.spacing.xxl,
        },
      ]}
    >
      <View
        style={[
          styles.icon,
          {
            minWidth: theme.sizes.stateIcon,
            minHeight: theme.sizes.stateIcon,
            padding: theme.spacing.md,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        {icon === undefined ? (
          <ActivityIndicator color={theme.colors.textMuted} />
        ) : (
          <Icon name={icon} size="heading" color="text" />
        )}
      </View>
      <Title size="subheading" accessibilityRole="header" style={styles.text}>
        {title}
      </Title>
      <ThemedText size="callout" color="textMuted" style={styles.text}>
        {text}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  state: {
    alignItems: 'center',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
