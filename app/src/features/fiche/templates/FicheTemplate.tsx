import { memo, useMemo } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import type { ShownFiche } from '@/features/offline/passages';
import { RevealColumn } from '@/ui/motion/Reveal';
import { useTheme } from '@/ui/theme/useTheme';

import { rowsOf } from '../editing/passageRows';
import { ExtraSections } from './ExtraSections';
import { FallbackTemplate } from './FallbackTemplate';
import { GenericTemplate } from './GenericTemplate';
import { NoteTemplate } from './NoteTemplate';
import { PlaceTemplate } from './PlaceTemplate';
import { RecipeTemplate, type RecipeContext } from './RecipeTemplate';
import { ResourceTemplate } from './ResourceTemplate';
import { RowsContext } from './rows';
import { TechArticleTemplate } from './TechArticleTemplate';
import { extraSectionsOf, templateFor, type TemplateChoice } from './templateFor';
import { TipTemplate } from './TipTemplate';
import { TutorialTemplate } from './TutorialTemplate';

/**
 * The template of a fiche, or the fallback (item-fiche design D10, fiche-templates D1), then its free
 * sections, whatever the template (RG-103), as its user changed them (RG-164). It shows; it never
 * interprets. One column: each part is its child, so that the place of a section is one addition away
 * (fiche-redesign design D5).
 * Memoised: neither a scroll nor what the screen lays over the fiche draws it again (D7).
 */
export const FicheTemplate = memo(function FicheTemplate({
  shown,
  onLayout,
  ...context
}: { shown: ShownFiche; onLayout: (event: LayoutChangeEvent) => void } & RecipeContext) {
  const theme = useTheme();
  const choice = useMemo(() => templateFor(shown.fiche), [shown]);
  const rows = useMemo(() => rowsOf(shown), [shown]);
  return (
    <RowsContext.Provider value={rows}>
      <RevealColumn testID="fiche-template" onLayout={onLayout} style={{ gap: theme.spacing.xl }}>
        <ChosenTemplate choice={choice} shown={shown} {...context} />
        <ExtraSections sections={extraSectionsOf(choice)} />
      </RevealColumn>
    </RowsContext.Provider>
  );
});

function ChosenTemplate({
  choice,
  shown: { hippo, keys },
  ...context
}: { choice: TemplateChoice; shown: ShownFiche } & RecipeContext) {
  switch (choice.kind) {
    case 'tech_article':
      return <TechArticleTemplate fiche={choice.fiche} />;
    case 'tutorial':
      // What the user changes keeps the format of the fiche: the one of Hippo has the same.
      return <TutorialTemplate fiche={choice.fiche} hippo={hippo as typeof choice.fiche} />;
    case 'generic':
      return <GenericTemplate fiche={choice.fiche} />;
    case 'tip':
      return <TipTemplate fiche={choice.fiche} />;
    case 'recipe':
      return (
        <RecipeTemplate
          fiche={choice.fiche}
          hippo={hippo as typeof choice.fiche}
          keys={keys}
          {...context}
        />
      );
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
