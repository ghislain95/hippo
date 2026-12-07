import type { components } from '@/api/schema.gen';

type FicheTechArticle = components['schemas']['FicheTechArticle'];
type FicheTutorial = components['schemas']['FicheTutorial'];
type FicheGeneric = components['schemas']['FicheGeneric'];

/** The template a fiche is shown by. */
export type TemplateChoice =
  | { kind: 'tech_article'; fiche: FicheTechArticle }
  | { kind: 'tutorial'; fiche: FicheTutorial }
  | { kind: 'generic'; fiche: FicheGeneric }
  /** Every other template, and any fiche the app cannot read as its template. */
  | { kind: 'fallback'; fiche: unknown };

/**
 * The template of a fiche (design D10): one of the three of this app only when a structural
 * guard accepts the value as that template's schema version 1 (every required member of the
 * right JSON type, lists of the right shape), else the fallback, which hides nothing (RG-41).
 */
export function templateFor(fiche: unknown): TemplateChoice {
  if (isTechArticle(fiche)) {
    return { kind: 'tech_article', fiche };
  }
  if (isTutorial(fiche)) {
    return { kind: 'tutorial', fiche };
  }
  if (isGeneric(fiche)) {
    return { kind: 'generic', fiche };
  }
  return { kind: 'fallback', fiche };
}

type Fields = Record<string, unknown>;

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isListOf<T>(value: unknown, guard: (element: unknown) => element is T): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

/** Absent, or a list of the given shape. */
function isOptionalListOf<T>(value: unknown, guard: (element: unknown) => element is T): boolean {
  return value === undefined || isListOf(value, guard);
}

function isCodeBlock(value: unknown): value is components['schemas']['FicheCodeBlock'] {
  return (
    isObject(value) &&
    isString(value.language) &&
    isString(value.code) &&
    (value.caption === undefined || value.caption === null || isString(value.caption))
  );
}

function isSection(value: unknown): value is components['schemas']['FicheSection'] {
  return (
    isObject(value) &&
    isString(value.heading) &&
    isString(value.body) &&
    isOptionalListOf(value.code, isCodeBlock)
  );
}

function isLink(value: unknown): value is components['schemas']['FicheLink'] {
  return isObject(value) && isString(value.label) && isString(value.url);
}

function isVersion(value: unknown): value is FicheTechArticle['versions'][number] {
  return isObject(value) && isString(value.name) && isString(value.version);
}

function isStep(value: unknown): value is FicheTutorial['steps'][number] {
  return (
    isObject(value) &&
    isString(value.title) &&
    isString(value.body) &&
    isOptionalListOf(value.code, isCodeBlock)
  );
}

function isTechArticle(value: unknown): value is FicheTechArticle {
  return (
    isObject(value) &&
    value.template === 'tech_article' &&
    isString(value.tldr) &&
    isListOf(value.key_changes, isString) &&
    isListOf(value.details, isSection) &&
    isListOf(value.versions, isVersion) &&
    isListOf(value.pitfalls, isString) &&
    isListOf(value.links, isLink)
  );
}

function isTutorial(value: unknown): value is FicheTutorial {
  return (
    isObject(value) &&
    value.template === 'tutorial' &&
    isString(value.goal) &&
    isListOf(value.prerequisites, isString) &&
    isListOf(value.steps, isStep) &&
    (value.expected_result === null || isString(value.expected_result)) &&
    isListOf(value.troubleshooting, isString)
  );
}

function isGeneric(value: unknown): value is FicheGeneric {
  return (
    isObject(value) &&
    value.template === 'generic' &&
    isString(value.summary) &&
    isListOf(value.sections, isSection) &&
    isListOf(value.key_points, isString)
  );
}
