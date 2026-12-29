// The fictitious example fiches of docs/prompt/schemas/examples, and the opening of a fiche on the
// app's real routes (item-fiche design D17). Imported by tests only.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import { inlineText } from '@/features/fiche/templates/inlineText';
import {
  anAsset,
  anItem,
  type Asset,
  type Fiche,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { createItemWrites } from '@/features/offline/itemWrites';
import type { Passage } from '@/features/offline/passages';
import { searchText } from '@/features/offline/searchText';
import {
  inLibraryList,
  openList,
  press,
  renderApp,
  scrollCommands,
  settle,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import generic from '../../../../../docs/prompt/schemas/examples/generic.json';
import note from '../../../../../docs/prompt/schemas/examples/note.json';
import place from '../../../../../docs/prompt/schemas/examples/place.json';
import recipe from '../../../../../docs/prompt/schemas/examples/recipe.json';
import resource from '../../../../../docs/prompt/schemas/examples/resource.json';
import techArticle from '../../../../../docs/prompt/schemas/examples/tech_article.json';
import tip from '../../../../../docs/prompt/schemas/examples/tip.json';
import tutorial from '../../../../../docs/prompt/schemas/examples/tutorial.json';

type FicheOf<T extends Fiche['template']> = Extract<Fiche, { template: T }>;

/** The `tech_article` example. */
export const techArticleFiche = (): FicheOf<'tech_article'> => ({
  ...techArticle.fiche,
  template: 'tech_article',
});

/** The `tutorial` example. */
export const tutorialFiche = (): FicheOf<'tutorial'> => ({
  ...tutorial.fiche,
  template: 'tutorial',
});

/** The `generic` example. */
export const genericExample = (): FicheOf<'generic'> => ({
  ...generic.fiche,
  template: 'generic',
});

/** The `tip` example. */
export const tipExample = (): FicheOf<'tip'> => ({ ...tip.fiche, template: 'tip' });

/** The `recipe` example. */
export const recipeExample = (): FicheOf<'recipe'> => ({ ...recipe.fiche, template: 'recipe' });

/** The `place` example. */
export const placeExample = (): FicheOf<'place'> => ({ ...place.fiche, template: 'place' });

/** The `resource` example. */
export const resourceExample = (): FicheOf<'resource'> => ({
  ...resource.fiche,
  template: 'resource',
});

/** The `note` example. */
export const noteExample = (): FicheOf<'note'> => ({ ...note.fiche, template: 'note' });

/** The example of each template, by its name. */
export const EXAMPLES = {
  tech_article: techArticleFiche(),
  tutorial: tutorialFiche(),
  tip: tipExample(),
  recipe: recipeExample(),
  place: placeExample(),
  resource: resourceExample(),
  note: noteExample(),
  generic: genericExample(),
};
export type ExampleName = keyof typeof EXAMPLES;

/** When the example fiches were analysed. */
export const ANALYZED_AT = '2026-11-20T03:00:00Z';

/** The share preview of a post of Reddit (RG-154) that came before `ANALYZED_AT`: the fiche was written from it. */
export const READ_PREVIEW = aSharePreview('2026-11-19T20:00:00Z');
/** One that came since: the fiche was written without it. */
export const UNREAD_PREVIEW = aSharePreview('2026-11-20T20:00:00Z');

/** An analysed item with a fiche. */
export function anAnalysedItem(fiche: unknown, overrides: Partial<Item> = {}): Item {
  return anItem({
    status: 'analyzed',
    analyzed_at: ANALYZED_AT,
    // A fiche the contract cannot type is still what a server may have stored.
    fiche: fiche as Fiche,
    ...overrides,
  });
}

/** The share preview the iPhone made of a post of Reddit, received at `created_at`. */
export function aSharePreview(created_at: string): Asset {
  return anAsset('P1', { created_at, width: 1024, height: 1024 });
}

/** What the user does to passages of the fiche open in `app`, each until it is shown. */
export async function changePassages(app: App, { id }: Item, ...passages: Passage[]) {
  const writes = createItemWrites(app.engine);
  for (const passage of passages) {
    await act(() => writes.setPassage(id, passage));
  }
  await settle();
}

/** « Remettre » on one of them. */
export async function putBack(app: App, { id }: Item, passage: Passage) {
  await act(() => createItemWrites(app.engine).removePassage(id, passage.id));
  await settle();
}

/** A text of a fiche as it is read: its marks of bold and code left out. */
export function plain(text: string): string {
  return inlineText(text)
    .map((piece) => piece.text)
    .join('');
}

/** Every text of a fiche, as its index holds it, without the marks. */
export function ficheLines(fiche: unknown): string[] {
  return searchText(fiche)
    .split('\n')
    .filter((line) => line !== '')
    .map(plain);
}

/**
 * Starts the app on a copy holding `items`, then opens the first one from its row in « Tous les
 * éléments ».
 */
export async function openFiche(
  items: Item[],
  options: Omit<AppOptions, 'content'> & { content?: AppOptions['content'] } = {},
): Promise<App> {
  const [item] = items;
  if (item === undefined) {
    throw new Error('No item to open');
  }
  const app = await renderApp({ ...options, content: { ...options.content, items } });
  await openList({ kind: 'all' });
  await press(inLibraryList().getByRole('button', { name: new RegExp(`^${escaped(item.title)}`) }));
  return app;
}

/**
 * Turns a page of « Pas à pas » by its button, and lets the pager stop there as iOS tells it: the pages
 * drawn are the ones around where it is.
 */
export async function turnPage(name: 'Suivante' | 'Précédente'): Promise<void> {
  const mode = within(screen.getByTestId('step-mode'));
  await press(mode.getByRole('button', { name }));
  await fireEvent(mode.getByTestId('step-pages'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: scrollCommands().at(-1) },
  });
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
