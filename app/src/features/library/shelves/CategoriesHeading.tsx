import type { Ref } from 'react';
import { StyleSheet, View, type TextInstance, type ViewInstance } from 'react-native';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import { LineButton } from './LineButton';

type Props = {
  /** Its place, for « Tout replier », which brings it back in sight. */
  ref?: Ref<ViewInstance>;
  /** What VoiceOver finds of it, for the same. */
  title?: Ref<TextInstance>;
  /** Opens « Organiser »; undefined when there is nothing to arrange. */
  onArrange?: () => void;
  /** While a management write waits. */
  arrangeDisabled?: boolean;
  /** Opens the card of a new root. */
  onNew: () => void;
};

/**
 * « Catégories », and at its right « Organiser », then the plus that creates one (category-card design
 * D9). The same whatever is unfolded under it: nothing above a row just touched moves it.
 */
export function CategoriesHeading({
  ref,
  title,
  onArrange,
  arrangeDisabled = false,
  onNew,
}: Props) {
  const theme = useTheme();
  return (
    <View
      ref={ref}
      testID="categories-heading"
      style={[
        styles.heading,
        {
          columnGap: theme.spacing.md,
          minHeight: theme.sizes.target,
          marginHorizontal: theme.spacing.xs,
        },
      ]}
    >
      <Title ref={title} size="subheading" accessibilityRole="header">
        Catégories
      </Title>
      <View style={[styles.buttons, { columnGap: theme.spacing.md }]}>
        {onArrange === undefined ? null : (
          <LineButton label="Organiser" disabled={arrangeDisabled} onPress={onArrange} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nouvelle catégorie"
          drop={null}
          onPress={onNew}
          style={({ pressed }) => [
            styles.new,
            {
              minWidth: theme.sizes.target,
              minHeight: theme.sizes.target,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <View
            style={{
              padding: theme.spacing.sm,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.action,
            }}
          >
            <Icon name="plus" size="callout" tintColor={theme.onAction} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  buttons: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  new: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
