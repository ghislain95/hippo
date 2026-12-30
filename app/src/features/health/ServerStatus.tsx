import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ApiClient } from '@/api/client';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { useHealth } from './useHealth';

type Props = {
  client?: ApiClient;
};

/** Shows whether the Hippo server answers, as a row with a dot (Réglages, section « Serveur »). */
export function ServerStatus({ client }: Props) {
  const health = useHealth(client);
  const theme = useTheme();

  const dot = (state: ColorName) => ({
    width: theme.sizes.dot,
    height: theme.sizes.dot,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors[state],
  });
  const line = [styles.line, { gap: theme.spacing.md }];

  return (
    <View
      accessible
      accessibilityRole={health.isError ? 'alert' : undefined}
      style={[
        styles.row,
        {
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
        },
      ]}
    >
      {/* The answer takes the place of the wait. */}
      <FoldRows>
        {health.isPending ? (
          <View key="pending" style={line}>
            <ActivityIndicator color={theme.colors.textMuted} />
            <ThemedText color="textMuted">Vérification du serveur…</ThemedText>
          </View>
        ) : health.isError ? (
          <View key="error" style={line}>
            <View style={dot('danger')} />
            <ThemedText color="danger">Serveur injoignable</ThemedText>
          </View>
        ) : (
          <View key="ok" style={line}>
            <View style={dot('success')} />
            <ThemedText>Serveur joignable</ThemedText>
          </View>
        )}
      </FoldRows>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'center',
  },
  line: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
