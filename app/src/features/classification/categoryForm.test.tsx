import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { aCategory, lastPage, type Category } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseAction,
  press,
  pressAlertButton,
  renderApp,
  scrollCommands,
  setHeaderHeight,
  settle,
  shownTab,
  styleOf,
  swipeSheetDown,
} from '@/testing/renderApp';

import { CATEGORY_ICONS } from '@/ui/categoryIcons';
import tokens from '@/ui/theme/tokens.json';

import { shelves, row, sent, showShelves } from './__fixtures__/shelves';

const { AccessibilityInfo, StyleSheet } = ReactNative;

beforeEach(() => {
  // Already a mock in React Native's jest setup: restoring mocks does not undo a dark theme.
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const AI_READS = "Le nom et la description sont lus par l'IA pour ranger tes éléments.";
const SWATCHES = [
  'Bleu',
  'Violet',
  'Bleu canard',
  'Ardoise',
  'Ocre',
  'Orange',
  'Vert',
  'Orchidée',
  'Corail',
];
const PARENT_COLOUR = 'Couleur de la catégorie parente';

const button = (name: string) => screen.getByRole('button', { name });
const field = (label: 'Nom' | 'Description (facultative)') => screen.getByLabelText(label);
const type = async (label: 'Nom' | 'Description (facultative)', text: string) => {
  await fireEvent.changeText(field(label), text);
  await settle(50);
};
const selected = (name: string) => screen.queryByRole('button', { name, selected: true });

/** The titles of the native headers drawn, the sheet's last. */
function headerTitles(): unknown[] {
  return (screen.root?.queryAll((node) => node.type === 'RNSScreenStackHeaderConfig') ?? []).map(
    (node) => node.props.title,
  );
}

async function openNew() {
  await press(shelves().getByRole('button', { name: 'Nouvelle catégorie' }));
}

describe('A category is created in a sheet that tells the AI reads it', () => {
  test('Nouvelle catégorie opens the creation sheet', async () => {
    const app = await showShelves({ content: {} });

    await openNew();

    expect(app.pathname()).toBe('/category/new');
    expect(headerTitles()).toContain('Nouvelle catégorie');
    expect(button('Créer')).toBeVisible();
    expect(selected('Catégorie racine')).toBeVisible();
    expect(button('Sous une autre catégorie…')).toBeVisible();
  });

  test('Créer is disabled while the name is blank', async () => {
    await showShelves({ content: {} });
    await openNew();

    expect(button('Créer')).toBeDisabled();
    await type('Nom', '   ');

    expect(button('Créer')).toBeDisabled();
    expect(screen.getByText(AI_READS)).toBeVisible();
  });

  test('A root is created with its swatch', async () => {
    const app = await showShelves({ content: {} });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;
    await openNew();

    await type('Nom', 'Jardin');
    await press(button('Vert'));
    expect(selected('Vert')).toBeVisible();
    await press(button('Créer'));
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.created(aCategory(12, 'Jardin', { color: '#32851B' })));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Jardin', color: '#32851B' }]]);
    expect(app.pathname()).toBe('/library');
    expect(screen.queryByText(AI_READS)).toBeNull();
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test("A subcategory is created under its root with the root's colour", async () => {
    const app = await showShelves({ content: { categories: [aCategory(4, 'Voyages')] } });
    app.writes.answer(writeAnswers.created(aCategory(13, 'Lille', { parent_id: 4 })));

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    expect(selected('Sous Voyages')).toBeVisible();
    expect(selected(PARENT_COLOUR)).toBeVisible();
    await type('Nom', 'Lille');
    await press(button('Créer'));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Lille', parent_id: 4 }]]);
  });

  test('A subcategory is created under a subcategory', async () => {
    const app = await showShelves({
      content: { categories: [aCategory(9, 'Tech'), aCategory(1, 'Dev', { parent_id: 9 })] },
    });
    app.writes.answer(writeAnswers.created(aCategory(13, 'Rust', { parent_id: 1 })));

    await chooseAction(row('Dev'), 'Nouvelle sous-catégorie');
    expect(selected('Sous Tech › Dev')).toBeVisible();
    await type('Nom', 'Rust');
    await press(button('Créer'));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Rust', parent_id: 1 }]]);
  });

  test('a name taken under a subcategory is said with the name of that one alone', async () => {
    const app = await showShelves({
      content: { categories: [aCategory(9, 'Tech'), aCategory(1, 'Dev', { parent_id: 9 })] },
    });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));

    await chooseAction(row('Dev'), 'Nouvelle sous-catégorie');
    await type('Nom', 'Rust');
    await press(button('Créer'));
    await settle();

    expect(
      screen.getByText('« Rust » existe déjà sous Dev. Pour réunir les deux, fusionne-les.'),
    ).toBeVisible();
  });

  test('A taken name is said under the field with the way to merge', async () => {
    const app = await showShelves({ content: {} });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken', 'Pris.'));
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await openNew();

    await type('Nom', 'Jardin');
    await press(button('Créer'));
    await settle();

    // Read by VoiceOver once it is said (a live region is Android only).
    expect(announce).toHaveBeenLastCalledWith(
      '« Jardin » existe déjà à la racine. Pour réunir les deux, fusionne-les.',
    );
    announce.mockRestore();

    expect(
      screen.getByText('« Jardin » existe déjà à la racine. Pour réunir les deux, fusionne-les.'),
    ).toBeVisible();
    expect(app.pathname()).toBe('/category/new');
    expect(field('Nom').props.value).toBe('Jardin');
    expect(alertsShown()).toEqual([]);
  });

  test('A name too long is refused before sending', async () => {
    const app = await showShelves({ content: {} });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await openNew();

    await type('Nom', 'x'.repeat(51));

    expect(screen.getByText('50 caractères au plus.')).toBeVisible();
    // Said by VoiceOver when it appears, and read with the field.
    expect(announce).toHaveBeenLastCalledWith('50 caractères au plus.');
    expect(field('Nom').props.accessibilityHint).toBe('50 caractères au plus.');
    announce.mockRestore();
    expect(button('Créer')).toBeDisabled();
    await press(button('Créer'));
    expect(app.writes.requests).toHaveLength(0);
  });
});

/** The swatches offered, in order. */
const swatchesShown = () =>
  screen
    .getAllByRole('button')
    .map((choice) => choice.props.accessibilityLabel)
    .filter((label) => SWATCHES.includes(label));

describe('The colour of a category is chosen among nine swatches', () => {
  test("Nine swatches, and the root's colour for a subcategory", async () => {
    await showShelves({ content: { categories: [aCategory(4, 'Voyages')] } });

    await openNew();
    expect(swatchesShown()).toEqual(SWATCHES);
    for (const name of SWATCHES) {
      expect(button(name)).toBeVisible();
      expect(selected(name)).toBeNull();
    }
    expect(screen.queryByRole('button', { name: PARENT_COLOUR })).toBeNull();
    await press(button('Annuler'));

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    expect(swatchesShown()).toEqual(SWATCHES);
    for (const name of SWATCHES) {
      expect(button(name)).toBeVisible();
    }
    expect(selected(PARENT_COLOUR)).toBeVisible();
  });

  test('A swatch is sent as its stored colour in both themes', async () => {
    for (const [scheme, drawn] of [
      ['light', '#4B6A3B'],
      ['dark', '#A0C08B'],
    ] as const) {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      const app = await showShelves({ content: {} });
      app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin', { color: '#32851B' })));
      await openNew();

      await type('Nom', 'Jardin');
      await press(button('Vert'));
      expect(
        StyleSheet.flatten(within(button('Vert')).getByTestId('swatch').props.style),
      ).toMatchObject({ backgroundColor: drawn });
      await press(button('Créer'));
      await settle();

      expect(sent(app)).toEqual([
        ['POST', '/api/categories', { name: 'Jardin', color: '#32851B' }],
      ]);
    }
  });

  test('A colour stored in lower case selects its swatch', async () => {
    await showShelves({
      content: { categories: [aCategory(2, 'Cuisine', { color: '#bc5805' })] },
    });

    await chooseAction(row('Cuisine'), 'Modifier…');

    expect(selected('Orange')).toBeVisible();
    await press(button('Orange'));
    expect(button('Enregistrer')).toBeDisabled();
  });
});

describe('An icon is chosen in a grid', () => {
  const PARENT_ICON = 'Icône de la catégorie parente';
  const ICONS = Object.values(CATEGORY_ICONS).map(({ name }) => name);

  /** The icons offered, in order. */
  const iconsShown = () =>
    screen
      .getAllByRole('button')
      .map((choice) => choice.props.accessibilityLabel)
      .filter((label) => ICONS.includes(label));
  const selectedIcons = () =>
    screen
      .queryAllByRole('button', { selected: true })
      .map((choice) => choice.props.accessibilityLabel)
      .filter((label) => label === PARENT_ICON || ICONS.includes(label));
  const symbolSize = (name: string) =>
    button(name)
      .queryAll((node) => /SymbolModule/.test(node.type))
      .map((symbol) => symbol.props.size);

  const window = ReactNative.Dimensions.get('window');
  const setFontScale = (fontScale: number) =>
    act(async () => ReactNative.Dimensions.set({ window: { ...window, fontScale } }));
  afterEach(() => setFontScale(window.fontScale));

  test("The grid offers every icon, and the parent's for a subcategory", async () => {
    await showShelves({ content: { categories: [aCategory(4, 'Voyages')] } });

    await openNew();
    expect(iconsShown()).toEqual(ICONS);
    expect(selectedIcons()).toEqual([]);
    expect(screen.queryByRole('button', { name: PARENT_ICON })).toBeNull();
    await press(button('Annuler'));

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    expect(iconsShown()).toEqual(ICONS);
    expect(selectedIcons()).toEqual([PARENT_ICON]);
  });

  test('A category is created with its icon', async () => {
    const app = await showShelves({ content: {} });
    app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin', { icon: 'tree' })));
    await openNew();

    await type('Nom', 'Jardin');
    await press(button('Arbre'));
    expect(selectedIcons()).toEqual(['Arbre']);
    await press(button('Créer'));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Jardin', icon: 'tree' }]]);
  });

  test('Only the icon is sent when it alone changes', async () => {
    const cuisine = aCategory(2, 'Cuisine', { icon: 'cutlery', display_icon: 'cutlery' });
    const app = await showShelves({ content: { categories: [cuisine] } });
    app.writes.answer(writeAnswers.ok(cuisine));

    await chooseAction(row('Cuisine'), 'Modifier…');
    expect(selectedIcons()).toEqual(['Couverts']);
    await press(button('Carotte'));
    expect(selectedIcons()).toEqual(['Carotte']);
    // The frame tells it, not the colour alone.
    expect(styleOf(button('Carotte'))).toMatchObject({
      borderWidth: tokens.spacing.xxs,
      borderColor: tokens.colors.light.accent,
    });
    expect(styleOf(button('Couverts')).borderWidth).toBe(0);
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { icon: 'carrot' }]]);
  });

  test('A subcategory takes the icon above it again', async () => {
    const lille = aCategory(5, 'Lille', { parent_id: 4, icon: 'map_pin', display_icon: 'map_pin' });
    const app = await showShelves({ content: { categories: [aCategory(4, 'Voyages'), lille] } });
    app.writes.answer(writeAnswers.ok(lille));

    await chooseAction(row('Lille'), 'Modifier…');
    expect(selectedIcons()).toEqual(['Repère de carte']);
    await press(button(PARENT_ICON));
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/5', { icon: null }]]);
  });

  test('An icon the app does not know is kept', async () => {
    const newer = { ...aCategory(2, 'Cuisine'), icon: 'hologram', display_icon: 'hologram' };
    const app = await showShelves({ content: { categories: [newer as Category] } });
    app.writes.answer(writeAnswers.ok(newer));

    await chooseAction(row('Cuisine'), 'Modifier…');
    expect(selectedIcons()).toEqual([]);
    await type('Description (facultative)', 'Recettes');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { description: 'Recettes' }]]);
  });

  test('Every icon of the grid can be touched', async () => {
    await showShelves({ content: {} });
    await openNew();

    const sizes: unknown[] = [];
    for (const scale of [1, 3.571]) {
      await setFontScale(scale);
      for (const name of ICONS) {
        const { width, height } = styleOf(button(name));
        expect(width).toBeGreaterThanOrEqual(44);
        expect(height).toBeGreaterThanOrEqual(44);
        sizes.push(...symbolSize(name));
      }
    }
    expect(sizes).toHaveLength(2 * ICONS.length);
    expect(new Set(sizes).size).toBe(1);
  });
});

describe('A category is edited in one sheet that sends only what changed', () => {
  const cuisine = aCategory(2, 'Cuisine', { description: 'Recettes', color: '#BC5805' });

  async function edit(name: string) {
    await chooseAction(row(name), 'Modifier…');
  }

  test('Only the changed member is sent', async () => {
    const app = await showShelves({ content: { categories: [cuisine] } });
    app.writes.answer(writeAnswers.ok(cuisine));

    await edit('Cuisine');
    expect(headerTitles()).toContain('Modifier');
    expect(field('Description (facultative)').props.value).toBe('Recettes');
    await type('Description (facultative)', 'Recettes et astuces');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([
      ['PATCH', '/api/categories/2', { description: 'Recettes et astuces' }],
    ]);
    expect(app.pathname()).toBe('/library');
  });

  test('Nothing changed keeps Enregistrer disabled', async () => {
    const app = await showShelves({ content: { categories: [cuisine] } });

    await edit('Cuisine');
    expect(button('Enregistrer')).toBeDisabled();
    await type('Nom', 'Cuisines');
    expect(button('Enregistrer')).not.toBeDisabled();
    await type('Nom', 'Cuisine');

    expect(button('Enregistrer')).toBeDisabled();
    await press(button('Enregistrer'));
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A name with a line break is shown on one line and not sent untouched', async () => {
    const app = await showShelves({
      content: {
        categories: [
          aCategory(7, 'Infra\ncloud', { status: 'proposed', description: 'd'.repeat(250) }),
        ],
      },
    });
    app.writes.answer(writeAnswers.ok(aCategory(7, 'Infra\ncloud')));

    // The shelves show it on one line too.
    await edit('Infra cloud');
    expect(field('Nom').props.value).toBe('Infra cloud');
    await press(button('Vert'));
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/7', { color: '#32851B' }]]);
  });

  test('A cleared description is sent as null', async () => {
    const app = await showShelves({ content: { categories: [cuisine] } });
    app.writes.answer(writeAnswers.ok(cuisine));

    await edit('Cuisine');
    await type('Description (facultative)', '');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { description: null }]]);
  });

  test('The sheet of a proposal says what accepts it', async () => {
    await showShelves({
      content: { categories: [aCategory(7, 'Kubernetes', { status: 'proposed' })] },
    });

    await edit('Kubernetes');

    expect(
      screen.getByText(
        "Proposée par l'IA. Renommer l'accepte ; changer la description, l'emplacement, la couleur ou l'icône, non.",
      ),
    ).toBeVisible();
  });

  test('A taken name under the parent is said under the field', async () => {
    const app = await showShelves({
      content: {
        categories: [aCategory(3, 'Infra & DevOps'), aCategory(7, 'Kubernetes', { parent_id: 3 })],
      },
    });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));

    await edit('Kubernetes');
    await type('Nom', 'Conteneurs');
    await press(button('Enregistrer'));
    await settle();

    expect(
      screen.getByText(
        '« Conteneurs » existe déjà sous Infra & DevOps. Pour réunir les deux, fusionne-les.',
      ),
    ).toBeVisible();
    expect(app.pathname()).toBe('/category/7');
  });

  test("A subcategory takes its root's colour again", async () => {
    const app = await showShelves({
      content: {
        categories: [
          aCategory(4, 'Voyages'),
          aCategory(5, 'Lille', { parent_id: 4, color: '#B3366B' }),
        ],
      },
    });
    app.writes.answer(writeAnswers.ok(aCategory(5, 'Lille', { parent_id: 4 })));

    await edit('Lille');
    // A colour outside the palette selects no swatch (design D5).
    for (const name of SWATCHES) {
      expect(selected(name)).toBeNull();
    }
    await press(button(PARENT_COLOUR));
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/5', { color: null }]]);
  });

  test('A description too long is refused before sending', async () => {
    const app = await showShelves({ content: { categories: [cuisine] } });

    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await edit('Cuisine');
    await type('Description (facultative)', 'd'.repeat(201));

    expect(screen.getByText('200 caractères au plus.')).toBeVisible();
    expect(announce).toHaveBeenLastCalledWith('200 caractères au plus.');
    expect(field('Description (facultative)').props.accessibilityHint).toBe(
      '200 caractères au plus.',
    );
    announce.mockRestore();
    expect(button('Enregistrer')).toBeDisabled();
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A category removed meanwhile is said gone', async () => {
    const app = await showShelves({ content: { categories: [aCategory(7, 'Kubernetes')] } });
    app.writes.answer(writeAnswers.problem(404));

    await edit('Kubernetes');
    await type('Nom', 'Conteneurs');
    await press(button('Enregistrer'));
    await settle();

    expect(alertsShown().at(-1)?.title).toBe("Cette catégorie n'existe plus.");
    expect(app.pathname()).toBe('/library');
  });

  test('a sync during the edit keeps what was typed', async () => {
    const app = await showShelves({ content: { categories: [cuisine] } });
    await edit('Cuisine');
    await type('Nom', 'Plats');

    await app.syncs({ categories: [{ ...cuisine, description: 'Autre chose' }] });

    expect(field('Nom').props.value).toBe('Plats');
    expect(field('Description (facultative)').props.value).toBe('Recettes');
  });
});

describe('A category can be placed under any category that is not below it', () => {
  const picker = () => within(screen.getByTestId('place-picker'));
  const FOLLOWS = 'Ses sous-catégories la suivent.';

  test('A move sends the new parent', async () => {
    const app = await showShelves({
      content: { categories: [aCategory(7, 'Kubernetes'), aCategory(3, 'Infra & DevOps')] },
    });
    app.writes.answer(writeAnswers.ok(aCategory(7, 'Kubernetes', { parent_id: 3 })));

    await chooseAction(row('Kubernetes'), 'Modifier…');
    expect(screen.queryByText(FOLLOWS)).toBeNull();
    await press(button('Sous une autre catégorie…'));
    expect(screen.queryByText(FOLLOWS)).toBeNull();
    await press(picker().getByRole('button', { name: 'Infra & DevOps' }));
    expect(selected('Sous Infra & DevOps')).toBeVisible();
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/7', { parent_id: 3 }]]);
  });

  test('The emplacement leaves out the category and what is below it', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(4, 'Java & Spring', { parent_id: 1 }),
          aCategory(5, 'Maison'),
          aCategory(6, 'Ménage', { parent_id: 5, status: 'proposed' }),
        ],
      },
    });

    await chooseAction(row('Dev'), 'Modifier…');
    await press(button('Sous Tech'));

    const choices = picker().getAllByRole('button');
    expect(choices.map((choice) => choice.props.accessibilityLabel)).toEqual([
      'Catégorie racine',
      'Maison',
      'Ménage, dans Maison',
      'Tech',
    ]);
    // Set in as on the shelves.
    const { lg, sm } = tokens.spacing;
    expect(choices.map((choice) => styleOf(choice).paddingLeft)).toEqual([lg, lg, lg + sm, lg]);
    expect(picker().getByText('Placer « Dev »')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeVisible();
  });

  test('A category with subcategories is moved', async () => {
    const app = await showShelves({
      content: {
        categories: [
          aCategory(1, 'Dev'),
          aCategory(4, 'Java & Spring', { parent_id: 1 }),
          aCategory(9, 'Tech'),
        ],
      },
    });
    app.writes.answer(writeAnswers.ok(aCategory(1, 'Dev', { parent_id: 9 })));

    await chooseAction(row('Dev'), 'Modifier…');
    expect(screen.getByText(FOLLOWS)).toBeVisible();
    await press(button('Sous une autre catégorie…'));
    expect(picker().getByText(FOLLOWS)).toBeVisible();
    await press(picker().getByRole('button', { name: 'Tech' }));
    expect(selected('Sous Tech')).toBeVisible();
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/1', { parent_id: 9 }]]);
  });

  test('A loop the copy did not see is refused by the server', async () => {
    const detail =
      'Une catégorie ne peut être placée ni sous elle-même ni sous une de ses sous-catégories.';
    const app = await showShelves({
      content: { categories: [aCategory(1, 'Dev'), aCategory(4, 'Java')] },
    });
    app.writes.answer(writeAnswers.problem(400, 'urn:hippo:problem:category-loop', detail));

    await chooseAction(row('Java'), 'Modifier…');
    await press(button('Sous une autre catégorie…'));
    await press(picker().getByRole('button', { name: 'Dev' }));
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/4', { parent_id: 1 }]]);
    expect(alertsShown().at(-1)).toMatchObject({ title: 'Hippo a refusé', message: detail });
    expect(app.pathname()).toBe('/category/4');
    expect(selected('Sous Dev')).toBeVisible();
  });

  test('The emplacement tells apart two categories of the same name', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Outils', { parent_id: 1 }),
          aCategory(5, 'Maison'),
          aCategory(6, 'Outils', { parent_id: 5 }),
          aCategory(7, 'Bricolage'),
        ],
      },
    });

    await chooseAction(row('Bricolage'), 'Modifier…');
    await press(button('Sous une autre catégorie…'));

    expect(
      picker()
        .getAllByRole('button')
        .map((choice) => choice.props.accessibilityLabel),
    ).toEqual([
      'Catégorie racine',
      'Maison',
      'Outils, dans Maison',
      'Tech',
      'Dev, dans Tech',
      'Outils, dans Tech › Dev',
    ]);
    expect(picker().getAllByText('Outils')).toHaveLength(2);
  });
});

test('a sync after a creation shows the new category on the shelves', async () => {
  const app = await showShelves({ content: {} });
  app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin')));
  app.server.answer(answers.page(lastPage({ categories: [aCategory(12, 'Jardin')] }, 'T3')));
  await openNew();

  await type('Nom', 'Jardin');
  await press(button('Créer'));
  await settle();

  expect(row('Jardin')).toBeVisible();
});

describe('The sheet of a category or a type keeps what was typed', () => {
  const cuisine = aCategory(2, 'Cuisine', { description: 'Recettes', color: '#BC5805' });

  test.each([
    ['« Annuler »', () => press(button('Annuler'))],
    ['pulling it down', swipeSheetDown],
  ])('Closing a sheet with changes asks first, a category by %s', async (_name, leave) => {
    const app = await showShelves({ content: { categories: [cuisine] } });
    await chooseAction(row('Cuisine'), 'Modifier…');
    await press(button('Vert'));

    await leave();
    expect(alertsShown().at(-1)?.title).toBe('Abandonner tes changements ?');
    await pressAlertButton('Continuer');
    expect(selected('Vert')).toBeVisible();

    await leave();
    await pressAlertButton('Abandonner');
    await settle();
    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
  });

  test('Closing a sheet without changes asks nothing, a subcategory under its parent', async () => {
    const app = await showShelves({ content: { categories: [aCategory(4, 'Voyages')] } });

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    await press(button('Annuler'));

    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/library');
  });

  test('A name refused after the sheet was closed is said, for a category', async () => {
    const app = await showShelves({ content: {} });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openNew();
    await type('Nom', 'Jardin');
    await press(button('Créer'));

    await press(button('Annuler'));
    held.release(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await settle();

    expect(alertsShown().map(({ title }) => title)).toEqual([
      '« Jardin » existe déjà à la racine. Pour réunir les deux, fusionne-les.',
    ]);
    expect(app.pathname()).toBe('/library');
  });

  test('Nothing is chosen in a sheet that is being sent', async () => {
    const app = await showShelves({ content: {} });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openNew();
    await type('Nom', 'Jardin');
    await press(button('Créer'));

    await press(button('Vert'));
    await press(button('Sous une autre catégorie…'));
    held.release(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await settle();

    expect(screen.getByLabelText('Nom')).toBeVisible();
    expect(selected('Vert')).toBeNull();

    // Answered: the sheet takes choices again.
    await press(button('Vert'));
    expect(selected('Vert')).toBeVisible();
  });

  test('A refused name brings the sheet back to its top, for a category', async () => {
    const app = await showShelves({ content: {} });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await openNew();
    await setHeaderHeight(60);
    await type('Nom', 'Jardin');
    scrollCommands();

    await press(button('Créer'));
    await settle();

    expect(scrollCommands()).toEqual([{ y: -60, animated: true }]);
  });

  test('A creation the server does not know keeps what was typed, for a category', async () => {
    const app = await showShelves({ content: {} });
    app.writes.answer(writeAnswers.problem(404));

    await openNew();
    await type('Nom', 'Jardin');
    await press(button('Créer'));
    await settle();

    expect(alertsShown().at(-1)).toMatchObject({
      title: 'Hippo a refusé',
      message: 'Le serveur a refusé ce changement (HTTP 404).',
    });
    expect(app.pathname()).toBe('/category/new');
    expect(field('Nom').props.value).toBe('Jardin');
  });

  test('An edition without answer sends its members again, for a category', async () => {
    const app = await showShelves({ content: { categories: [cuisine] } });
    app.writes.answer(writeAnswers.noAnswer(), writeAnswers.ok(cuisine));

    await chooseAction(row('Cuisine'), 'Modifier…');
    await press(button('Vert'));
    await press(button('Enregistrer'));
    await settle();
    await press(button('Orange'));
    await type('Nom', 'Plats');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([
      ['PATCH', '/api/categories/2', { color: '#32851B' }],
      ['PATCH', '/api/categories/2', { name: 'Plats', color: '#BC5805' }],
    ]);
  });

  test('a category gone before its sheet opened is said gone', async () => {
    const app = await renderApp({
      content: { categories: [cuisine] },
      initialUrl: '/category/9',
    });

    expect(app.pathname()).toBe('/category/9');
    expect(screen.getByText("Cette catégorie n'existe plus.")).toBeVisible();
    expect(button('Annuler')).toBeVisible();
  });
});

describe('The sheet of a category, opened and closed', () => {
  test('a category synced after the sheet was closed opens in it', async () => {
    const app = await showShelves({ content: { categories: [aCategory(2, 'Cuisine')] } });
    await chooseAction(row('Cuisine'), 'Modifier…');
    await press(button('Annuler'));

    await app.syncs({ categories: [aCategory(12, 'Jardin')] });
    await chooseAction(row('Jardin'), 'Modifier…');
    await settle();

    expect(field('Nom').props.value).toBe('Jardin');
    expect(screen.queryByText("Cette catégorie n'existe plus.")).toBeNull();
  });

  test('Annuler while the creation waits stays on the shelves', async () => {
    const app = await showShelves({ content: {} });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openNew();
    await type('Nom', 'Jardin');
    await press(button('Créer'));

    expect(screen.getByText('Envoi au serveur…')).toBeVisible();
    expect(screen.getAllByLabelText('Envoi au serveur…').length).toBeGreaterThanOrEqual(2);
    await press(button('Annuler'));
    expect(app.pathname()).toBe('/library');
    held.release(writeAnswers.created(aCategory(12, 'Jardin')));
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(shownTab()).toBe('library');
  });

  test('Annuler while an edition waits stays on the shelves, even when the category is gone', async () => {
    const app = await showShelves({ content: { categories: [aCategory(7, 'Kubernetes')] } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await chooseAction(row('Kubernetes'), 'Modifier…');
    await type('Nom', 'Conteneurs');
    await press(button('Enregistrer'));

    await press(button('Annuler'));
    held.release(writeAnswers.problem(404));
    await settle();

    expect(alertsShown().at(-1)?.title).toBe("Cette catégorie n'existe plus.");
    expect(app.pathname()).toBe('/library');
    expect(shownTab()).toBe('library');
  });

  test('names are shown on one line in the emplacement', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(3, 'Infra\ncloud'),
          aCategory(7, 'Kubernetes', { parent_id: 3 }),
          aCategory(9, 'Ménage'),
        ],
      },
    });

    await chooseAction(row('Kubernetes'), 'Modifier…');
    expect(selected('Sous Infra cloud')).toBeVisible();
    await press(button('Sous Infra cloud'));

    expect(
      within(screen.getByTestId('place-picker'))
        .getAllByRole('button')
        .map((choice) => choice.props.accessibilityLabel),
    ).toEqual(['Catégorie racine', 'Infra cloud', 'Ménage']);
  });
});

test('a swatch takes its sizes from the theme', async () => {
  await showShelves({ content: {} });
  await openNew();
  await press(button('Vert'));

  const swatch = within(button('Vert')).getByTestId('swatch');
  expect(StyleSheet.flatten(swatch.props.style)).toMatchObject({
    width: tokens.sizes.swatch,
    height: tokens.sizes.swatch,
  });
  expect(
    StyleSheet.flatten(within(button('Vert')).getByTestId('swatch-check').props.style),
  ).toMatchObject({
    width: tokens.sizes.swatchCheck,
    height: tokens.sizes.swatchCheck,
  });
});
