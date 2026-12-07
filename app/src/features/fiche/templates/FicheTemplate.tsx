import { useMemo } from 'react';

import { FallbackTemplate } from './FallbackTemplate';
import { GenericTemplate } from './GenericTemplate';
import { NoteTemplate } from './NoteTemplate';
import { PlaceTemplate } from './PlaceTemplate';
import { RecipeTemplate } from './RecipeTemplate';
import { ResourceTemplate } from './ResourceTemplate';
import { TechArticleTemplate } from './TechArticleTemplate';
import { templateFor } from './templateFor';
import { TipTemplate } from './TipTemplate';
import { TutorialTemplate } from './TutorialTemplate';

/**
 * The template of a fiche, or the fallback (item-fiche design D10, fiche-templates D1). It shows;
 * it never interprets.
 */
export function FicheTemplate({ fiche }: { fiche: unknown }) {
  const choice = useMemo(() => templateFor(fiche), [fiche]);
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
      return <RecipeTemplate fiche={choice.fiche} />;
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
