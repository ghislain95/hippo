import Constants from 'expo-constants';
import { useState } from 'react';
import { View } from 'react-native';

import { ServerStatus } from '@/features/health/ServerStatus';
import { countItems } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useRequestSync, useSyncSelector } from '@/features/offline/useSyncState';
import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { formatAgo } from '@/ui/dates';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { Screen } from '@/ui/Screen';
import { useThemeChoice, type ThemeChoice } from '@/ui/theme/themeChoice';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { AnalysisSection } from './AnalysisSection';
import { BudgetAlert } from './BudgetAlert';
import { ExportSection } from './ExportSection';
import { FailuresSection } from './FailuresSection';
import { GesturesSection } from './GesturesSection';
import { NewsSection } from './NewsSection';
import { NotificationSection } from './NotificationSection';
import { SettingsAction } from './SettingsAction';
import { SettingsRow } from './SettingsRow';
import { PENDING_VALUE } from './texts';
import { useStats } from './useStats';

const THEME_CHOICES: readonly SegmentOption<ThemeChoice>[] = [
  { value: 'auto', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

/**
 * Réglages: the budget alert when it is reached, then grouped sections in the order of the
 * settings-screen spec (settings design D7).
 */
export function SettingsScreen() {
  const theme = useTheme();
  const { choice, setChoice } = useThemeChoice();
  const stats = useStats();
  return (
    <Screen testID="settings-screen">
      <View style={{ gap: theme.spacing.xl }}>
        <Fold open={stats.stats?.budget_reached === true} gap={theme.spacing.xl}>
          <BudgetAlert />
        </Fold>
        <ServerSection />
        <AnalysisSection view={stats} />
        <NewsSection />
        <GesturesSection kind="edition" />
        <GesturesSection kind="item" />
        <NotificationSection />
        <FailuresSection />
        <RowGroup title="Apparence">
          <View style={{ padding: theme.spacing.sm }}>
            <ChoiceSegment
              label="Apparence"
              options={THEME_CHOICES}
              selected={choice}
              onChange={setChoice}
            />
          </View>
          <SettingsRow label="Taille du texte" value="Suit le réglage d'iOS" />
        </RowGroup>
        <ExportSection />
        <RowGroup title="Application">
          <SettingsRow label="Version" value={Constants.expoConfig?.version ?? PENDING_VALUE} />
        </RowGroup>
      </View>
    </Screen>
  );
}

/** The server, the last sync, what the copy holds, and « Synchroniser maintenant ». */
function ServerSection() {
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
    <RowGroup title="Serveur">
      <ServerStatus />
      <SettingsRow
        label="Dernière synchro"
        value={lastSuccessMs === null ? 'Jamais' : formatAgo(lastSuccessMs, now)}
      />
      <SettingsRow
        label="Éléments sur l'iPhone"
        value={String(items.value ?? PENDING_VALUE)}
        count={items.value}
      />
      <SettingsAction
        icon="arrow.triangle.2.circlepath"
        label="Synchroniser maintenant"
        busy={disabled}
        disabled={disabled}
        onPress={sync}
      />
    </RowGroup>
  );
}
