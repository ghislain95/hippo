import { ThemedText } from '@/ui/ThemedText';

import { useAnchorTitle } from '../Anchor';

type Props = {
  title: string;
  /** A heading inside a part: one size smaller. */
  minor?: boolean;
};

/** A heading of a fiche, read by VoiceOver as one; the « Sommaire » goes to the one of a part. */
export function SectionTitle({ title, minor = false }: Props) {
  const anchor = useAnchorTitle();
  return (
    <ThemedText
      ref={minor ? undefined : anchor}
      size={minor ? 'body' : 'subheading'}
      weight="bold"
      accessibilityRole="header"
    >
      {title}
    </ThemedText>
  );
}
