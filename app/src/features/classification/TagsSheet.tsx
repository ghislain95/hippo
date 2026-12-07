import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { listTags } from '@/features/offline/queries';
import { normaliseTag } from '@/features/offline/tagName';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { Button } from '@/ui/Button';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { correctTexts, removeTagLabel } from './correctTexts';
import { MAX_TAGS, tagToAdd } from './tagChoice';

type Props = {
  selected: readonly string[];
  onChange: (names: string[]) => void;
};

/**
 * The tags choice of the Corriger sheet (F3, RG-58, RG-60): the tags chosen with their ✕, a field
 * whose name is normalised as the server does, five at most, and the existing tags filtered while
 * typing. A step of the sheet: it edits the draft, never writes.
 */
export function TagsSheet({ selected, onChange }: Props) {
  const theme = useTheme();
  const [typed, setTyped] = useState('');
  const tags = useCopyQuery(['correct', 'tags'], listTags);
  const toAdd = tagToAdd(typed, selected);
  const prefix = normaliseTag(typed);
  const existing = (tags.value ?? []).filter(
    (tag) => !selected.includes(tag.name) && tag.name.startsWith(prefix),
  );
  const full = selected.length >= MAX_TAGS;

  const add = (name: string | null) => {
    if (name !== null && tagToAdd(name, selected) === name) {
      onChange([...selected, name]);
      setTyped('');
    }
  };

  return (
    <View style={{ gap: theme.spacing.lg }}>
      {selected.length === 0 ? null : (
        <View testID="chosen-tags" style={[styles.chips, { gap: theme.spacing.sm }]}>
          {selected.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={removeTagLabel(name)}
              onPress={() => onChange(selected.filter((other) => other !== name))}
              style={[
                styles.chip,
                {
                  gap: theme.spacing.xs,
                  minHeight: theme.sizes.target,
                  paddingHorizontal: theme.spacing.md,
                  borderRadius: theme.radius.pill,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surface,
                },
              ]}
            >
              <ThemedText size="callout">{name}</ThemedText>
              <Icon name="xmark" size="caption" />
            </Pressable>
          ))}
        </View>
      )}
      <View style={{ gap: theme.spacing.xs }}>
        <View style={[styles.field, { gap: theme.spacing.sm }]}>
          <TextInput
            accessibilityLabel={correctTexts.addTag}
            placeholder={correctTexts.addTag}
            placeholderTextColor={theme.colors.textMuted}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => add(toAdd)}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            editable={!full}
            style={[
              styles.input,
              {
                minHeight: theme.sizes.target,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.control,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
                color: theme.colors.text,
                fontSize: theme.textSizes.body,
              },
            ]}
          />
          <Button
            label={correctTexts.add}
            kind="secondary"
            disabled={toAdd === null}
            onPress={() => add(toAdd)}
          />
        </View>
        <ThemedText size="caption" color="textMuted">
          {correctTexts.tagsHelp}
        </ThemedText>
      </View>
      {existing.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <ThemedText size="caption" weight="semibold" color="textMuted" accessibilityRole="header">
            {correctTexts.existingTags}
          </ThemedText>
          <View
            testID="existing-tags"
            style={{ borderRadius: theme.radius.control, overflow: 'hidden' }}
          >
            {existing.map((tag) => (
              <ChoiceRow
                key={tag.id}
                label={tag.name}
                count={tag.item_count}
                selected={false}
                disabled={full}
                onPress={() => add(tag.name)}
              />
            ))}
          </View>
        </View>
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
    borderWidth: StyleSheet.hairlineWidth,
  },
  field: {
    alignItems: 'flex-end',
    flexDirection: 'row',
  },
  input: {
    flex: 1,
    borderWidth: 1,
  },
});
