import { View } from 'react-native';

import { countItems } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useSyncSelector, useSyncState } from '@/features/offline/useSyncState';
import { Fold } from '@/ui/motion/Fold';
import { Screen } from '@/ui/Screen';
import { useTheme } from '@/ui/theme/useTheme';

import { AppearanceSection } from './AppearanceSection';
import { ApplicationSection } from './ApplicationSection';
import { BudgetAlert } from './BudgetAlert';
import { FailuresSection } from './FailuresSection';
import { GesturesSection } from './GesturesSection';
import { LogCard } from './LogCard';
import { MorningSection } from './MorningSection';
import { TanksSection } from './TanksSection';
import { useStats } from './useStats';

/**
 * Réglages: the budget alert when it is reached, the state of the copy, the two tanks, then the groups of
 * rows in the order of the settings-screen spec (bare-screens design D5). A sheet: its surfaces are flat.
 */
export function SettingsScreen() {
  const theme = useTheme();
  const stats = useStats();
  return (
    <Screen testID="settings-screen">
      <View style={{ gap: theme.spacing.xl }}>
        <Fold open={stats.stats?.budget_reached === true} gap={theme.spacing.xl}>
          <BudgetAlert />
        </Fold>
        <View style={{ gap: theme.spacing.md }}>
          <CopyState />
          <TanksSection view={stats} />
        </View>
        <MorningSection />
        <GesturesSection />
        <FailuresSection />
        <AppearanceSection />
        <Application />
      </View>
    </Screen>
  );
}

/** What follows the sync is drawn apart: the rest of the screen is not, at each page received. */
function CopyState() {
  const state = useSyncState();
  return <LogCard state={state} items={useItemCount()} />;
}

function Application() {
  const lastSuccessMs = useSyncSelector((state) => state.lastSuccessMs);
  return <ApplicationSection lastSuccessMs={lastSuccessMs} items={useItemCount()} />;
}

const useItemCount = () => useCopyQuery(['count'], (db) => countItems(db)).value;
