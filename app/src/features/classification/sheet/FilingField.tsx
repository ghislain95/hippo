import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { filingTexts } from '../filingTexts';
import { EDGE, type FilingKind } from './FilingKinds';

type Props = {
  kind: FilingKind;
  value: string;
  onChange: (text: string) => void;
  /** The return key: iOS closes the keyboard with it. */
  onReturn: () => void;
  /** Why what is typed cannot be created, said under it. */
  error: string | null;
  /** False while its text is being created. */
  editable: boolean;
};

/** « Chercher ou créer »: one field for the three kinds, emptied from one to the other. */
export function FilingField({ kind, value, onChange, onReturn, error, editable }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  useAnnounced(error);
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View
        style={[
          styles.field,
          {
            gap: theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            borderRadius: theme.radius.pill,
            borderColor: focused ? theme.colors.text : theme.colors.surface,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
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
          onFocus={() => setFocused(true)}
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
      {error === null ? null : (
        <ThemedText size="caption" color="danger" style={{ marginHorizontal: theme.spacing.lg }}>
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    alignItems: 'center',
    borderWidth: EDGE,
    flexDirection: 'row',
  },
  input: {
    flex: 1,
  },
});
