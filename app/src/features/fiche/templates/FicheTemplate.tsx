import { useMemo } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { ExtraSections } from './ExtraSections';
import { FallbackTemplate } from './FallbackTemplate';
import { GenericTemplate } from './GenericTemplate';
import { NoteTemplate } from './NoteTemplate';
import { PlaceTemplate } from './PlaceTemplate';
import { RecipeTemplate, type RecipeContext } from './RecipeTemplate';
import { ResourceTemplate } from './ResourceTemplate';
import { TechArticleTemplate } from './TechArticleTemplate';
import { templateFor, type TemplateChoice } from './templateFor';
import { TipTemplate } from './TipTemplate';
import { TutorialTemplate } from './TutorialTemplate';

/**
 * The template of a fiche, or the fallback (item-fiche design D10, fiche-templates D1), then its
 * free sections, whatever the template (RG-103). It shows; it never interprets.
 */
export function FicheTemplate({ fiche, ...context }: { fiche: unknown } & RecipeContext) {
  const theme = useTheme();
  const choice = useMemo(() => templateFor(fiche), [fiche]);
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <ChosenTemplate choice={choice} {...context} />
      <ExtraSections sections={extraSectionsOf(choice)} />
    </View>
  );
}

/** The free sections of a fiche; the other templates have sections of their own. */
function extraSectionsOf(choice: TemplateChoice) {
  switch (choice.kind) {
    case 'tutorial':
    case 'tip':
    case 'recipe':
    case 'place':
    case 'resource':
    case 'note':
      return choice.fiche.extra_sections;
    case 'tech_article':
    case 'generic':
    case 'fallback':
      return undefined;
  }
}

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
