import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { filingTexts } from '../filingTexts';
import { EDGE, type FilingKind } from './FilingKinds';

type Props = {
  kind: FilingKind;
  value: string;
  onChange: (text: string) => void;
  /** The return key: iOS closes the keyboard with it. */
  onReturn: () => void;
};

/** « Chercher ou créer »: one field for the three kinds, emptied from one to the other. */
export function FilingField({ kind, value, onChange, onReturn }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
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
        placeholder={filingTexts.field}
        placeholderTextColor={theme.colors.textMuted}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onReturn}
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
