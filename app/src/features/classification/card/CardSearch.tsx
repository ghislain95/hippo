import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { ChosenLayer } from '../ChosenLayer';
import { cardTexts } from './cardTexts';

type Props = {
  value: string;
  onChange: (text: string) => void;
  onFocus: () => void;
  /** Whether it is typed in; false too once it is gone with its tab. */
  onFocused: (focused: boolean) => void;
  editable: boolean;
};

/** « Chercher dans tes catégories », above the tree of the card. */
export function CardSearch({ value, onChange, onFocus, onFocused, editable }: Props) {
  const { colors, radius, sizes, spacing, textSizes } = useTheme();
  const [focused, setFocused] = useState(false);
  const tell = useEffectEvent(onFocused);
  // Its blur too: iOS tells nothing of a field that is taken away.
  useEffect(() => {
    if (focused) {
      tell(true);
      return () => tell(false);
    }
  }, [focused]);
  return (
    <View
      style={[
        styles.field,
        {
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.pill,
          borderColor: colors.surface,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <ChosenLayer
        chosen={focused}
        edge={EDGE}
        style={[styles.edge, { borderRadius: radius.pill, borderColor: colors.text }]}
      />
      <Icon name="magnifyingglass" size="body" />
      <TextInput
        accessibilityLabel={cardTexts.search}
        placeholder={cardTexts.search}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={onChange}
        editable={editable}
        onFocus={() => {
          onFocus();
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        // The name typed is the one wanted, not the word iOS would put in its place.
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="done"
        style={[
          styles.input,
          {
            minHeight: sizes.target,
            paddingVertical: spacing.sm,
            color: colors.text,
            fontSize: textSizes.body,
          },
        ]}
      />
    </View>
  );
}

const EDGE = 1.5;

const styles = StyleSheet.create({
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
