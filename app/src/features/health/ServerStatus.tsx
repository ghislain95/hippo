import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ApiClient } from '@/api/client';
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

  const row = [
    styles.row,
    {
      gap: theme.spacing.md,
      minHeight: theme.sizes.target,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
    },
  ];
  const dot = (state: ColorName) => [
    {
      width: theme.sizes.dot,
      height: theme.sizes.dot,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors[state],
    },
  ];

  if (health.isPending) {
    return (
      <View style={row} accessible>
        <ActivityIndicator color={theme.colors.textMuted} />
        <ThemedText color="textMuted">Vérification du serveur…</ThemedText>
      </View>
    );
  }

  if (health.isError) {
    return (
      <View style={row} accessible accessibilityRole="alert">
        <View style={dot('danger')} />
        <ThemedText color="danger">Serveur injoignable</ThemedText>
      </View>
    );
  }

  return (
    <View style={row} accessible>
      <View style={dot('success')} />
      <ThemedText>Serveur joignable</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
