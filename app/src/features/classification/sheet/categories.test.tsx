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
  screenText,
  settle,
  styleOf,
  within,
} from '@/testing/renderApp';
import { categoryFill } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { patches } from '../__fixtures__/followedItem';
import {
  announcements,
  anItemIn,
  arrowOf,
  button,
  cancel,
  category,
  check,
  checkedLabels,
  chips,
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
  plusOf,
  save,
  showFiche,
  shownFiling,
  showSheet,
  symbolsIn,
  takeOut,
  TECH,
  typeText,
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
    const app = await showSheet(anItemIn(CUISINE), {
      categories: [
        aCategory(CUISINE, 'Cuisine'),
        aCategory(TECH, 'Kubernetes', { status: 'proposed', proposal_reason: 'Trois éléments.' }),
      ],
    });
    expect(within(category('Kubernetes')).getByText('Proposée')).toBeVisible();
    expect(category('Kubernetes').props.accessibilityLabel).toBe('Kubernetes, proposée, 0 élément');
    expect(
      list().getByText("Une correction n'est jamais défaite par une réanalyse."),
    ).toBeVisible();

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

describe('One touch moves an item, the plus adds a category', () => {
  test('A touch on a name moves the item', async () => {
    await showSheet(anItemIn(IA, [INFRA]));
    expect(
      list().getByText('Touche un nom pour la principale, + pour en ajouter une.'),
    ).toBeVisible();

    await move('Cuisine');

    expect(within(category('Cuisine')).getByText('Principale')).toBeVisible();
    expect(shownFiling()).toEqual([['Cuisine'], ['Infra']]);
    expect(isChecked('IA')).toBe(false);
    expect(button('Ranger dans Cuisine et Infra')).toBeVisible();
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégories, Cuisine, Infra');
  });

  test('A touch on another category of the item exchanges the two', async () => {
    await showSheet(anItemIn(IA, [INFRA]));

    await move('Infra');

    expect(shownFiling()).toEqual([['Infra'], ['IA']]);
    expect(button('Ranger dans Infra et IA')).toBeVisible();
  });

  test('a touch on the main one changes nothing', async () => {
    const app = await showSheet(anItemIn(IA, [INFRA]));

    await move('IA');

    expect(shownFiling()).toEqual([['IA'], ['Infra']]);
    await save('Ranger dans IA et Infra');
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

  test('its plus checks it alone, and leaves it folded', async () => {
    const app = await showSheet(anItemIn(CUISINE), { categories: DEEP });

    await check('Tech');

    expect(category('Tech').props.accessibilityState).toMatchObject({
      checked: true,
      expanded: false,
    });
    expect(isShown('Dev')).toBe(false);
    expect(shownFiling()).toEqual([['Cuisine'], ['Tech']]);
    await save('Ranger dans Cuisine et Tech');
    expect(patches(app)).toEqual([filed(CUISINE, TECH)]);
  });

  test('The plus adds, the check takes out', async () => {
    await showSheet(anItemIn(IA));
    const drawn = (name: string) => symbolsIn(plusOf(category(name)));
    expect(['Infra', 'Dev'].map(drawn)).toEqual([['plus'], ['plus']]);

    await check('Infra', 'Dev', 'Infra');

    expect(shownFiling()).toEqual([['IA'], ['Dev']]);
    expect(within(category('IA')).getByText('Principale')).toBeVisible();
    expect(within(category('IA')).queryByTestId('category-plus')).toBeNull();
    expect(['Infra', 'Dev'].map(drawn)).toEqual([['plus'], ['checkmark']]);
  });

  test('its plus, then its check, are in the colour of the category', async () => {
    const orange = { color: '#BC5805', display_color: '#BC5805' };
    await showSheet(anItemIn(IA), {
      categories: [aCategory(IA, 'IA'), aCategory(CUISINE, 'Cuisine', orange)],
    });
    const circle = () => styleOf(within(category('Cuisine')).getByTestId('check-circle'));
    // Its shade in the light theme.
    expect(circle()).toMatchObject({ backgroundColor: 'transparent', borderColor: '#96562A' });

    await check('Cuisine');

    expect(circle()).toMatchObject({ backgroundColor: '#96562A', borderColor: '#96562A' });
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

    await check('Cuisine');
    await takeOut('IA');

    expect(shownFiling()[0]).toEqual(['Dev']);
    expect(chips()).toEqual(['Dev principale', 'Maison', 'Cuisine']);
    await save('Ranger dans Dev et 2 autres');
    expect(patches(app)).toEqual([filed(20, MAISON, CUISINE)]);
  });

  test('An item taken out of everything goes to À trier', async () => {
    const app = await showSheet(anItemIn(IA));
    const announced = announcements();
    expect(screen.queryByText(UNSORTED)).toBeNull();

    await takeOut('IA');
    expect(screen.getByText(UNSORTED)).toBeVisible();
    expect(announced.mock.calls).toEqual([[UNSORTED]]);
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, À trier');
    await save('Mettre dans À trier');

    expect(patches(app)).toEqual([filed(null)]);
    expect(fiche().getByText('À trier')).toBeVisible();
  });

  test('a category added after that is the main one', async () => {
    const app = await showSheet(anItemIn(IA));
    await takeOut('IA');
    expect(screen.getByText(UNSORTED)).toBeVisible();

    await check('Cuisine');

    expect(within(category('Cuisine')).getByText('Principale')).toBeVisible();
    expect(screen.queryByText(UNSORTED)).toBeNull();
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

describe('Once chosen, what was looked for is over', () => {
  test('the field stays empty, whatever iOS gives back to it', async () => {
    await showSheet(anItemIn(IA));
    await fireEvent(field(), 'focus');
    await typeText('cuis');
    await move('Cuisine');

    // The keyboard closes: iOS tells once more the word it was correcting.
    await fireEvent.changeText(field(), 'cuis');
    await fireEvent(field(), 'blur');
    expect(field().props.value).toBe('');
    expect(isShown('Infra')).toBe(true);

    await fireEvent(field(), 'focus');
    await typeText('inf');
    expect(field().props.value).toBe('inf');
    expect(isShown('Cuisine')).toBe(false);
  });
});

describe('The categories of the draft are told in chips', () => {
  const chip = (name: string) =>
    screen.getAllByTestId('filing-chip').find((each) => screenText(each).startsWith(name))!;

  test('The chips follow the draft', async () => {
    await showSheet(anItemIn(IA));
    expect(chips()).toEqual(['IA principale']);
    expect(kindValues()[0]).toBe('Catégorie, IA');

    await check('Infra');
    expect(chips()).toEqual(['IA principale', 'Infra']);
    expect(kindValues()[0]).toBe('Catégories, IA, Infra');
    expect(within(kind('Catégorie')).getByText('Catégories')).toBeVisible();

    await move('Cuisine');
    expect(chips()).toEqual(['Cuisine principale', 'Infra']);
  });

  test('A cross takes a category out', async () => {
    await showSheet(anItemIn(IA, [INFRA]));
    const announced = announcements();

    // Beside its cross: nothing there answers.
    await fireEvent.press(within(chip('Infra')).getByText('Infra'));
    expect(chips()).toEqual(['IA principale', 'Infra']);
    expect(within(chip('Infra')).getAllByRole('button')).toHaveLength(1);

    await takeOut('Infra');
    expect(chips()).toEqual(['IA principale']);
    expect(symbolsIn(plusOf(category('Infra')))).toEqual(['plus']);
    expect(kindValues()[0]).toBe('Catégorie, IA');
    expect(announced.mock.calls).toEqual([['Infra retiré']]);
  });

  test('More than three others are counted', async () => {
    const five = [21, 22, 23, 24, 25];
    await showSheet(anItemIn(IA, five), {
      categories: [
        aCategory(IA, 'IA'),
        aCategory(TECH, 'Tech'),
        ...five.map((id) => aCategory(id, `Rayon ${id}`, { parent_id: TECH })),
      ],
    });

    expect(chips()).toEqual(['IA principale', 'Rayon 21', 'Rayon 22', 'Rayon 23']);
    expect(screen.getByText('et 2 autres')).toBeVisible();
    expect(shownFiling()[1]).toEqual(five.map((id) => `Rayon ${id}`));

    // One more than those shown is named by its number too.
    await check('Rayon 25');
    expect(screen.getByText('et 1 autre')).toBeVisible();
  });

  test('The chips leave their room to what is found', async () => {
    await showSheet(anItemIn(IA));

    await typeText('cui');
    expect(chips()).toEqual([]);
    expect(screen.queryByText(UNSORTED)).toBeNull();
    await typeText('');

    expect(chips()).toEqual(['IA principale']);
  });

  test('one that comes grows into the line, those that were there do not move', async () => {
    const comes = (host: ReturnType<typeof chip> | null): boolean =>
      host !== null &&
      (styleOf(host).animationName !== undefined ||
        (host.props.testID !== 'filing-sheet' && comes(host.parent)));
    await showSheet(anItemIn(IA));
    // The line itself comes with its kind.
    const before = comes(chip('IA'));

    await check('Infra');

    expect(before).toBe(false);
    expect(comes(chip('Infra'))).toBe(true);
    expect(comes(chip('IA'))).toBe(false);
  });

  test('they are those of « Catégorie » alone', async () => {
    await showSheet(anItemIn(null));
    expect(screen.getByText(UNSORTED)).toBeVisible();

    await press(kind('Type'));

    expect(screen.queryByText(UNSORTED)).toBeNull();
    expect(chips()).toEqual([]);
  });

  test('the main one has its colour, each its icon and its whole name', async () => {
    const orange = { color: '#BC5805', display_color: '#BC5805', display_icon: 'cutlery' } as const;
    const name = 'Un nom qui dépasse largement la largeur de cet iPhone';
    await showSheet(anItemIn(CUISINE, [MAISON]), {
      categories: [{ ...aCategory(CUISINE, name), ...orange }, aCategory(MAISON, 'Maison')],
    });
    const { fill, on } = categoryFill('#BC5805');

    const main = chip('Un nom');
    expect(styleOf(main).backgroundColor).toBe(fill);
    expect(styleOf(within(main).getByText(name)).color).toBe(on);
    expect(within(main).getByText(name).props.numberOfLines).toBeUndefined();
    for (const each of [main, chip('Maison')]) {
      expect(within(each).getByTestId('category-icon')).toBeTruthy();
      const cross = styleOf(within(each).getByRole('button'));
      expect(Number(cross.width)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(Number(cross.height)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
    // The line of chips, above what makes one arrive and turn.
    const above = (host: typeof main | null): boolean =>
      host !== null && (styleOf(host).flexWrap === 'wrap' || above(host.parent));
    expect(above(main)).toBe(true);
  });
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
    expect(rows.map((row) => styleOf(nameOf(row)).paddingLeft)).toEqual(
      [0, 1, 2, 3, 4].map((depth) => tokens.spacing.lg + depth * step),
    );
    for (const [index, row] of rows.entries()) {
      expect(within(row).getByText(long(index + 1)).props.numberOfLines).toBeUndefined();
      expect(Number(styleOf(nameOf(row)).minHeight)).toBeGreaterThanOrEqual(target);
      expect(within(row).queryByTestId('category-arrow')).toEqual(
        index < 4 ? expect.anything() : null,
      );
      // Both are as high as the name, beside it.
      if (index < 4) {
        expect(Number(styleOf(arrowOf(row)).width)).toBeGreaterThanOrEqual(target);
        // The plus is at the very end, after the arrow.
        const ends = within(row).getAllByTestId(/^category-(name|arrow|plus)$/);
        expect(ends.map(({ props }) => props.testID)).toEqual([
          'category-name',
          'category-arrow',
          'category-plus',
        ]);
        expect(Number(styleOf(plusOf(row)).minWidth)).toBeGreaterThanOrEqual(target);
      }
    }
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
    await save('Ranger dans Rayon 092 et 9 autres');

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
