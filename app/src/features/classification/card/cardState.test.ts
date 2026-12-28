// What the card of a category shows, from what is typed and touched (category-card design D2, D5, D6).
import { aCategory, type Category } from '@/features/offline/__fixtures__/builders';
import { categoryTree, type CategoryNode } from '@/features/offline/categoryTree';

import {
  cardReducer,
  cardStart,
  cardView,
  openCard,
  type CardAction,
  type CardOpened,
  type CardState,
} from './cardState';

const BLUE = '#3F71D3';
const OCHRE = '#946F04';
const GREEN = '#32851B';
const TEAL = '#088187';

/** The tree of the copy, as the copy stores its rows. */
const treeOf = (...categories: Category[]): CategoryNode[] =>
  categoryTree(categories.map((category) => ({ ...category, row: JSON.stringify(category) })));

const MAISON = aCategory(4, 'Maison', {
  color: OCHRE,
  display_color: OCHRE,
  icon: 'house',
  display_icon: 'house',
});
const TRAVAUX = aCategory(5, 'Travaux', { parent_id: 4 });
const TECH = aCategory(9, 'Tech', { color: BLUE, display_color: BLUE });
const LIBRARY = [MAISON, TRAVAUX, TECH];

type Card = { opened: CardOpened; state: CardState; tree: CategoryNode[] };

const newCard = (parentId: number | null = null, tree = treeOf(...LIBRARY)): Card => {
  const opened = openCard(null, parentId, tree);
  return { opened, state: cardStart(opened, 'place'), tree };
};
const editCard = (id: number, tree = treeOf(...LIBRARY)): Card => {
  const category = [...tree.flatMap((root) => [root, ...root.subcategories])].find(
    (each) => each.id === id,
  );
  const opened = openCard(category ?? null, null, tree);
  return { opened, state: cardStart(opened, 'look'), tree };
};
const after = (card: Card, ...actions: CardAction[]): Card => ({
  ...card,
  state: actions.reduce(cardReducer, card.state),
});
type Told = Parameters<typeof cardView>[3];
const REST: Told = { waits: false, refused: null, unanswered: new Set<string>() };
const shown = ({ opened, state, tree }: Card, more: Partial<Told> = {}) =>
  cardView(state, tree, opened, { ...REST, ...more });

const named = (name: string): CardAction => ({ type: 'name', name });
/** `now`: where the copy has the category. */
const placed = (parentId: number | null, now: number | null = null): CardAction => ({
  type: 'place',
  parentId,
  now,
});

describe('the path', () => {
  test('is the first level for a root, those above it otherwise', () => {
    expect(shown(newCard()).path).toBe('Premier niveau');
    expect(shown(newCard(5)).path).toBe('Maison › Travaux ›');
    expect(shown(editCard(5)).path).toBe('Maison ›');
    expect(shown(after(newCard(), placed(4))).path).toBe('Maison ›');
  });

  test('a place gone from the copy is not replaced', () => {
    const card = after(newCard(), named('Tests'), placed(5));
    const view = shown({ ...card, tree: treeOf(MAISON, TECH) });

    expect(view.place).toBeUndefined();
    expect(view.path).toBe('Choisis où la mettre');
    expect(view.button).toEqual({ label: 'Choisis où la mettre', does: 'showPlaces' });
    expect(view.parentName).toBeNull();
  });

  test('a place gone below the category is no longer one', () => {
    const card = after(editCard(9), placed(4));
    const tree = treeOf({ ...MAISON, parent_id: 9 }, TECH);

    expect(shown({ ...card, tree }).button.does).toBe('showPlaces');
  });

  test('follows the copy until a place is touched', () => {
    const card = editCard(5);
    const moved = treeOf(MAISON, { ...TRAVAUX, parent_id: 9 }, TECH);

    expect(shown({ ...card, tree: moved })).toMatchObject({ path: 'Tech ›', changed: {} });
    expect(shown({ ...after(card, placed(null, 9)), tree: moved })).toMatchObject({
      path: 'Premier niveau',
      changed: { parent_id: null },
    });
  });

  test('a place the copy already gives is no change', () => {
    const card = after(editCard(5), placed(9));
    const moved = treeOf(MAISON, { ...TRAVAUX, parent_id: 9 }, TECH);

    expect(shown({ ...card, tree: moved }).changed).toEqual({});
  });
});

describe('the colour and the icon', () => {
  test('a new root has the colour the fewest roots show, whatever a sync brings', () => {
    const card = newCard(null, treeOf(TECH, aCategory(1, 'IA', { color: '#895FC9' })));

    expect(shown(card)).toMatchObject({ colour: TEAL, swatch: TEAL, icon: 'folder' });
    expect(
      shown({ ...card, tree: treeOf(aCategory(2, 'Plantes', { color: TEAL })) }),
    ).toMatchObject({ colour: TEAL, swatch: TEAL });
  });

  test('follow the place until one is chosen, which is kept', () => {
    const inMaison = after(newCard(), placed(4));
    expect(shown(inMaison)).toMatchObject({ colour: OCHRE, icon: 'house', swatch: null });

    const inTech = after(inMaison, placed(9));
    expect(shown(inTech)).toMatchObject({ colour: BLUE, icon: 'folder' });

    const green = after(inTech, { type: 'color', color: GREEN }, placed(4));
    expect(shown(green)).toMatchObject({ colour: GREEN, icon: 'house', swatch: GREEN });
    expect(shown(after(green, { type: 'color', color: null })).colour).toBe(OCHRE);
  });

  test('a subcategory brought to the first level has the default of the server', () => {
    const view = shown(after(editCard(5), placed(null, 4)));

    expect(view).toMatchObject({ colour: BLUE, icon: 'folder', swatch: null });
  });

  test('a root without a colour of its own keeps the one it shows, none selected', () => {
    const view = shown(editCard(7, treeOf(aCategory(7, 'Actus', { display_color: OCHRE }))));

    expect(view).toMatchObject({ colour: OCHRE, swatch: null });
  });
});

describe('the button', () => {
  test('says what is missing, the first thing first', () => {
    const card = newCard();
    expect(shown(card).button).toEqual({ label: 'Donne-lui un nom', does: 'askName' });
    expect(shown(after(card, named('   '))).button.does).toBe('askName');
    expect(shown(after(card, named('Jardin'))).button).toEqual({
      label: 'Créer «\u00a0Jardin\u00a0»',
      does: 'write',
    });
    expect(shown(after(card, named('Jardin')), { waits: true }).button).toEqual({
      label: 'Envoi au serveur…',
      does: 'nothing',
    });
  });

  test('a name or a description too long cannot be sent', () => {
    const name = 'x'.repeat(51);
    const long = shown(after(newCard(), named(name)));
    expect(long.nameProblem).toBe('50 caractères au plus.');
    expect(long.button).toEqual({ label: `Créer «\u00a0${name}\u00a0»`, does: 'nothing' });

    const described = after(newCard(), named('Jardin'), {
      type: 'description',
      description: 'd'.repeat(201),
    });
    expect(shown(described)).toMatchObject({
      descriptionProblem: '200 caractères au plus.',
      button: { does: 'nothing' },
    });
  });

  test('a name a sister has is said, whatever its case', () => {
    const outils = aCategory(6, 'Outils', { parent_id: 4 });
    const card = after(newCard(null, treeOf(...LIBRARY, outils)), named('outils'));

    expect(shown(card).button.does).toBe('write');
    expect(shown(after(card, placed(4))).button).toEqual({
      label: '«\u00a0outils\u00a0» existe déjà ici',
      does: 'askName',
    });
  });

  test('a name taken by a proposed category is taken', () => {
    const tree = treeOf(MAISON, { ...TECH, status: 'proposed' });

    expect(shown(after(newCard(null, tree), named('tech'))).button).toEqual({
      label: '«\u00a0tech\u00a0» existe déjà ici',
      does: 'askName',
    });
  });

  test('a name the server refused is said, though no sister is known to have it', () => {
    const card = after(newCard(), named('Jardin'));

    const refused = { name: 'Jardin', parentId: null };
    expect(shown(card, { refused })).toMatchObject({
      isRefused: true,
      button: { label: '«\u00a0Jardin\u00a0» existe déjà ici', does: 'askName' },
    });
    // It was refused there, under this name: nowhere else, nor another one.
    for (const other of [after(card, placed(4)), after(card, named('Jardins'))]) {
      expect(shown(other, { refused })).toMatchObject({
        isRefused: false,
        button: { does: 'write' },
      });
    }
  });

  test('in edition, nothing changed is nothing to send', () => {
    const card = editCard(4);
    expect(shown(card)).toMatchObject({
      isChanged: false,
      button: { label: 'Enregistrer', does: 'nothing' },
    });
    expect(shown(after(card, named('Maisons'))).button.does).toBe('write');
    expect(shown(after(card, named('Maisons'), named('Maison'))).button.does).toBe('nothing');
  });

  test('a member sent without an answer is sent again', () => {
    const view = shown(editCard(4), { unanswered: new Set(['color']) });

    expect(view).toMatchObject({ changed: { color: OCHRE }, button: { does: 'write' } });
  });

  test('a name shared before is not refused until the name or the place changes', () => {
    const tree = treeOf(
      MAISON,
      aCategory(6, 'Outils'),
      aCategory(7, 'Outils'),
      aCategory(8, 'Outils', { parent_id: 4 }),
    );
    const card = editCard(6, tree);

    const coloured = after(card, { type: 'color', color: GREEN });
    expect(shown(coloured).button).toEqual({ label: 'Enregistrer', does: 'write' });
    expect(shown(after(card, placed(4))).button.does).toBe('askName');
    expect(shown(after(card, named('outils'))).button.does).toBe('askName');
  });

  test('its own name is not the one of a sister', () => {
    expect(shown(after(editCard(4), named('MAISON'))).button.does).toBe('write');
  });
});

describe('what is sent', () => {
  test('of a new root, the colour its header shows', () => {
    const view = shown(after(newCard(null, []), named(' Jardin ')));

    expect(view.creation).toEqual({ name: 'Jardin', color: BLUE });
  });

  test('of a category under another, neither colour nor icon without a choice', () => {
    expect(shown(after(newCard(4), named('Lille'))).creation).toEqual({
      name: 'Lille',
      parent_id: 4,
    });
  });

  test('of an edition, only what changed, the place included', () => {
    const card = after(editCard(5), named('Bricolage'), placed(null, 4));

    expect(shown(card).changed).toEqual({ name: 'Bricolage', parent_id: null });
  });

  test('a name given to the card is not typed in it', () => {
    const tree = treeOf(...LIBRARY);
    const opened = openCard(null, 4, tree, 'Électricité');
    const card = { opened, state: cardStart(opened, 'place'), tree };

    expect(shown(card)).toMatchObject({
      path: 'Maison ›',
      isChanged: false,
      button: { label: 'Créer «\u00a0Électricité\u00a0»', does: 'write' },
      creation: { name: 'Électricité', parent_id: 4 },
    });
    expect(shown(after(card, named(''))).isChanged).toBe(true);
  });

  test('a creation holds something once something was typed or chosen', () => {
    expect(shown(newCard(4)).isChanged).toBe(false);
    expect(shown(after(newCard(4), placed(9))).isChanged).toBe(true);
    expect(shown(after(newCard(), named('J'))).isChanged).toBe(true);
  });
});

test('a place touched empties the search', () => {
  const card = after(newCard(), { type: 'search', search: 'mena' }, placed(4));

  expect(card.state).toMatchObject({ search: '', placeTouched: true });
});
