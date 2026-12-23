// What a fiche says first and the sections it shows (review-deck design D5), for a card that does
// not draw it whole. Follows the templates beside it: `outline.test.tsx` compares both. Pure.
import { recipeSizeText, templateTexts } from '../texts';
import { plainText } from './inlineText';
import { extraSectionsOf, type TemplateChoice } from './templateFor';

export type Outline = {
  /** The field the fiche puts first, as it is read; null without one. */
  essential: string | null;
  /** The titles of first level the fiche shows, in order, the one of the essential left out. */
  sections: string[];
};

const NOTHING: Outline = { essential: null, sections: [] };

export function outlineOf(choice: TemplateChoice): Outline {
  const { essential, sections } = chosenOutline(choice);
  const text = essential?.trim() ?? '';
  return {
    essential: text === '' ? null : text,
    sections: [...sections, ...(extraSectionsOf(choice) ?? []).map(({ heading }) => heading)],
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
          ...titled(templateTexts.keyChanges, fiche.key_changes),
          ...fiche.details.map(({ heading }) => heading),
          ...titled(templateTexts.pitfalls, fiche.pitfalls),
          ...titled(templateTexts.links, fiche.links),
        ],
      };
    }
    case 'tutorial': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.goal),
        sections: [
          ...titled(templateTexts.prerequisites, fiche.prerequisites),
          ...titled(templateTexts.steps, fiche.steps),
          ...titled(templateTexts.expectedResult, fiche.expected_result),
          ...titled(templateTexts.troubleshooting, fiche.troubleshooting),
        ],
      };
    }
    case 'tip': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.tip),
        sections: [
          ...titled(templateTexts.steps, fiche.steps),
          ...titled(templateTexts.materials, fiche.materials),
          ...titled(templateTexts.warnings, fiche.warnings),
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
          ...titled(templateTexts.ingredients, fiche.ingredients),
          ...titled(templateTexts.steps, fiche.steps),
          ...titled(templateTexts.tips, fiche.tips),
        ],
      };
    }
    case 'place': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.what_to_do),
        sections: [
          ...titled(templateTexts.practicalInfo, fiche.practical_info),
          ...titled(templateTexts.bestTime, fiche.best_time),
          ...titled(templateTexts.website, fiche.website),
        ],
      };
    }
    case 'resource': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.what_it_is),
        sections: [
          ...titled(templateTexts.useCases, fiche.use_cases),
          ...titled(templateTexts.whenToUse, fiche.when_to_use),
          ...titled(templateTexts.alternatives, fiche.alternatives),
        ],
      };
    }
    case 'note': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.idea),
        sections: [
          ...titled(templateTexts.keyPoints, fiche.key_points),
          ...titled(templateTexts.leads, fiche.leads),
        ],
      };
    }
    case 'generic': {
      const { fiche } = choice;
      return {
        essential: plainText(fiche.summary),
        sections: [
          ...fiche.sections.map(({ heading }) => heading),
          ...titled(templateTexts.keyPoints, fiche.key_points),
        ],
      };
    }
    case 'fallback':
      return NOTHING;
  }
}

/** A section with its title, unless it is an empty list or a missing value (RG-42). */
function titled(title: string, content: readonly unknown[] | string | object | null): string[] {
  return content === null || (Array.isArray(content) && content.length === 0) ? [] : [title];
}
