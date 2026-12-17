import type { Ref } from 'react';
import { Pressable, StyleSheet, Switch, View, type ViewInstance } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { RowTexts, type RowContent } from './RowTexts';
import { newsTexts } from './texts';
import { useAsked } from './useAsked';

type Props = RowContent & {
  /** What VoiceOver calls the switch: the name of its source. */
  switchLabel: string;
  on: boolean;
  /** Answers whether the change was made: refused, the switch goes back. */
  onChange: (on: boolean) => Promise<boolean>;
  /** What the texts open, and how VoiceOver reads them then. */
  onOpen?: () => void;
  label: string;
  /** The switch, to give it VoiceOver's focus. */
  ref?: Ref<ViewInstance>;
};

/**
 * A source with its switch. The switch is a target of its own, 44 points high, which draws the one
 * of iOS: that one is 31 points high, and moves before its change is accepted.
 */
export function SwitchRow({
  switchLabel,
  on,
  onChange,
  onOpen,
  label,
  disabled = false,
  ref,
  ...content
}: Props) {
  const theme = useTheme();
  // At the accessibility sizes, the switch goes under the name, which keeps its words whole.
  const large = useAccessibilityTextSize();
  const { shown, waiting, toggle } = useAsked(on, onChange);
  const padding = {
    minHeight: theme.sizes.target,
    paddingLeft: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  };
  const texts = <RowTexts {...content} />;
  return (
    <View style={large ? null : styles.row}>
      {onOpen === undefined ? (
        // Read with the switch, unless it tells more than the name.
        <View
          accessible={label !== switchLabel}
          accessibilityRole="text"
          accessibilityLabel={label}
          style={[styles.texts, padding, large && { paddingRight: theme.spacing.lg }]}
        >
          {texts}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={newsTexts.opensSource}
          onPress={onOpen}
          style={({ pressed }) => [
            styles.texts,
            padding,
            large && { paddingRight: theme.spacing.lg },
            { backgroundColor: pressed ? theme.colors.border : undefined },
          ]}
        >
          {texts}
        </Pressable>
      )}
      <Pressable
        ref={ref}
        accessibilityRole="switch"
        accessibilityLabel={switchLabel}
        accessibilityState={{ checked: shown, disabled, busy: waiting }}
        disabled={disabled}
        onPress={toggle}
        style={[
          styles.switch,
          { minHeight: theme.sizes.target, paddingHorizontal: theme.spacing.lg },
          large && { alignItems: 'flex-start', paddingBottom: theme.spacing.md },
        ]}
      >
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch value={shown} disabled={disabled} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'stretch',
    flexDirection: 'row',
  },
  texts: {
    flexGrow: 1,
    flexShrink: 1,
    justifyContent: 'center',
  },
  switch: {
    justifyContent: 'center',
  },
});
