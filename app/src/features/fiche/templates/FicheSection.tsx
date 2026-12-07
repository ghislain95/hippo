import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useTheme } from '@/ui/theme/useTheme';

import { CodeBlock } from '../CodeBlock';
import { FicheText } from './FicheText';
import { SectionTitle } from './SectionTitle';

type Section = components['schemas']['FicheSection'];

type Props = {
  section: Section;
};

/** A section of a fiche: its heading, its text, then its code blocks in their order. */
export function FicheSection({ section }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <SectionTitle title={section.heading} />
      <FicheText text={section.body} />
      {(section.code ?? []).map((block, index) => (
        <CodeBlock
          key={index}
          language={block.language}
          code={block.code}
          caption={block.caption}
        />
      ))}
    </View>
  );
}
