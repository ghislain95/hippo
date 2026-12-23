import type { ReactNode } from 'react';

import { useTheme } from '@/ui/theme/useTheme';

import { Anchor } from '../Anchor';
import { SectionTitle } from './SectionTitle';

type Props = {
  /** Its key in `outlineOf`: the field it shows. */
  id: string;
  title: string;
  children: ReactNode;
};

/** A section of a template: its heading, then what it shows. */
export function Part({ id, title, children }: Props) {
  const theme = useTheme();
  return (
    <Anchor id={id} style={{ gap: theme.spacing.sm }}>
      <SectionTitle title={title} />
      {children}
    </Anchor>
  );
}
