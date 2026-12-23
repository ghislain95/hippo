import type { components } from '@/api/schema.gen';

type FicheTechArticle = components['schemas']['FicheTechArticle'];
type FicheTutorial = components['schemas']['FicheTutorial'];
type FicheGeneric = components['schemas']['FicheGeneric'];
type FicheTip = components['schemas']['FicheTip'];
type FicheRecipe = components['schemas']['FicheRecipe'];
type FichePlace = components['schemas']['FichePlace'];
type FicheResource = components['schemas']['FicheResource'];
type FicheNote = components['schemas']['FicheNote'];

/** The template a fiche is shown by. */
export type TemplateChoice =
  | { kind: 'tech_article'; fiche: FicheTechArticle }
  | { kind: 'tutorial'; fiche: FicheTutorial }
  | { kind: 'generic'; fiche: FicheGeneric }
  | { kind: 'tip'; fiche: FicheTip }
  | { kind: 'recipe'; fiche: FicheRecipe }
  | { kind: 'place'; fiche: FichePlace }
  | { kind: 'resource'; fiche: FicheResource }
  | { kind: 'note'; fiche: FicheNote }
  /** Every other template, and any fiche the app cannot read as its template. */
  | { kind: 'fallback'; fiche: unknown };

/**
 * The template of a fiche (item-fiche design D10, fiche-templates D2): one of the app's eight
 * only when a structural guard accepts the value as a version of that template's schema (every
 * required member of the right JSON type, lists of the right shape), else the fallback, which
 * hides nothing (RG-41). Lengths, minimums and URL patterns are the server's to check.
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
  if (isTip(fiche)) {
    return { kind: 'tip', fiche };
  }
  if (isRecipe(fiche)) {
    return { kind: 'recipe', fiche };
  }
  if (isPlace(fiche)) {
    return { kind: 'place', fiche };
  }
  if (isResource(fiche)) {
    return { kind: 'resource', fiche };
  }
  if (isNote(fiche)) {
    return { kind: 'note', fiche };
  }
  return { kind: 'fallback', fiche };
}

/** The free sections of a fiche; the other templates have sections of their own. */
export function extraSectionsOf(
  choice: TemplateChoice,
): components['schemas']['FicheExtraSections'] | undefined {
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

type Fields = Record<string, unknown>;

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * An object whose members are all among `members`: every object of the schemas is closed
 * (`additionalProperties: false`), so a member the app does not know (a later version's) sends
 * the fiche to the fallback rather than being hidden (RG-41).
 */
function isClosed(value: unknown, members: readonly string[]): value is Fields {
  return isObject(value) && Object.keys(value).every((key) => members.includes(key));
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isListOf<T>(value: unknown, guard: (element: unknown) => element is T): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || isString(value);
}

/** Absent, null or a string: an optional member of the schema. */
function isOptionalString(value: unknown): value is string | null | undefined {
  return value === undefined || isStringOrNull(value);
}

/** Absent, or a list of the given shape. */
function isOptionalListOf<T>(value: unknown, guard: (element: unknown) => element is T): boolean {
  return value === undefined || isListOf(value, guard);
}

function isCodeBlock(value: unknown): value is components['schemas']['FicheCodeBlock'] {
  return (
    isClosed(value, ['language', 'code', 'caption']) &&
    isString(value.language) &&
    isString(value.code) &&
    (value.caption === undefined || value.caption === null || isString(value.caption))
  );
}

function isSection(value: unknown): value is components['schemas']['FicheSection'] {
  return (
    isClosed(value, ['heading', 'body', 'code']) &&
    isString(value.heading) &&
    isString(value.body) &&
    isOptionalListOf(value.code, isCodeBlock)
  );
}

/**
 * The free sections of a fiche (RG-103), which a fiche of schema version 1 does not have: absent,
 * or a list of sections.
 */
function hasExtraSections(value: Fields): boolean {
  return isOptionalListOf(value.extra_sections, isSection);
}

function isLink(value: unknown): value is components['schemas']['FicheLink'] {
  return isClosed(value, ['label', 'url']) && isString(value.label) && isString(value.url);
}

function isVersion(value: unknown): value is FicheTechArticle['versions'][number] {
  return isClosed(value, ['name', 'version']) && isString(value.name) && isString(value.version);
}

function isStep(value: unknown): value is FicheTutorial['steps'][number] {
  return (
    isClosed(value, ['title', 'body', 'code']) &&
    isString(value.title) &&
    isString(value.body) &&
    isOptionalListOf(value.code, isCodeBlock)
  );
}

function isTechArticle(value: unknown): value is FicheTechArticle {
  return (
    isClosed(value, [
      'template',
      'tldr',
      'key_changes',
      'details',
      'versions',
      'pitfalls',
      'links',
    ]) &&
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
    isClosed(value, [
      'template',
      'goal',
      'prerequisites',
      'steps',
      'expected_result',
      'troubleshooting',
      'extra_sections',
    ]) &&
    value.template === 'tutorial' &&
    isString(value.goal) &&
    isListOf(value.prerequisites, isString) &&
    isListOf(value.steps, isStep) &&
    (value.expected_result === null || isString(value.expected_result)) &&
    isListOf(value.troubleshooting, isString) &&
    hasExtraSections(value)
  );
}

function isGeneric(value: unknown): value is FicheGeneric {
  return (
    isClosed(value, ['template', 'summary', 'sections', 'key_points']) &&
    value.template === 'generic' &&
    isString(value.summary) &&
    isListOf(value.sections, isSection) &&
    isListOf(value.key_points, isString)
  );
}

function isTip(value: unknown): value is FicheTip {
  return (
    isClosed(value, ['template', 'tip', 'steps', 'materials', 'warnings', 'extra_sections']) &&
    value.template === 'tip' &&
    isString(value.tip) &&
    isListOf(value.steps, isString) &&
    isListOf(value.materials, isString) &&
    isListOf(value.warnings, isString) &&
    hasExtraSections(value)
  );
}

function isIngredient(value: unknown): value is FicheRecipe['ingredients'][number] {
  return (
    isClosed(value, ['name', 'quantity', 'group', 'note']) &&
    isString(value.name) &&
    isStringOrNull(value.quantity) &&
    isOptionalString(value.group) &&
    isOptionalString(value.note)
  );
}

function isRecipe(value: unknown): value is FicheRecipe {
  return (
    isClosed(value, [
      'template',
      'servings',
      'prep_minutes',
      'cook_minutes',
      'ingredients',
      'steps',
      'tips',
      'extra_sections',
    ]) &&
    value.template === 'recipe' &&
    isStringOrNull(value.servings) &&
    (value.prep_minutes === null || isNumber(value.prep_minutes)) &&
    (value.cook_minutes === null || isNumber(value.cook_minutes)) &&
    isListOf(value.ingredients, isIngredient) &&
    isListOf(value.steps, isString) &&
    isListOf(value.tips, isString) &&
    hasExtraSections(value)
  );
}

function isPlace(value: unknown): value is FichePlace {
  return (
    isClosed(value, [
      'template',
      'name',
      'place_kind',
      'city',
      'address',
      'what_to_do',
      'practical_info',
      'best_time',
      'website',
      'maps_query',
      'extra_sections',
    ]) &&
    value.template === 'place' &&
    isString(value.name) &&
    isString(value.place_kind) &&
    isStringOrNull(value.city) &&
    isStringOrNull(value.address) &&
    isString(value.what_to_do) &&
    isListOf(value.practical_info, isString) &&
    isStringOrNull(value.best_time) &&
    (value.website === null || isLink(value.website)) &&
    isString(value.maps_query) &&
    hasExtraSections(value)
  );
}

function isAlternative(value: unknown): value is FicheResource['alternatives'][number] {
  return isClosed(value, ['name', 'note']) && isString(value.name) && isOptionalString(value.note);
}

function isResource(value: unknown): value is FicheResource {
  return (
    isClosed(value, [
      'template',
      'name',
      'what_it_is',
      'use_cases',
      'when_to_use',
      'url',
      'pricing',
      'alternatives',
      'extra_sections',
    ]) &&
    value.template === 'resource' &&
    isString(value.name) &&
    isString(value.what_it_is) &&
    isListOf(value.use_cases, isString) &&
    isStringOrNull(value.when_to_use) &&
    isStringOrNull(value.url) &&
    isStringOrNull(value.pricing) &&
    isListOf(value.alternatives, isAlternative) &&
    hasExtraSections(value)
  );
}

function isNote(value: unknown): value is FicheNote {
  return (
    isClosed(value, ['template', 'idea', 'key_points', 'leads', 'extra_sections']) &&
    value.template === 'note' &&
    isString(value.idea) &&
    isListOf(value.key_points, isString) &&
    isListOf(value.leads, isString) &&
    hasExtraSections(value)
  );
}
