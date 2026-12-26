// « Ranger », the sheet that files an item (filing-sheet design D3, D6): its three kinds, the tree of
// the library, and what each touch does to the draft. Nothing here is written before the button.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory, aContentType, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  actionsOf,
  alertsShown,
  categoryIconIn,
  chooseAction,
  goBack,
  headerTitles,
  inLibraryList,
  press,
  settle,
  styleOf,
  within,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { patches } from '../__fixtures__/followedItem';
import {
  announcements,
  anItemIn,
  arrowOf,
  boxOf,
  button,
  cancel,
  category,
  check,
  checkedLabels,
  CUISINE,
  DEEP,
  DEV,
  field,
  fiche,
  filed,
  FLAT,
  giveType,
  IA,
  INFRA,
  isChecked,
  isShown,
  JAVA,
  JARDIN,
  kind,
  kindValues,
  labels,
  list,
  MAISON,
  move,
  nameOf,
  save,
  showFiche,
  shownFiling,
  showSheet,
  TECH,
  TYPES,
  unfold,
} from './__fixtures__/filingSheet';

const UNSORTED = "Sans catégorie, l'élément est dans À trier.";

// The size of jest is an accessibility one, where the button is in the bar (`layout.test.tsx`).
beforeEach(() => setFontScale(1));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('One sheet files an item', () => {
  test('The sheet shows the three values of the item', async () => {
    const item = anItemIn(JAVA, [], { content_type: 'tech_article', tag_ids: [1] });
    const app = await showSheet(item, {
      categories: DEEP,
      contentTypes: [...TYPES, aContentType('tech_article', 'Article technique')],
      tags: [aTag(1, 'java')],
    });

    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(headerTitles()).toContain('Ranger');
    expect(kindValues()).toEqual([
      'Catégorie, Java & Spring',
      'Type, Article technique',
      'Tags, java',
    ]);
    expect(
      ['Catégorie', 'Type', 'Tags'].map((of) => kind(of).props.accessibilityState.selected),
    ).toEqual([true, false, false]);
    expect(button('Ranger dans Java & Spring')).toBeVisible();
  });

  test('without any value, the kinds say so', async () => {
    await showSheet(anItemIn(null, [], { content_type: null }));

    expect(kindValues()).toEqual(['Catégorie, À trier', 'Type, Aucun', 'Tags, Aucun']);
  });

  test('An item in À trier is filed without network', async () => {
    const item = anItem({ title: 'Journal', is_private: true, status: 'extracted' });
    const app = await showFiche(item, {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    expect(fiche().getByText('À trier')).toBeVisible();
    await press(fiche().getByRole('button', { name: 'Ranger, À trier' }));
    await settle();

    await move('Maison');
    await save('Ranger dans Maison');

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('Maison')).toBeVisible();
    expect(fiche().queryByText('À trier')).toBeNull();
    expect((await app.queue.pending()).map(({ kind: what, body }) => [what, body])).toEqual([
      ['category', filed(MAISON)],
    ]);
  });

  test('An item gone from the copy is said', async () => {
    await showFiche(anItemIn(DEV));
    await act(async () => router.push('/filing/01JB8Z6Q4M1X2Y3Z4A99999999'));
    await settle();

    expect(list().getByText("Cet élément n'est plus dans ta bibliothèque.")).toBeVisible();
    expect(list().queryAllByTestId('category')).toEqual([]);
    expect(screen.queryByLabelText('Chercher ou créer')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Ranger dans |^Mettre |^Garder / })).toBeNull();
    // « Ranger » in the bar, at the accessibility sizes.
    await setFontScale(3);
    expect(button('Ranger')).toBeDisabled();
  });
});

describe('The categories are those of the library, unfolded where the item is', () => {
  test('The branches of the item are unfolded, the others folded', async () => {
    const app = await showSheet(anItemIn(JAVA), { categories: DEEP });
    expect(labels()).toEqual([
      'Cuisine, 0 élément',
      'Maison, 0 élément',
      'Tech, 1 élément',
      'Dev, dans Tech, 1 élément',
      'Java & Spring, dans Tech › Dev, catégorie principale, 1 élément',
    ]);
    expect(isChecked('Java & Spring')).toBe(true);

    await unfold('Maison');

    expect(isShown('Jardin')).toBe(true);
    expect(isChecked('Maison')).toBe(false);
    expect(shownFiling()).toEqual([['Java & Spring'], []]);
    await unfold('Tech');
    expect([isShown('Dev'), isShown('Java & Spring')]).toEqual([false, false]);
    expect(button('Ranger dans Java & Spring')).toBeVisible();
    await save('Ranger dans Java & Spring');
    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('an item in À trier is filed level after level', async () => {
    const app = await showSheet(anItemIn(null), { categories: DEEP });
    expect(labels().map((label) => label.split(', ')[0])).toEqual(['Cuisine', 'Maison', 'Tech']);

    await unfold('Tech');
    expect([isShown('Dev'), isShown('Java & Spring')]).toEqual([true, false]);
    await unfold('Dev');
    await move('Java & Spring');
    await save('Ranger dans Java & Spring');

    expect(patches(app)).toEqual([filed(JAVA)]);
  });

  test('what is unfolded stays so while another kind is open', async () => {
    await showSheet(anItemIn(CUISINE), { categories: DEEP });
    await unfold('Maison');

    await press(kind('Type'));
    expect(isShown('Maison')).toBe(false);
    await press(kind('Catégorie'));

    expect([isShown('Jardin'), isShown('Dev')]).toEqual([true, false]);
  });

  test('The shelves stay as they were', async () => {
    await showSheet(anItemIn(CUISINE), { categories: DEEP });
    await unfold('Tech');
    expect(isShown('Dev')).toBe(true);
    await cancel();
    // The fiche, then the list « Tous les éléments » it was opened from.
    await goBack();
    await goBack();

    const tech = inLibraryList().getByRole('button', { name: /^Tech, / });
    expect(tech.props.accessibilityState).toEqual({ expanded: false });
  });

  test('A proposed category is marked and can be chosen', async () => {
    const orange = '#BC5805';
    const app = await showSheet(anItemIn(CUISINE), {
      categories: [
        aCategory(CUISINE, 'Cuisine', { color: orange, display_color: orange }),
        aCategory(TECH, 'Kubernetes', { status: 'proposed', proposal_reason: 'Trois éléments.' }),
      ],
    });
    expect(within(category('Kubernetes')).getByText('Proposée')).toBeVisible();
    expect(category('Kubernetes').props.accessibilityLabel).toBe('Kubernetes, proposée, 0 élément');
    expect(
      list().getByText("Une correction n'est jamais défaite par une réanalyse."),
    ).toBeVisible();
    expect(styleOf(within(category('Cuisine')).getByTestId('check-circle'))).toMatchObject({
      // Its shade in the light theme.
      backgroundColor: '#96562A',
      borderColor: '#96562A',
    });

    await move('Kubernetes');
    await save('Ranger dans Kubernetes');

    // One write, of the item: nothing accepts the proposal.
    expect(app.writes.requests.map(({ method, body }) => [method, body])).toEqual([
      ['PATCH', filed(TECH)],
    ]);
    expect(
      (
        await app.db.first<{ status: string }>(
          `SELECT json_extract(row, '$.status') AS status FROM categories WHERE id = ?`,
          [TECH],
        )
      )?.status,
    ).toBe('proposed');
  });

  test('without any category, the sheet says it and still gives a type', async () => {
    const app = await showSheet(anItemIn(null), { categories: [] });
    expect(list().getByText('Aucune catégorie.')).toBeVisible();

    await giveType('Note');
    await save('Garder dans À trier');

    expect(patches(app)).toEqual([{ content_type: 'note' }]);
  });
});

describe('One touch moves an item, the box adds a category', () => {
  test('A touch on a name moves the item', async () => {
    await showSheet(anItemIn(IA, [INFRA]));
    expect(
      list().getByText("Touche un nom pour y ranger l'élément, la case pour l'y mettre aussi."),
    ).toBeVisible();

    await move('Cuisine');

    expect(within(category('Cuisine')).getByText('Principale')).toBeVisible();
    expect(shownFiling()).toEqual([['Cuisine'], ['Infra']]);
    expect(isChecked('IA')).toBe(false);
    expect(button('Ranger dans Cuisine')).toBeVisible();
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine, Infra');
  });

  test('A touch on another category of the item exchanges the two', async () => {
    await showSheet(anItemIn(IA, [INFRA]));

    await move('Infra');

    expect(shownFiling()).toEqual([['Infra'], ['IA']]);
    expect(button('Ranger dans Infra')).toBeVisible();
  });

  test('a touch on the main one changes nothing', async () => {
    const app = await showSheet(anItemIn(IA, [INFRA]));

    await move('IA');

    expect(shownFiling()).toEqual([['IA'], ['Infra']]);
    await save('Ranger dans IA');
    expect(patches(app)).toEqual([]);
  });

  test('A category that has subcategories is chosen by its name', async () => {
    await showSheet(anItemIn(CUISINE), { categories: DEEP });

    await move('Tech');

    expect(within(category('Tech')).getByText('Principale')).toBeVisible();
    expect(category('Tech').props.accessibilityState).toMatchObject({
      checked: true,
      expanded: false,
    });
    expect(isShown('Dev')).toBe(false);
    await unfold('Tech');
    expect(isChecked('Dev')).toBe(false);
  });

  test('its box checks it alone, and leaves it folded', async () => {
    const app = await showSheet(anItemIn(CUISINE), { categories: DEEP });

    await check('Tech');

    expect(category('Tech').props.accessibilityState).toMatchObject({
      checked: true,
      expanded: false,
    });
    expect(isShown('Dev')).toBe(false);
    expect(shownFiling()).toEqual([['Cuisine'], ['Tech']]);
    await save('Ranger dans Cuisine');
    expect(patches(app)).toEqual([filed(CUISINE, TECH)]);
  });

  test('The box adds and takes out', async () => {
    await showSheet(anItemIn(IA));

    await check('Infra', 'Dev', 'Infra');

    expect(shownFiling()).toEqual([['IA'], ['Dev']]);
    expect(within(category('IA')).getByText('Principale')).toBeVisible();
  });

  test('Taking out the main category makes the first of the others the main one', async () => {
    // The server gives them by id: Dev is before Maison in the tree, whatever the ids.
    const app = await showSheet(anItemIn(IA, [MAISON, 20]), {
      categories: [
        aCategory(IA, 'IA'),
        aCategory(20, 'Dev'),
        aCategory(MAISON, 'Maison'),
        aCategory(CUISINE, 'Cuisine'),
      ],
    });

    await check('Cuisine', 'IA');

    expect(shownFiling()[0]).toEqual(['Dev']);
    await save('Ranger dans Dev');
    expect(patches(app)).toEqual([filed(20, MAISON, CUISINE)]);
  });

  test('An item taken out of everything goes to À trier', async () => {
    const app = await showSheet(anItemIn(IA));
    const announced = announcements();
    expect(list().queryByText(UNSORTED)).toBeNull();

    await check('IA');
    expect(list().getByText(UNSORTED)).toBeVisible();
    expect(announced.mock.calls).toEqual([[UNSORTED]]);
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, À trier');
    await save('Mettre dans À trier');

    expect(patches(app)).toEqual([filed(null)]);
    expect(fiche().getByText('À trier')).toBeVisible();
  });

  test('a category checked after that is the main one', async () => {
    const app = await showSheet(anItemIn(IA));
    await check('IA');
    expect(list().getByText(UNSORTED)).toBeVisible();

    await check('Cuisine');

    expect(within(category('Cuisine')).getByText('Principale')).toBeVisible();
    expect(list().queryByText(UNSORTED)).toBeNull();
    await save('Ranger dans Cuisine');
    expect(patches(app)).toEqual([filed(CUISINE)]);
  });

  test('One category more than the server takes is refused in words', async () => {
    const others = Array.from({ length: 50 }, (_, index) => 100 + index);
    await showSheet(anItemIn(IA, others), {
      categories: [...FLAT, ...others.map((id) => aCategory(id, `Rayon ${id}`))],
    });

    await check('Dev');

    expect(alertsShown()).toMatchObject([
      { title: '51 catégories au plus', message: 'Retires-en une pour en ajouter une autre.' },
    ]);
    expect(isChecked('Dev')).toBe(false);

    // Moving the item, exchanging the main one or taking one out still works.
    await move('Dev');
    expect(isChecked('Dev')).toBe(true);
    expect(isChecked('IA')).toBe(false);
    await move('Rayon 100');
    await check('Rayon 101', 'IA');
    expect(alertsShown()).toHaveLength(1);
    expect(isChecked('IA')).toBe(true);
  }, 60_000);
});

describe('VoiceOver reads a category as one element', () => {
  const categories = [
    aCategory(TECH, 'Tech'),
    aCategory(DEV, 'Dev', { parent_id: TECH }),
    aCategory(CUISINE, 'Cuisine'),
    aCategory(MAISON, 'Maison'),
    aCategory(JARDIN, 'Jardin', { parent_id: MAISON }),
  ];

  test('VoiceOver has every gesture on one element', async () => {
    await showSheet(anItemIn(DEV, [CUISINE]), { categories });
    const active = { disabled: false };
    const read = (name: string) => {
      const row = category(name);
      return [
        row.props.accessibilityLabel,
        row.props.accessibilityState,
        actionsOf(row).join(', '),
      ];
    };

    expect(['Tech', 'Cuisine', 'Dev', 'Maison'].map(read)).toEqual([
      ['Tech, 1 élément', { checked: false, expanded: true, ...active }, 'Ajouter, Replier'],
      ['Cuisine, 1 élément', { checked: true, ...active }, 'Retirer, En principale'],
      ['Dev, dans Tech, catégorie principale, 1 élément', { checked: true, ...active }, 'Retirer'],
      ['Maison, 0 élément', { checked: false, expanded: false, ...active }, 'Ajouter, Déplier'],
    ]);
    // Nothing inside is an element of its own.
    for (const row of list().getAllByTestId('category')) {
      expect(row.props.accessible).toBe(true);
      expect(within(row).queryAllByRole('button')).toEqual([]);
    }

    const announced = announcements();
    await chooseAction(category('Cuisine'), 'En principale');
    expect(shownFiling()).toEqual([['Cuisine'], ['Dev']]);
    expect(announced.mock.calls).toEqual([['Cuisine, catégorie principale']]);
  });

  test('its actions and its double tap do what the finger does', async () => {
    await showSheet(anItemIn(DEV), { categories });

    await chooseAction(category('Maison'), 'Déplier');
    expect(isShown('Jardin')).toBe(true);
    await chooseAction(category('Jardin'), 'Ajouter');
    expect(shownFiling()).toEqual([['Dev'], ['Jardin']]);
    await chooseAction(category('Dev'), 'Retirer');
    expect(shownFiling()).toEqual([['Jardin'], []]);
    await fireEvent(category('Cuisine'), 'accessibilityTap');

    expect(shownFiling()).toEqual([['Cuisine'], []]);
    await chooseAction(category('Maison'), 'Replier');
    expect(isShown('Jardin')).toBe(false);
  });
});

describe('A row has three targets, whatever it holds', () => {
  const { target } = tokens.sizes;

  /** Five levels, one long name at each. */
  const long = (level: number) =>
    `Niveau ${level} avec un nom qui dépasse largement la largeur d'un iPhone`;
  const FIVE = [1, 2, 3, 4, 5].map((level) =>
    aCategory(level, long(level), { parent_id: level === 1 ? null : level - 1 }),
  );

  test.each([1, 3.571])('five levels of long names, at the text size %s', async (scale) => {
    await showSheet(anItemIn(5, [4]), { categories: FIVE });
    await setFontScale(scale);

    const rows = list().getAllByTestId('category');
    const step = scale === 1 ? tokens.spacing.xl : tokens.spacing.sm;
    expect(rows.map((row) => styleOf(boxOf(row)).paddingLeft)).toEqual(
      [0, 1, 2, 3, 4].map((depth) => tokens.spacing.lg + depth * step),
    );
    for (const [index, row] of rows.entries()) {
      expect(within(row).getByText(long(index + 1)).props.numberOfLines).toBeUndefined();
      expect(Number(styleOf(nameOf(row)).minHeight)).toBeGreaterThanOrEqual(target);
      // Both are as high as the name, beside it.
      expect(Number(styleOf(boxOf(row)).minWidth)).toBeGreaterThanOrEqual(target);
      if (index < 4) {
        expect(Number(styleOf(arrowOf(row)).width)).toBeGreaterThanOrEqual(target);
      }
    }
    expect(within(rows[4]!).queryByTestId('category-arrow')).toBeNull();
  });

  test('ten categories checked among a hundred', async () => {
    const hundred = Array.from({ length: 100 }, (_, index) =>
      aCategory(index + 1, `Rayon ${String(index + 1).padStart(3, '0')}`, {
        parent_id: index % 10 === 0 ? null : index - (index % 10) + 1,
      }),
    );
    // One in each root but the first, which holds the main one.
    const others = Array.from({ length: 9 }, (_, index) => (index + 1) * 10 + 2);
    const app = await showSheet(anItemIn(2, others), { categories: hundred });

    // Every root is unfolded, for the one of its categories that is checked.
    expect(labels()).toHaveLength(100);
    expect(checkedLabels()).toHaveLength(10);
    await move('Rayon 092');
    await save('Ranger dans Rayon 092');

    expect(patches(app)).toEqual([filed(92, 2, ...others.slice(0, -1))]);
  }, 60_000);

  test('a category has its icon, by its level', async () => {
    await showSheet(anItemIn(DEV), { categories: DEEP });

    expect(categoryIconIn(category('Tech'))?.square).not.toBeNull();
    expect(categoryIconIn(category('Dev'))?.square).toBeNull();
  });

  test('the field is there, ready for a name', async () => {
    await showSheet(anItemIn(CUISINE));

    expect(field().props).toMatchObject({ placeholder: 'Chercher ou créer', value: '' });
  });
});
