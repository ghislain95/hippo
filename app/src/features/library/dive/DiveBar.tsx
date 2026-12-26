import { Stack } from 'expo-router';

import { ScreenStatusBar } from '@/features/navigation/ScreenStatusBar';
import { headerMenu } from '@/ui/headerIcon';
import { useBarTitles } from '@/ui/largeTitle';
import { useTheme } from '@/ui/theme/useTheme';

import { ON_DIVE } from './light';
import { periodLines, type PeriodLine } from './periodLines';
import type { DiveStop } from './stops';

type Props = {
  /** « Plonger », or the period being crossed. */
  title?: string;
  /** None until the copy answers. */
  stops?: readonly DiveStop[];
  now: number;
  /** By the key of the stop. */
  toStop?: (key: string) => void;
  toSurface?: () => void;
};

const NO_STOP: DiveStop[] = [];
const nowhere = () => undefined;

/**
 * The native bar and the status bar over the water of « Plonger » (dive design D5, D6): ivory at every
 * depth, with the menu of the periods as soon as there are two.
 */
export function DiveBar({
  title = 'Plonger',
  stops = NO_STOP,
  now,
  toStop = nowhere,
  toSurface = nowhere,
}: Props) {
  const theme = useTheme();
  const { headerTitleStyle } = useBarTitles();
  const actionOf = ({ key, title: period }: PeriodLine) => ({
    key,
    title: period,
    onPress: () => toStop(key),
  });
  const menu = () => [
    headerMenu(theme, {
      label: 'Périodes',
      icon: 'calendar',
      colour: ON_DIVE,
      actions: [
        { key: 'surface', title: 'La surface', onPress: toSurface },
        ...periodLines(stops, now).map((line) =>
          'lines' in line
            ? { key: line.key, title: line.title, actions: line.lines.map(actionOf) }
            : actionOf(line),
        ),
      ],
    }),
  ];
  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerTitleStyle: { ...headerTitleStyle, color: ON_DIVE },
          headerTintColor: ON_DIVE,
          // The glass of the items follows it: white under ivory icons, it would hide them.
          headerUserInterfaceStyle: 'dark',
          unstable_headerRightItems: stops.length > 1 ? menu : undefined,
          scrollEdgeEffects: { top: 'hidden' },
        }}
      />
      <ScreenStatusBar ground="dark" />
    </>
  );
}
