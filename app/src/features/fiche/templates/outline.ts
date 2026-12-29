// What a fiche says first and the sections it shows (review-deck design D5), for a card that does
// not draw it whole. Follows the templates beside it: `outline.test.tsx` compares both. Pure.
import type { components } from '@/api/schema.gen';

import { isShown, recipeSizeText, templateTexts } from '../texts';
import { plainText } from './inlineText';
import { extraSectionsOf, type TemplateChoice } from './templateFor';

type Section = components['schemas']['FicheSection'];

/** A titled part of a fiche. Its key is its identity inside one fiche: two may have one title. */
export type OutlineEntry = { key: string; title: string };

export type Outline = {
  /** The field the fiche puts first, as it is read; null without one. */
  essential: string | null;
  /**
   * The titled sections the fiche shows, in the order of the screen, the essential left out: what
   * the « Sommaire » lists. The key is the field it shows, or its rank.
   */
  sections: OutlineEntry[];
};

const NOTHING: Outline = { essential: null, sections: [] };

export function outlineOf(choice: TemplateChoice): Outline {
  const { essential, sections } = chosenOutline(choice);
  const text = essential?.trim() ?? '';
  return {
    essential: text === '' ? null : text,
    sections: [...sections, ...ranked('extra', extraSectionsOf(choice) ?? [])],
  };
}

/** The outline of a template, its free sections left out: a `case` per template. */
function chosenOutline(choice: TemplateChoice): Outline {
  switch (choice.kind) {
    case 'tech_article': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.tldr),
        sections: [
          ...titled('key_changes', templateTexts.keyChanges, fiche.key_changes),
          ...ranked('section', fiche.details),
          ...titled('pitfalls', templateTexts.pitfalls, fiche.pitfalls),
          ...titled('links', templateTexts.links, fiche.links),
        ],
      };
    }
    case 'tutorial': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.goal),
        sections: [
          ...titled('prerequisites', templateTexts.prerequisites, fiche.prerequisites),
          ...titled('steps', templateTexts.steps, fiche.steps.filter(isFilled)),
          ...titled('expected_result', templateTexts.expectedResult, fiche.expected_result),
          ...titled('troubleshooting', templateTexts.troubleshooting, fiche.troubleshooting),
        ],
      };
    }
    case 'tip': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.tip),
        sections: [
          ...titled('warnings', templateTexts.warnings, fiche.warnings),
          ...titled('materials', templateTexts.materials, fiche.materials),
          ...titled('steps', templateTexts.steps, fiche.steps),
        ],
      };
    }
    case 'recipe': {
      const { fiche } = choice;
      return {
        // A recipe has no summary: its size stands for it.
        essential: recipeSizeText({
          servings: plainText(fiche.servings ?? ''),
          ingredients: fiche.ingredients.length,
          steps: fiche.steps.length,
        }),
        sections: [
          ...titled('ingredients', templateTexts.ingredients, fiche.ingredients),
          ...titled('steps', templateTexts.steps, fiche.steps),
          ...titled('tips', templateTexts.tips, fiche.tips),
        ],
      };
    }
    case 'place': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.what_to_do),
        sections: [
          ...titled('practical_info', templateTexts.practicalInfo, fiche.practical_info),
          ...titled('best_time', templateTexts.bestTime, fiche.best_time),
          ...titled('website', templateTexts.website, fiche.website),
        ],
      };
    }
    case 'resource': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.what_it_is),
        sections: [
          ...titled('use_cases', templateTexts.useCases, fiche.use_cases),
          ...titled('when_to_use', templateTexts.whenToUse, fiche.when_to_use),
          ...titled('alternatives', templateTexts.alternatives, fiche.alternatives),
        ],
      };
    }
    case 'note': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.idea),
        sections: [
          ...titled('key_points', templateTexts.keyPoints, fiche.key_points),
          ...titled('leads', templateTexts.leads, fiche.leads),
        ],
      };
    }
    case 'generic': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.summary),
        sections: [
          ...titled('key_points', templateTexts.keyPoints, fiche.key_points),
          ...ranked('section', fiche.sections),
        ],
      };
    }
    case 'fallback':
      return NOTHING;
  }
}

/** A section with its title, unless it is an empty list or a missing value (RG-42). */
function titled(
  key: string,
  title: string,
  content: readonly unknown[] | string | object | null,
): OutlineEntry[] {
  return content === null || (Array.isArray(content) && content.length === 0)
    ? []
    : [{ key, title }];
}

/** The sections the AI titled itself, by their rank in the fiche. */
function ranked(kind: 'section' | 'extra', sections: readonly Section[]): OutlineEntry[] {
  return sections.flatMap((section, index) =>
    isFilled(section) ? [{ key: `${kind}:${index}`, title: section.heading }] : [],
  );
}

/**
 * Whether a section, or a step of a tutorial, says something under its title: not once its user removed
 * its text (RG-164). It is then left out, as in the export.
 */
export function isFilled({ body, code }: Pick<Section, 'body' | 'code'>): boolean {
  return isShown(body) || (code ?? []).length > 0;
}
