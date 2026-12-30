import { Stack } from 'expo-router';
import { memo } from 'react';

import { ScreenStatusBar } from '@/features/navigation/ScreenStatusBar';
import { ON_WATER, type Look } from '@/features/today/scene/moments';
import { headerMenu } from '@/ui/headerIcon';
import { useBarTitles } from '@/ui/largeTitle';
import { useTheme } from '@/ui/theme/useTheme';

import { listTexts } from './texts';

export type SeaMenu = {
  /** « Vider la liste » has something to remove. */
  canEmpty: boolean;
  onEmpty: () => void;
};

/** Of the look of the sky, what the bar takes; none without the sea: it is a plain bar over the page. */
type Props = SeaMenu &
  Partial<Pick<Look, 'ground' | 'written'>> & {
    /** The strip under it has turned to water. */
    onWater?: boolean;
  };

/**
 * The native bar and the clock over the sea of the list (bare-screens design D2), in the colours of its sky,
 * then of its water. Its title is there from the start, unseen over the sky, where the sea says what the
 * list is: VoiceOver reads it, and the next screen has it on its way back.
 */
export const SeaBar = memo(function SeaBar({
  ground: sky,
  written,
  onWater = false,
  canEmpty,
  onEmpty,
}: Props) {
  const theme = useTheme();
  const { headerTitleStyle } = useBarTitles();
  const over = sky !== undefined;
  const ground = over && onWater ? 'dark' : sky;
  const colour = over && onWater ? ON_WATER : written;
  return (
    <>
      <Stack.Screen
        options={{
          // Each time, what is left out would stay as it was.
          headerTransparent: over,
          scrollEdgeEffects: over ? { top: 'hidden' } : undefined,
          headerTitleStyle: {
            ...headerTitleStyle,
            color: over ? (onWater ? ON_WATER : 'transparent') : theme.colors.text,
          },
          // The way back.
          headerTintColor: colour,
          // The glass of the items follows it: white under ivory icons, it would hide them.
          headerUserInterfaceStyle: ground,
          unstable_headerRightItems: () => [
            headerMenu(theme, {
              label: listTexts.more,
              colour,
              actions: [
                {
                  key: 'empty',
                  title: listTexts.empty,
                  icon: 'trash',
                  destructive: true,
                  disabled: !canEmpty,
                  onPress: onEmpty,
                },
              ],
            }),
          ],
        }}
      />
      {ground === undefined ? null : <ScreenStatusBar ground={ground} />}
    </>
  );
});
