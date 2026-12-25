import { View } from 'react-native';

import { InkStroke } from '@/ui/art/InkStroke';
import { Title } from '@/ui/Title';

import { useAnchorTitle } from '../Anchor';

type Props = {
  title: string;
  /** A heading inside a part: one size smaller, without a stroke. */
  minor?: boolean;
};

/**
 * A heading of a fiche, read by VoiceOver as one; the « Sommaire » goes to the one of a part, which
 * rises as its part enters, a stroke of ink under it (touch-and-depth design D4, D5).
 */
export function SectionTitle({ title, minor = false }: Props) {
  const anchor = useAnchorTitle();
  if (minor) {
    return (
      <Title size="body" accessibilityRole="header">
        {title}
      </Title>
    );
  }
  return (
    <View>
      <Title ref={anchor} size="subheading" accessibilityRole="header" rises="part">
        {title}
      </Title>
      <InkStroke />
    </View>
  );
}
