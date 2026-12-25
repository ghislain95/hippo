import { useIsMutating } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { categoryPath } from '@/features/library/itemText';
import { failureReasonOf, headerTexts, menuTexts } from '@/features/fiche/texts';
import { CLASSIFICATION_MUTATION_KEY } from '@/features/classification/useClassificationWrites';
import { FICHE_MUTATION_KEY, useFicheActions } from '@/features/fiche/useFicheActions';
import type { FailedEntry } from '@/features/offline/queries';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { failureTexts, retryLabel } from './texts';

type Props = {
  entry: FailedEntry;
  /** The sync state says « Hors ligne »: « Relancer » waits for the network. */
  offline: boolean;
};

/**
 * One failed item (RG-35, settings design D5): its category or « À trier », its title and the
 * reason of its last error, opening the item; beside it, « Relancer » through the fiche's own
 * network action, the network's note offline, and never anything for a private item (RG-14).
 */
export function FailureRow({ entry, offline }: Props) {
  const theme = useTheme();
  const router = useRouter();
  // A failed item is never deleted from here: nothing to stop on a deletion.
  const actions = useFicheActions(entry.id, () => undefined);
  // One network write at a time for the whole app: every row waits while one is sent.
  const writing =
    useIsMutating({ mutationKey: FICHE_MUTATION_KEY }) +
      useIsMutating({ mutationKey: CLASSIFICATION_MUTATION_KEY }) >
    0;
  // At the accessibility sizes, « Relancer » or its note goes under the item, never cut.
  const stacked = useAccessibilityTextSize();
  const path = categoryPath(entry.category) ?? headerTexts.unsorted;
  const reason = failureReasonOf(entry.lastError);
  return (
    <View
      testID="failure-row"
      style={[
        stacked ? styles.column : styles.row,
        {
          columnGap: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: stacked ? theme.spacing.md : 0,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${entry.title}, ${path}, ${reason}`}
        accessibilityHint={failureTexts.openHint}
        // Closes the sheet and opens the item in Aujourd'hui's stack (settings design D5):
        // `navigate` would stack a second set of tabs over the sheet.
        onPress={() =>
          router.dismissTo({ pathname: '/(tabs)/(today)/item/[id]', params: { id: entry.id } })
        }
        drop={null}
        style={({ pressed }) => [
          stacked ? styles.itemStacked : styles.item,
          {
            gap: theme.spacing.xxs,
            minHeight: theme.sizes.target,
            paddingVertical: theme.spacing.md,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <View style={[styles.path, { gap: theme.spacing.xs }]}>
          {entry.category === null ? null : (
            <CategoryIcon icon={entry.category.icon} colour={entry.category.color} />
          )}
          <ThemedText size="caption" color="textMuted" style={styles.shrink}>
            {path}
          </ThemedText>
        </View>
        <ThemedText>{entry.title}</ThemedText>
        <ThemedText size="caption" color="danger">
          {reason}
        </ThemedText>
      </Pressable>
      <View testID="failure-side" style={stacked ? styles.sideStacked : styles.side}>
        {entry.isPrivate ? (
          <ThemedText size="caption" color="textMuted" style={!stacked && styles.note}>
            {failureTexts.privateItem}
          </ThemedText>
        ) : offline ? (
          <ThemedText size="caption" color="textMuted" style={!stacked && styles.note}>
            {menuTexts.needsNetwork}
          </ThemedText>
        ) : (
          <RetryButton
            label={retryLabel(entry.title)}
            sending={actions.pending === 'retry'}
            disabled={actions.pending !== null || writing}
            onPress={actions.retry}
          />
        )}
      </View>
    </View>
  );
}

type RetryProps = {
  label: string;
  sending: boolean;
  disabled: boolean;
  onPress: () => void;
};

function RetryButton({ label, sending, disabled, onPress }: RetryProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: sending }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={theme.spacing.sm}
      drop={null}
      style={({ pressed }) => ({
        justifyContent: 'center',
        minHeight: theme.sizes.target,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <ThemedText color={disabled ? 'textMuted' : 'accent'} weight="semibold">
        {sending ? failureTexts.sending : failureTexts.retry}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  column: {
    alignItems: 'flex-start',
    flexDirection: 'column',
  },
  item: {
    flex: 1,
  },
  itemStacked: {
    alignSelf: 'stretch',
  },
  path: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  shrink: {
    flexShrink: 1,
  },
  side: {
    alignItems: 'flex-end',
    maxWidth: '40%',
  },
  sideStacked: {
    alignItems: 'flex-start',
  },
  note: {
    textAlign: 'right',
  },
});
