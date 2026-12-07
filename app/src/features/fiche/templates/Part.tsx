import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { SectionTitle } from './SectionTitle';

type Props = {
  title: string;
  children: ReactNode;
};

/** A part of a template: its heading, then what it shows. */
export function Part({ title, children }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <SectionTitle title={title} />
      {children}
    </View>
  );
}
