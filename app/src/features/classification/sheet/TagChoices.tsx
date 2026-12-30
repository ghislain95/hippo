import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { CreationRow } from '@/ui/CreationRow';
import { FormSection } from '@/ui/FormSection';
import { Icon } from '@/ui/Icon';
import { Arrival } from '@/ui/motion/Arrival';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

import { createLabel, filingTexts, notFound, takeOutLabel } from '../filingTexts';
import { MAX_TAGS } from '../tagChoice';
import { useArrivals } from '../useArrivals';

type Props = {
  /** The tags of the draft. */
  chosen: readonly string[];
  /** Those that exist and are not chosen, filtered by the field. */
  existing: readonly components['schemas']['Tag'][];
  /** What the text typed adds, normalised, when no tag has this name; null otherwise. */
  created: string | null;
  /** The field is typed in: another list at each letter, there at once. */
  searches?: boolean;
  /** Nothing has what is typed. */
  missing: boolean;
  onAdd: (name: string) => void;
  onTakeOut: (name: string) => void;
  /** Nothing is chosen while the sheet writes. */
  disabled: boolean;
};

/**
 * « Tags » in « Ranger » (RG-58, RG-60): those of the draft with their ✕, five at most, then those that
 * exist. A new one is made by the write of the item, never on its own: it needs no server here.
 */
export function TagChoices({
  chosen,
  existing,
  created,
  searches = false,
  missing,
  onAdd,
  onTakeOut,
  disabled,
}: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  const arrivals = useArrivals();
  const full = chosen.length >= MAX_TAGS;
  const aside = { marginHorizontal: theme.spacing.lg };
  return (
    <View style={{ gap: theme.spacing.lg }}>
      <View style={{ gap: theme.spacing.sm }}>
        <Fold open={chosen.length > 0} gap={theme.spacing.sm}>
          <View testID="chosen-tags" style={[styles.chips, { gap: theme.spacing.sm }]}>
            {chosen.map((name) => (
              <Arrival key={name} {...arrivals} style={styles.whole}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={takeOutLabel(name)}
                  disabled={disabled}
                  onPress={() => onTakeOut(name)}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      gap: theme.spacing.sm,
                      minHeight: theme.sizes.target,
                      paddingHorizontal: theme.spacing.lg,
                      paddingVertical: theme.spacing.sm,
                      borderRadius,
                      backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
                    },
                  ]}
                >
                  <ThemedText
                    size="callout"
                    weight="semibold"
                    color={disabled ? 'textMuted' : 'text'}
                    style={styles.name}
                  >
                    {name}
                  </ThemedText>
                  <Icon name="xmark" size="caption" />
                </Pressable>
              </Arrival>
            ))}
          </View>
        </Fold>
        <ThemedText size="caption" color="textMuted" style={aside}>
          {filingTexts.tagsHelp}
        </ThemedText>
      </View>
      {existing.length === 0 ? null : (
        <FormSection title={filingTexts.existingTags}>
          <View testID="existing-tags">
            <FoldRows key={searches ? 'found' : 'all'} still={searches}>
              {existing.map((tag) => (
                <ChoiceRow
                  key={tag.id}
                  label={tag.name}
                  count={tag.item_count}
                  selected={false}
                  disabled={full || disabled}
                  onPress={() => onAdd(tag.name)}
                />
              ))}
            </FoldRows>
          </View>
        </FormSection>
      )}
      {missing ? (
        <ThemedText color="textMuted" style={aside}>
          {notFound.tags}
        </ThemedText>
      ) : null}
      {created === null ? null : (
        <FormSection>
          <CreationRow
            label={createLabel(created)}
            first
            disabled={disabled}
            onPress={() => onAdd(created)}
          />
        </FormSection>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  whole: {
    maxWidth: '100%',
  },
  // Beside its cross, a long name goes on another line at the largest text sizes.
  name: {
    flexShrink: 1,
  },
});
