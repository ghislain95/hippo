import { useMemo } from 'react';

import { FallbackTemplate } from './FallbackTemplate';
import { GenericTemplate } from './GenericTemplate';
import { TechArticleTemplate } from './TechArticleTemplate';
import { templateFor } from './templateFor';
import { TutorialTemplate } from './TutorialTemplate';

/** The template of a fiche, or the fallback (design D10). It shows; it never interprets. */
export function FicheTemplate({ fiche }: { fiche: unknown }) {
  const choice = useMemo(() => templateFor(fiche), [fiche]);
  switch (choice.kind) {
    case 'tech_article':
      return <TechArticleTemplate fiche={choice.fiche} />;
    case 'tutorial':
      return <TutorialTemplate fiche={choice.fiche} />;
    case 'generic':
      return <GenericTemplate fiche={choice.fiche} />;
    case 'fallback':
      return <FallbackTemplate fiche={choice.fiche} />;
  }
}
