import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import {
  cookingStepLabel,
  cookingStepTitle,
  cookingTexts,
  stepPortionsText,
  stepsPortionsText,
  type Portions,
} from '../texts';
import { FicheText } from './FicheText';
import { Ingredients } from './Ingredients';
import type { Ingredient } from './ingredientRuns';
import type { TextEdit } from './inlineText';
import { PortionsControl } from './PortionsControl';

/** The tag of the screen kept awake: only this mode holds it (design D5). */
const KEEP_AWAKE_TAG = 'hippo-cooking';

type Content = {
  ingredients: readonly Ingredient[];
  steps: readonly string[];
  /** The portions of the fiche, shared as its ticks are (recipe-portions design D5). */
  portions: Portions;
  onPortions: (chosen: number) => void;
  /** What the quantities are multiplied by, in the ingredients and in the steps. */
  factor: number;
  editsOf: (plain: string) => readonly TextEdit[];
  /** The ticks of the fiche: the same set, shared (design D4). */
  ticked: ReadonlySet<number>;
  onToggle: (index: number) => void;
  onClose: () => void;
};

type Props = Content & {
  visible: boolean;
};

/**
 * « Pas à pas » (H4, design D5): full screen, the ingredients then one step per page, the screen
 * kept awake while it is shown. On iOS its content stays mounted until the modal is dismissed,
 * which may never be said: the screen is held and released by `visible`, and each opening starts
 * a new content on the ingredients.
 */
export function CookingMode({ visible, ...content }: Props) {
  const [shown, setShown] = useState(visible);
  const [opening, setOpening] = useState(0);
  if (shown !== visible) {
    // Set while drawing, as React advises for a value that follows a prop: no stale page shows.
    setShown(visible);
    if (visible) {
      setOpening(opening + 1);
    }
  }

  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    // A refusal only lets the screen sleep: the mode works without it, and nothing is logged.
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={content.onClose}
    >
      <CookingPages key={opening} {...content} />
    </Modal>
  );
}

function CookingPages({
  ingredients,
  steps,
  portions,
  onPortions,
  factor,
  editsOf,
  ticked,
  onToggle,
  onClose,
}: Content) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pages = useRef<ScrollViewInstance>(null);
  const [chosen, setPage] = useState(0);
  const last = steps.length;
  const madeFor = stepPortionsText(portions);
  // A reanalysis while open may bring fewer steps: the page shown stays among them.
  const page = Math.min(chosen, last);

  const go = (next: number) => {
    setPage(next);
    pages.current?.scrollTo({ x: next * width, animated: true });
  };
  const swiped = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    setPage(Math.min(Math.max(next, 0), last));
  };

  return (
    <View
      testID="cooking-mode"
      style={[
        styles.screen,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom + theme.spacing.lg,
          backgroundColor: theme.colors.background,
        },
      ]}
    >
      <View style={[styles.header, { paddingHorizontal: theme.spacing.lg }]}>
        <View style={styles.side}>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={[styles.close, { minHeight: theme.sizes.target }]}
          >
            <ThemedText color="accent">{cookingTexts.close}</ThemedText>
          </Pressable>
        </View>
        <ThemedText weight="semibold" accessibilityRole="header" style={styles.title}>
          {page === 0 ? cookingTexts.ingredients : cookingStepTitle(page, last)}
        </ThemedText>
        <View style={styles.side} />
      </View>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[styles.dots, { gap: theme.spacing.sm, paddingTop: theme.spacing.xs }]}
      >
        {Array.from({ length: last + 1 }, (_, index) => (
          <View
            key={index}
            style={{
              width: theme.sizes.dot,
              height: theme.sizes.dot,
              borderRadius: theme.radius.pill,
              backgroundColor: index === page ? theme.colors.accent : theme.colors.border,
            }}
          />
        ))}
      </View>
      <ScrollView
        ref={pages}
        testID="cooking-pages"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={swiped}
        style={styles.pages}
      >
        {Array.from({ length: last + 1 }, (_, index) => (
          // Only the page shown is read by VoiceOver: the others are off screen.
          <ScrollView
            key={index}
            importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}
            accessibilityElementsHidden={index !== page}
            style={{ width }}
            contentContainerStyle={{
              gap: theme.spacing.lg,
              paddingHorizontal: theme.spacing.xl,
              paddingVertical: theme.spacing.xl,
            }}
          >
            {index === 0 ? (
              <>
                <PortionsControl portions={portions} onChange={onPortions} />
                <Ingredients
                  ingredients={ingredients}
                  factor={factor}
                  ticked={ticked}
                  onToggle={onToggle}
                />
              </>
            ) : (
              <>
                {madeFor === null ? null : (
                  <ThemedText size="caption" color="textMuted" style={styles.madeFor}>
                    {madeFor}
                  </ThemedText>
                )}
                {factor === 1 ? null : (
                  <ThemedText size="caption" color="textMuted" style={styles.madeFor}>
                    {stepsPortionsText(portions)}
                  </ThemedText>
                )}
                <ThemedText size="callout" weight="bold" color="accent">
                  {cookingStepLabel(index)}
                </ThemedText>
                <FicheText text={steps[index - 1] ?? ''} size="heading" editsOf={editsOf} />
              </>
            )}
          </ScrollView>
        ))}
      </ScrollView>
      <View style={[styles.awake, { gap: theme.spacing.xs, paddingBottom: theme.spacing.sm }]}>
        <Icon name="sun.max" size="caption" />
        <ThemedText size="caption" color="textMuted">
          {cookingTexts.awake}
        </ThemedText>
      </View>
      <View style={[styles.nav, { gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg }]}>
        {page === 0 ? null : (
          <Button
            label={cookingTexts.previous}
            kind="secondary"
            fill="equal"
            onPress={() => go(page - 1)}
          />
        )}
        {page === last ? (
          <Button label={cookingTexts.done} fill="equal" onPress={onClose} />
        ) : (
          <Button label={cookingTexts.next} fill="equal" onPress={() => go(page + 1)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    flex: 1,
    alignItems: 'flex-start',
  },
  close: {
    justifyContent: 'center',
  },
  title: {
    flexShrink: 1,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  pages: {
    flex: 1,
  },
  madeFor: {
    textAlign: 'center',
  },
  awake: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nav: {
    flexDirection: 'row',
  },
});
