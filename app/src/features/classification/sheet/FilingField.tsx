import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { ChosenLayer } from '../ChosenLayer';
import { filingTexts } from '../filingTexts';
import { EDGE, type FilingKind } from './FilingKinds';

type Props = {
  kind: FilingKind;
  value: string;
  onChange: (text: string) => void;
  onFocus: () => void;
  /** The return key: iOS closes the keyboard with it. */
  onReturn: () => void;
  /** Why what is typed cannot be created, said under it. */
  error: string | null;
  /** False while its text is being created. */
  editable: boolean;
  /** « Nouvelle », beside it: opens the card of a new category; undefined for another kind. */
  onNew?: () => void;
  /** « Nouvelle » is muted, and does nothing. */
  disabled: boolean;
};

/**
 * « Chercher ou créer »: one field for the three kinds, emptied from one to the other, and « Nouvelle » at
 * its end, or under it at the accessibility sizes, for a category.
 */
export function FilingField({
  kind,
  value,
  onChange,
  onFocus,
  onReturn,
  error,
  editable,
  onNew,
  disabled,
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const [focused, setFocused] = useState(false);
  const colour = disabled ? 'textMuted' : 'accent';
  useAnnounced(error);
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View style={[large ? styles.column : styles.line, { gap: theme.spacing.sm }]}>
        <View
          style={[
            styles.field,
            large ? null : styles.beside,
            {
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.lg,
              borderRadius: theme.radius.pill,
              borderColor: theme.colors.surface,
              backgroundColor: theme.colors.surface,
            },
          ]}
        >
          <ChosenLayer
            chosen={focused}
            edge={EDGE}
            style={[
              styles.edge,
              { borderRadius: theme.radius.pill, borderColor: theme.colors.text },
            ]}
          />
          <Icon name="magnifyingglass" size="body" />
          <TextInput
            accessibilityLabel={filingTexts.field}
            accessibilityHint={error ?? undefined}
            placeholder={filingTexts.field}
            placeholderTextColor={theme.colors.textMuted}
            value={value}
            onChangeText={onChange}
            onSubmitEditing={onReturn}
            editable={editable}
            onFocus={() => {
              onFocus();
              setFocused(true);
            }}
            onBlur={() => setFocused(false)}
            // The name typed is the one wanted, not the word iOS would put in its place.
            autoCorrect={false}
            autoCapitalize={kind === 'tags' ? 'none' : 'sentences'}
            clearButtonMode="while-editing"
            returnKeyType="done"
            style={[
              styles.input,
              {
                minHeight: theme.sizes.target,
                paddingVertical: theme.spacing.sm,
                color: theme.colors.text,
                fontSize: theme.textSizes.body,
              },
            ]}
          />
        </View>
        {onNew === undefined ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filingTexts.newCategory}
            disabled={disabled}
            onPress={onNew}
            style={({ pressed }) => [
              styles.new,
              {
                gap: theme.spacing.xs,
                minHeight: theme.sizes.target + 2 * EDGE,
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radius.pill,
                backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
              },
            ]}
          >
            <Icon name="plus" size="callout" color={colour} />
            <ThemedText size="callout" weight="semibold" color={colour}>
              {filingTexts.newShort}
            </ThemedText>
          </Pressable>
        )}
      </View>
      {/* At once: the head it is in is measured, and the list follows its height (`useShownRow`). */}
      {error === null ? null : (
        <ThemedText size="caption" color="danger" style={{ marginHorizontal: theme.spacing.lg }}>
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'stretch',
    flexDirection: 'row',
  },
  column: {
    flexDirection: 'column',
  },
  beside: {
    flex: 1,
  },
  new: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  field: {
    alignItems: 'center',
    borderWidth: EDGE,
    flexDirection: 'row',
  },
  edge: {
    borderWidth: EDGE,
  },
  input: {
    flex: 1,
  },
});
