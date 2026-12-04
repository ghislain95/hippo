import Constants from 'expo-constants';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ServerStatus } from '@/features/health/ServerStatus';
import { countItems } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useRequestSync, useSyncSelector } from '@/features/offline/useSyncState';
import { formatAgo } from '@/ui/dates';
import { Screen } from '@/ui/Screen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { SettingsRow } from './SettingsRow';

/** Réglages, minimal (the rest is E5-08): the state of the server and of the copy. */
export function SettingsScreen() {
  const theme = useTheme();
  const now = useNow('minute');
  const requestSync = useRequestSync();
  const running = useSyncSelector(({ kind }) => kind === 'syncing' || kind === 'resyncing');
  const lastSuccessMs = useSyncSelector((state) => state.lastSuccessMs);
  const items = useCopyQuery(['count'], (db) => countItems(db));
  const [requested, setRequested] = useState(false);
  const disabled = running || requested;

  const sync = () => {
    setRequested(true);
    void requestSync().then(() => setRequested(false));
  };
  return (
    <Screen testID="settings-screen">
      <ServerStatus />
      <View>
        <SettingsRow
          label="Dernière synchro"
          value={lastSuccessMs === null ? 'Jamais' : formatAgo(lastSuccessMs, now)}
        />
        <SettingsRow label="Éléments sur l'iPhone" value={String(items.value ?? '–')} />
        <SettingsRow label="Version" value={Constants.expoConfig?.version ?? '–'} />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={sync}
          style={({ pressed }) => ({
            justifyContent: 'center',
            minHeight: theme.sizes.target,
            paddingVertical: theme.spacing.md,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <ThemedText color={disabled ? 'textMuted' : 'accent'}>Synchroniser maintenant</ThemedText>
        </Pressable>
      </View>
    </Screen>
  );
}
