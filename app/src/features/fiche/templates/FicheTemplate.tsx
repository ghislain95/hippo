import { memo, useMemo } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { RevealColumn } from '@/ui/motion/Reveal';
import { useTheme } from '@/ui/theme/useTheme';

import { ExtraSections } from './ExtraSections';
import { FallbackTemplate } from './FallbackTemplate';
import { GenericTemplate } from './GenericTemplate';
import { NoteTemplate } from './NoteTemplate';
import { PlaceTemplate } from './PlaceTemplate';
import { RecipeTemplate, type RecipeContext } from './RecipeTemplate';
import { ResourceTemplate } from './ResourceTemplate';
import { TechArticleTemplate } from './TechArticleTemplate';
import { extraSectionsOf, templateFor, type TemplateChoice } from './templateFor';
import { TipTemplate } from './TipTemplate';
import { TutorialTemplate } from './TutorialTemplate';

/**
 * The template of a fiche, or the fallback (item-fiche design D10, fiche-templates D1), then its
 * free sections, whatever the template (RG-103). It shows; it never interprets. One column: each part
 * is its child, so that the place of a section is one addition away (fiche-redesign design D5).
 * Memoised: neither a scroll nor what the screen lays over the fiche draws it again (D7).
 */
export const FicheTemplate = memo(function FicheTemplate({
  fiche,
  onLayout,
  ...context
}: { fiche: unknown; onLayout: (event: LayoutChangeEvent) => void } & RecipeContext) {
  const theme = useTheme();
  const choice = useMemo(() => templateFor(fiche), [fiche]);
  return (
    <RevealColumn testID="fiche-template" onLayout={onLayout} style={{ gap: theme.spacing.xl }}>
      <ChosenTemplate choice={choice} {...context} />
      <ExtraSections sections={extraSectionsOf(choice)} />
    </RevealColumn>
  );
});

function ChosenTemplate({ choice, ...context }: { choice: TemplateChoice } & RecipeContext) {
  switch (choice.kind) {
    case 'tech_article':
      return <TechArticleTemplate fiche={choice.fiche} />;
    case 'tutorial':
      return <TutorialTemplate fiche={choice.fiche} />;
    case 'generic':
      return <GenericTemplate fiche={choice.fiche} />;
    case 'tip':
      return <TipTemplate fiche={choice.fiche} />;
    case 'recipe':
      return <RecipeTemplate fiche={choice.fiche} {...context} />;
    case 'place':
      return <PlaceTemplate fiche={choice.fiche} />;
    case 'resource':
      return <ResourceTemplate fiche={choice.fiche} />;
    case 'note':
      return <NoteTemplate fiche={choice.fiche} />;
    case 'fallback':
      return <FallbackTemplate fiche={choice.fiche} />;
  }
}
