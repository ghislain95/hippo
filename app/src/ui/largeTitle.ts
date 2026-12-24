import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { useTheme } from './theme/useTheme';

/** The largest standard text size of iOS; beyond, its accessibility sizes. */
const LARGEST_STANDARD = 1.353;

/**
 * The size of the large title at a text size of iOS, from `standard`, its size at the standard one.
 * iOS draws a large title of ours at the size given, whatever the setting: this grows as its own
 * does, from 34 to 40 points over the standard sizes, then up to 60 (art-direction design D5).
 */
export function largeTitleSize(standard: number, fontScale: number): number {
  const upTo = 0.5 * (Math.min(fontScale, LARGEST_STANDARD) - 1);
  const beyond = 0.266 * Math.max(fontScale - LARGEST_STANDARD, 0);
  return Math.round(standard * (1 + upTo + beyond));
}

/**
 * The titles of the native bars in the title font, for the `screenOptions` of a stack. The small one
 * does not follow the text size: iOS does not scale its own either. No colour: iOS adapts its own to
 * the glass of the bar.
 */
export function useBarTitles() {
  const { fonts, titleSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  return useMemo(() => {
    const title = { fontFamily: fonts.title, fontWeight: '700' } as const;
    return {
      headerTitleStyle: { ...title, fontSize: titleSizes.body },
      headerLargeTitleStyle: { ...title, fontSize: largeTitleSize(titleSizes.large, fontScale) },
    };
  }, [fonts, titleSizes, fontScale]);
}
