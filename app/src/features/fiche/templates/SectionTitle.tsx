import { ThemedText } from '@/ui/ThemedText';

type Props = {
  title: string;
  /** A heading inside a part: one size smaller. */
  minor?: boolean;
};

/** A heading of a template, read by VoiceOver as one. */
export function SectionTitle({ title, minor = false }: Props) {
  return (
    <ThemedText size={minor ? 'body' : 'subheading'} weight="bold" accessibilityRole="header">
      {title}
    </ThemedText>
  );
}
