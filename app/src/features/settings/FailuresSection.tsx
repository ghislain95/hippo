import { View } from 'react-native';

import { listFailed } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { FailureRow } from './FailureRow';
import { SettingsSection } from './SettingsSection';
import { failuresTitle, failureTexts } from './texts';

/**
 * « Échecs · N » (RG-35, RG-97, settings design D5): the failed items of the copy, offline too,
 * followed by each sync; « Aucun échec. » without any.
 */
export function FailuresSection() {
  const theme = useTheme();
  const failed = useCopyQuery(['failed'], listFailed);
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const entries = failed.value ?? [];
  return (
    <SettingsSection
      title={failuresTitle(entries.length)}
      footnote={entries.length === 0 ? null : failureTexts.footnote}
    >
      {entries.length === 0 ? (
        <View
          style={{
            justifyContent: 'center',
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
          }}
        >
          <ThemedText color="textMuted">
            {failed.value === undefined ? '–' : failureTexts.none}
          </ThemedText>
        </View>
      ) : (
        entries.map((entry) => <FailureRow key={entry.id} entry={entry} offline={offline} />)
      )}
    </SettingsSection>
  );
}
