// The one card that creates, edits and moves a category (classification-actions), on the app's real
// routes. Its tree and its moves: `places.test.tsx`; the keyboard and the large texts:
// `layout.test.tsx`.
import { act, screen, within } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory, lastPage, type Category } from '@/features/offline/__fixtures__/builders';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { watchFields } from '@/testing/fieldCommands';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  allTexts,
  chooseAction,
  headerTitles,
  press,
  pressAlertButton,
  renderApp,
  settle,
  shownTab as shownAppTab,
  styleOf,
  swipeSheetDown,
} from '@/testing/renderApp';
import { CATEGORY_ICONS } from '@/ui/categoryIcons';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill, contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  action,
  actionLabel,
  announcements,
  button,
  cancel,
  choose,
  chosen,
  createLabel,
  field,
  fill,
  headerSymbol,
  openNew,
  openTab,
  path,
  pressAction,
  quoted,
  rows,
  selected,
  shownTab,
  takenHere,
  type,
} from '../__fixtures__/categoryCard';
import { row, sent, showShelves } from '../__fixtures__/shelves';

beforeEach(async () => {
  // Already a mock in React Native's jest setup: restoring mocks does not undo a dark theme.
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
  await setPhone(402);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const AI_READS = "L'IA lit le nom et la description pour ranger.";
const OFFLINE = 'Pas de réseau. Créer et modifier demandent le serveur.';
const DESCRIPTION = 'Description (facultative)';
const NAME_TAKEN = 'urn:hippo:problem:name-taken';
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
const ICONS = Object.values(CATEGORY_ICONS).map(({ name }) => name);
const stored = (name: string) => CATEGORY_PALETTE.find((swatch) => swatch.name === name)!.stored;
const filled = (name: string) => categoryFill(stored(name)).fill;
const coloured = (name: string) => ({ color: stored(name), display_color: stored(name) });

const MAISON = aCategory(4, 'Maison', {
  ...coloured('Ocre'),
  icon: 'house',
  display_icon: 'house',
});
const TRAVAUX = aCategory(5, 'Travaux', { parent_id: 4 });
const TECH = aCategory(9, 'Tech', coloured('Bleu'));
const DEV = aCategory(1, 'Dev', { parent_id: 9 });
const VOYAGES = aCategory(4, 'Voyages');
const CUISINE = aCategory(2, 'Cuisine', { description: 'Recettes', color: '#BC5805' });

const showing = (...categories: Category[]) => showShelves({ content: { categories } });
const edit = async (name: string) => {
  await chooseAction(row(name), 'Modifier…');
  await settle();
};
/** Those offered or selected among these labels, in order. */
const shownAmong = (names: string[], state: { selected?: true } = {}) =>
  screen
    .queryAllByRole('button', state)
    .map((choice) => String(choice.props.accessibilityLabel))
    .filter((label) => names.includes(label));

describe('One card creates, edits and moves a category', () => {
  test('Every way in opens the same card, filled in', async () => {
    const app = await showing(MAISON, TRAVAUX);
    const opened = () => [app.pathname(), path(), field('Nom').props.value, ...shownTab()];

    await openNew();
    expect(opened()).toEqual(['/category/new', 'Premier niveau', '', 'Où la mettre']);
    expect(headerTitles()).toContain('Nouvelle catégorie');
    await cancel();

    await chooseAction(row('Travaux'), 'Nouvelle sous-catégorie');
    await settle();
    expect(opened()).toEqual(['/category/new', 'Maison › Travaux ›', '', 'Où la mettre']);
    await cancel();

    await edit('Travaux');
    expect(opened()).toEqual(['/category/5', 'Maison ›', 'Travaux', 'Couleur et icône']);
    expect(headerTitles()).toContain('Modifier');
    await cancel();

    await chooseAction(row('Travaux'), 'Déplacer vers…');
    await settle();
    expect(opened()).toEqual(['/category/5', 'Maison ›', 'Travaux', 'Où la mettre']);
  });

  test('The header follows what is chosen', async () => {
    await showing(MAISON, TECH);
    await openNew();

    await type('Nom', 'Bricolage');
    expect(field('Nom').props.value).toBe('Bricolage');
    await choose('Maison');
    expect([path(), fill(), headerSymbol()]).toEqual(['Maison ›', filled('Ocre'), 'house']);

    await openTab('Couleur et icône');
    await press(button('Vert'));
    expect([path(), fill(), headerSymbol()]).toEqual(['Maison ›', filled('Vert'), 'house']);
  });

  test('The button says what is missing', async () => {
    const app = await showing(MAISON, aCategory(6, 'Outils', { parent_id: 4 }));
    await openNew();
    expect(actionLabel()).toBe('Donne-lui un nom');

    await type('Nom', 'outils');
    expect(actionLabel()).toBe(createLabel('outils'));
    await choose('Maison');
    expect(actionLabel()).toBe(takenHere('outils'));
    const asked = watchFields();
    await pressAction();
    expect(asked).toEqual([{ command: 'focus', field: 'Nom' }]);
    expect(sent(app)).toEqual([]);

    await choose('Premier niveau');
    expect(actionLabel()).toBe(createLabel('outils'));
  });

  test('The button of the icon opens the colours and the icons', async () => {
    await showing();
    await openNew();
    expect(shownAmong(SWATCHES)).toEqual([]);

    await press(button("Changer la couleur et l'icône"));

    expect(shownTab()).toEqual(['Couleur et icône']);
    expect(shownAmong(SWATCHES)).toEqual(SWATCHES);
    expect(shownAmong(ICONS)).toEqual(ICONS);
  });

  test('What is written on the header is readable', async () => {
    const OUTSIDE = ['#FFE680', '#F4F0EA', '#000000', '#FFFFFF', '#B3366B'];
    const colours = [...CATEGORY_PALETTE.map((swatch) => swatch.stored), ...OUTSIDE];
    for (const scheme of ['light', 'dark'] as const) {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      await showing(
        ...colours.map((color, index) =>
          aCategory(index + 1, `Teinte ${index + 1}`, { color, display_color: color }),
        ),
      );
      for (const index of colours.keys()) {
        await edit(`Teinte ${index + 1}`);
        // A refusal, and what stands for a blank description.
        await type('Nom', 'x'.repeat(51));
        const ground = String(fill());
        const header = screen.getByTestId('card-header');
        const written = [
          ...allTexts(header).map((text) => styleOf(text).color),
          ...[field('Nom'), field(DESCRIPTION)].flatMap((input) => [
            styleOf(input).color,
            input.props.placeholderTextColor,
          ]),
          styleOf(within(button('Annuler')).getByText('Annuler')).color,
        ];
        expect(within(header).getByText('50 caractères au plus.')).toBeVisible();
        expect(within(header).getByText(AI_READS)).toBeVisible();
        expect(written.length).toBeGreaterThan(7);
        for (const colour of written) {
          expect(contrast(String(colour), ground)).toBeGreaterThanOrEqual(4.5);
        }
        await cancel();
        await pressAlertButton('Abandonner');
        await settle();
      }
    }
  });
});

describe('A category is created in a card that tells the AI reads it', () => {
  test('Nothing is sent while the name is blank', async () => {
    const app = await showing();
    await openNew();
    const asked = watchFields();

    for (const name of ['', '   ']) {
      await type('Nom', name);
      expect(actionLabel()).toBe('Donne-lui un nom');
      await pressAction();
      expect(asked.splice(0)).toEqual([{ command: 'focus', field: 'Nom' }]);
    }

    expect(sent(app)).toEqual([]);
    expect(screen.getByText(AI_READS)).toBeVisible();
  });

  test('A root is created with its swatch', async () => {
    const app = await showing();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;
    await openNew();

    await type('Nom', 'Jardin');
    await openTab('Couleur et icône');
    await press(button('Vert'));
    expect(selected('Vert')).toBe(true);
    await pressAction();
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.created(aCategory(12, 'Jardin', { color: '#32851B' })));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Jardin', color: '#32851B' }]]);
    expect(app.pathname()).toBe('/library');
    expect(screen.queryByText(AI_READS)).toBeNull();
    expect(screen.getByText(`${quoted('Jardin')} est créée.`)).toBeVisible();
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test("A subcategory is created under its root with the root's colour", async () => {
    const app = await showing(VOYAGES);
    app.writes.answer(writeAnswers.created(aCategory(13, 'Lille', { parent_id: 4 })));

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    expect(path()).toBe('Voyages ›');
    await openTab('Couleur et icône');
    expect(screen.getAllByRole('button', { name: 'Comme Voyages', selected: true })).toHaveLength(
      2,
    );
    await type('Nom', 'Lille');
    await pressAction();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Lille', parent_id: 4 }]]);
    expect(screen.getByText(`${quoted('Lille')} est dans Voyages.`)).toBeVisible();
  });

  test('A taken name is said under the name', async () => {
    const app = await showing();
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN, 'Pris.'));
    const said = announcements();
    await openNew();

    await type('Nom', 'Jardin');
    await pressAction();

    // Nothing exists yet that could be merged.
    const refused = `${quoted('Jardin')} existe déjà à la racine.`;
    expect(within(screen.getByTestId('card-header')).getByText(refused)).toBeVisible();
    // Read by VoiceOver once it is said (a live region is Android only).
    expect(said().at(-1)).toBe(refused);
    expect(actionLabel()).toBe(takenHere('Jardin'));
    expect(app.pathname()).toBe('/category/new');
    expect(field('Nom').props.value).toBe('Jardin');
    expect(alertsShown()).toEqual([]);

    // Another name can be sent.
    await type('Nom', 'Jardins');
    expect(screen.queryByText(refused)).toBeNull();
    expect(actionLabel()).toBe(createLabel('Jardins'));
  });

  test('a name taken under a subcategory is said with the name of that one alone', async () => {
    const app = await showing(TECH, DEV);
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN));

    await chooseAction(row('Dev'), 'Nouvelle sous-catégorie');
    await type('Nom', 'Rust');
    await pressAction();

    expect(screen.getByText(`${quoted('Rust')} existe déjà sous Dev.`)).toBeVisible();
  });

  test('A name too long is refused before sending', async () => {
    const app = await showing();
    const said = announcements();
    await openNew();

    await type('Nom', 'x'.repeat(51));

    expect(screen.getByText('50 caractères au plus.')).toBeVisible();
    // Said by VoiceOver when it appears, and read with the field.
    expect(said().at(-1)).toBe('50 caractères au plus.');
    expect(field('Nom').props.accessibilityHint).toBe('50 caractères au plus.');
    expect(action()).toBeDisabled();
    await pressAction();
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A subcategory is created under a subcategory', async () => {
    const app = await showing(TECH, DEV);
    app.writes.answer(writeAnswers.created(aCategory(13, 'Rust', { parent_id: 1 })));

    await chooseAction(row('Dev'), 'Nouvelle sous-catégorie');
    expect(path()).toBe('Tech › Dev ›');
    await type('Nom', 'Rust');
    await pressAction();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Rust', parent_id: 1 }]]);
    expect(screen.getByText(`${quoted('Rust')} est dans Tech › Dev.`)).toBeVisible();
  });

  test('A root is created with the colour its header shows', async () => {
    const app = await showing(TECH, aCategory(7, 'IA', coloured('Violet')));
    app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin')));
    await openNew();
    expect(fill()).toBe(filled('Bleu canard'));

    await type('Nom', 'Jardin');
    await pressAction();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Jardin', color: '#088187' }]]);
  });

  test('Without network the card says it and keeps what was typed', async () => {
    const app = await showing(MAISON);
    app.server.answer(answers.noAnswer());
    await act(() => app.engine.sync());
    app.writes.networkOff = true;
    await openNew();
    expect(screen.getByText(OFFLINE)).toBeVisible();

    await type('Nom', 'Jardin');
    app.server.answer(answers.noAnswer());
    await pressAction();
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
    expect([app.pathname(), field('Nom').props.value]).toEqual(['/category/new', 'Jardin']);

    const before = app.writes.requests.length;
    app.writes.networkOff = false;
    await app.syncs({});
    expect(app.writes.requests).toHaveLength(before);
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  test('a creation whose answer is lost is not made again once a sync brings it', async () => {
    const app = await showing(MAISON);
    app.writes.answer(writeAnswers.noAnswer());
    await openNew();
    await type('Nom', 'Jardin');
    await pressAction();
    expect(actionLabel()).toBe(createLabel('Jardin'));
    const before = app.writes.requests.length;

    await app.syncs({ categories: [aCategory(12, 'Jardin')] });
    expect(actionLabel()).toBe(takenHere('Jardin'));
    await pressAction();

    expect(app.writes.requests).toHaveLength(before);
    expect(path()).toBe('Premier niveau');
    expect(app.pathname()).toBe('/category/new');
  });

  test('a sync after a creation shows the new category on the shelves', async () => {
    const app = await showing();
    app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin')));
    app.server.answer(answers.page(lastPage({ categories: [aCategory(12, 'Jardin')] }, 'T3')));
    await openNew();

    await type('Nom', 'Jardin');
    await pressAction();

    expect(row('Jardin')).toBeVisible();
  });
});

describe('The colour of a category is chosen among nine swatches', () => {
  test("Nine swatches, and the root's colour for a subcategory", async () => {
    await showing(VOYAGES);

    await openNew();
    await openTab('Couleur et icône');
    expect(shownAmong(SWATCHES)).toEqual(SWATCHES);
    expect(shownAmong(SWATCHES, { selected: true })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Comme/ })).toBeNull();
    await cancel();

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    await openTab('Couleur et icône');
    expect(shownAmong(SWATCHES)).toEqual(SWATCHES);
    expect(shownAmong(SWATCHES, { selected: true })).toEqual([]);
    expect(screen.getAllByRole('button', { name: 'Comme Voyages', selected: true })).toHaveLength(
      2,
    );
  });

  test('A swatch is sent as its stored colour in both themes', async () => {
    for (const [scheme, drawn] of [
      ['light', '#4B6A3B'],
      ['dark', '#A0C08B'],
    ] as const) {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      const app = await showing();
      app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin', { color: '#32851B' })));
      await openNew();

      await type('Nom', 'Jardin');
      await openTab('Couleur et icône');
      await press(button('Vert'));
      expect(styleOf(within(button('Vert')).getByTestId('swatch'))).toMatchObject({
        backgroundColor: drawn,
      });
      await pressAction();

      expect(sent(app)).toEqual([
        ['POST', '/api/categories', { name: 'Jardin', color: '#32851B' }],
      ]);
    }
  });

  test('A colour stored in lower case selects its swatch', async () => {
    await showing(aCategory(2, 'Cuisine', { color: '#bc5805' }));

    await edit('Cuisine');

    expect(selected('Orange')).toBe(true);
    await press(button('Orange'));
    expect(action()).toBeDisabled();
  });

  test('The colour follows the place until one is chosen', async () => {
    await showing(MAISON, TECH);
    await openNew();

    await choose('Maison');
    expect(fill()).toBe(filled('Ocre'));
    await choose('Tech');
    expect(fill()).toBe(filled('Bleu'));
    await openTab('Couleur et icône');
    await press(button('Vert'));
    expect(fill()).toBe(filled('Vert'));
    await openTab('Où la mettre');
    await choose('Maison');
    expect([path(), fill()]).toEqual(['Maison ›', filled('Vert')]);
  });

  test('a new root keeps its colour whatever a sync brings', async () => {
    const app = await showing(TECH);
    await openNew();
    expect(fill()).toBe(filled('Violet'));

    await app.syncs({ categories: [aCategory(7, 'IA', coloured('Violet'))] });

    expect(fill()).toBe(filled('Violet'));
  });

  test('a swatch chosen is told by a check and a frame, not by its colour', async () => {
    await showing();
    await openNew();
    await openTab('Couleur et icône');
    await press(button('Vert'));

    expect(styleOf(within(button('Vert')).getByTestId('swatch-check'))).toMatchObject({
      width: tokens.sizes.swatchCheck,
      height: tokens.sizes.swatchCheck,
    });
    expect(styleOf(within(button('Vert')).getByTestId('chosen'))).toMatchObject({
      borderColor: tokens.colors.light.text,
      opacity: 1,
    });
    expect(within(button('Bleu')).queryByTestId('swatch-check')).toBeNull();
    expect(within(button('Bleu')).queryByTestId('chosen')).toBeNull();
  });
});

describe('An icon is chosen in a grid', () => {
  const chosenIcons = () => shownAmong(ICONS, { selected: true });
  const symbolSize = (name: string) =>
    button(name)
      .queryAll((node) => /SymbolModule/.test(node.type))
      .map((symbol) => symbol.props.size);

  test("The grid offers every icon, and the parent's for a subcategory", async () => {
    await showing(VOYAGES);

    await openNew();
    await openTab('Couleur et icône');
    expect(shownAmong(ICONS)).toEqual(ICONS);
    expect(new Set(ICONS).size).toBe(ICONS.length);
    expect(chosenIcons()).toEqual([]);
    expect(screen.queryByRole('button', { name: /^Comme/ })).toBeNull();
    await cancel();

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    await openTab('Couleur et icône');
    expect(shownAmong(ICONS)).toEqual(ICONS);
    expect(chosenIcons()).toEqual([]);
    const [, forIcon] = screen.getAllByRole('button', { name: 'Comme Voyages', selected: true });
    expect(forIcon?.props.accessibilityHint).toBe('Icône');
  });

  test('A category is created with its icon', async () => {
    const app = await showing();
    app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin', { icon: 'tree' })));
    await openNew();

    await type('Nom', 'Jardin');
    await openTab('Couleur et icône');
    await press(button('Arbre'));
    expect(chosenIcons()).toEqual(['Arbre']);
    await pressAction();

    expect(sent(app)).toEqual([
      ['POST', '/api/categories', { name: 'Jardin', color: '#3F71D3', icon: 'tree' }],
    ]);
  });

  test('Only the icon is sent when it alone changes', async () => {
    const cuisine = aCategory(2, 'Cuisine', { icon: 'cutlery', display_icon: 'cutlery' });
    const app = await showing(cuisine);
    app.writes.answer(writeAnswers.ok(cuisine));

    await edit('Cuisine');
    expect(chosenIcons()).toEqual(['Couverts']);
    await press(button('Carotte'));
    expect(chosenIcons()).toEqual(['Carotte']);
    expect(within(button('Carotte')).getByTestId('chosen')).toBeTruthy();
    expect(within(button('Couverts')).queryByTestId('chosen')).toBeNull();
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { icon: 'carrot' }]]);
  });

  test('A subcategory takes the icon above it again', async () => {
    const lille = aCategory(5, 'Lille', { parent_id: 4, icon: 'map_pin', display_icon: 'map_pin' });
    const app = await showing(VOYAGES, lille);
    app.writes.answer(writeAnswers.ok(lille));

    await edit('Lille');
    expect(chosenIcons()).toEqual(['Repère de carte']);
    await press(screen.getAllByRole('button', { name: 'Comme Voyages' })[1]!);
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/5', { icon: null }]]);
  });

  test('An icon the app does not know is kept', async () => {
    const newer = { ...aCategory(2, 'Cuisine'), icon: 'hologram', display_icon: 'hologram' };
    const app = await showing(newer as Category);
    app.writes.answer(writeAnswers.ok(newer));

    await edit('Cuisine');
    expect(chosenIcons()).toEqual([]);
    await type(DESCRIPTION, 'Recettes');
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { description: 'Recettes' }]]);
  });

  test('Every icon of the grid can be touched', async () => {
    await showing();
    await openNew();
    await openTab('Couleur et icône');

    const sizes: unknown[] = [];
    for (const [width, scale] of [
      [402, 1],
      [320, 1],
      [402, 3.571],
    ] as const) {
      await setPhone(width, scale);
      for (const name of [...SWATCHES, ...ICONS]) {
        const cell = styleOf(button(name));
        expect(cell.width).toBeGreaterThanOrEqual(44);
        expect(cell.height).toBeGreaterThanOrEqual(44);
      }
      sizes.push(...ICONS.flatMap(symbolSize));
    }
    expect(sizes).toHaveLength(3 * ICONS.length);
    expect(new Set(sizes).size).toBe(1);
  });
});

describe('A category is edited in the same card, that sends only what changed', () => {
  test('Only the changed member is sent', async () => {
    const app = await showing(CUISINE);
    app.writes.answer(writeAnswers.ok(CUISINE));

    await edit('Cuisine');
    expect(field(DESCRIPTION).props.value).toBe('Recettes');
    await type(DESCRIPTION, 'Recettes et astuces');
    await pressAction();

    expect(sent(app)).toEqual([
      ['PATCH', '/api/categories/2', { description: 'Recettes et astuces' }],
    ]);
    expect(app.pathname()).toBe('/library');
    expect(screen.getByText('Enregistré.')).toBeVisible();
  });

  test('Nothing changed keeps Enregistrer disabled', async () => {
    const app = await showing(CUISINE);

    await edit('Cuisine');
    expect(actionLabel()).toBe('Enregistrer');
    expect(action()).toBeDisabled();
    await type('Nom', 'Cuisines');
    expect(action()).not.toBeDisabled();
    await type('Nom', 'Cuisine');

    expect(action()).toBeDisabled();
    await pressAction();
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A name with a line break is shown on one line and not sent untouched', async () => {
    const app = await showing(
      aCategory(7, 'Infra\ncloud', { status: 'proposed', description: 'd'.repeat(250) }),
    );
    app.writes.answer(writeAnswers.ok(aCategory(7, 'Infra\ncloud')));

    // The shelves show it on one line too.
    await edit('Infra cloud');
    expect(field('Nom').props.value).toBe('Infra cloud');
    await press(button('Vert'));
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/7', { color: '#32851B' }]]);
  });

  test('A cleared description is sent as null', async () => {
    const app = await showing(CUISINE);
    app.writes.answer(writeAnswers.ok(CUISINE));

    await edit('Cuisine');
    await type(DESCRIPTION, '');
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { description: null }]]);
  });

  test('The sheet of a proposal says what accepts it', async () => {
    await showing(aCategory(7, 'Kubernetes', { status: 'proposed' }));

    await edit('Kubernetes');

    expect(
      screen.getByText(
        "Proposée par l'IA. Renommer l'accepte ; changer la description, l'emplacement, la couleur ou l'icône, non.",
      ),
    ).toBeVisible();
  });

  test('A taken name under the parent is said under the field', async () => {
    const app = await showing(
      aCategory(3, 'Infra & DevOps'),
      aCategory(7, 'Kubernetes', { parent_id: 3 }),
    );
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN));

    await edit('Kubernetes');
    await type('Nom', 'Conteneurs');
    await pressAction();

    expect(
      screen.getByText(
        `${quoted('Conteneurs')} existe déjà sous Infra & DevOps. Pour réunir les deux, fusionne-les.`,
      ),
    ).toBeVisible();
    expect(app.pathname()).toBe('/category/7');
  });

  test("A subcategory takes its root's colour again", async () => {
    const app = await showing(VOYAGES, aCategory(5, 'Lille', { parent_id: 4, color: '#B3366B' }));
    app.writes.answer(writeAnswers.ok(aCategory(5, 'Lille', { parent_id: 4 })));

    await edit('Lille');
    // A colour outside the palette selects no swatch.
    expect(shownAmong(SWATCHES, { selected: true })).toEqual([]);
    await press(screen.getAllByRole('button', { name: 'Comme Voyages' })[0]!);
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/5', { color: null }]]);
  });

  test('A description too long is refused before sending', async () => {
    const app = await showing(CUISINE);
    const said = announcements();

    await edit('Cuisine');
    await type(DESCRIPTION, 'd'.repeat(201));

    expect(screen.getByText('200 caractères au plus.')).toBeVisible();
    expect(said().at(-1)).toBe('200 caractères au plus.');
    expect(field(DESCRIPTION).props.accessibilityHint).toBe('200 caractères au plus.');
    expect(action()).toBeDisabled();
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A proposal renamed is accepted', async () => {
    const kubernetes = aCategory(7, 'Kubernetes', { status: 'proposed' });
    const renamed = aCategory(7, 'Conteneurs');
    const app = await showing(kubernetes);
    app.writes.answer(writeAnswers.ok(renamed));
    app.server.answer(answers.page(lastPage({ categories: [renamed] }, 'T3')));

    await edit('Kubernetes');
    await type('Nom', 'Conteneurs');
    await pressAction();
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/7', { name: 'Conteneurs' }]]);
    expect(row('Conteneurs')).toBeVisible();
    expect(screen.queryByText('Proposée')).toBeNull();
  });

  test('A name shared before is not refused while it is not touched', async () => {
    const app = await showing(aCategory(6, 'Outils'), aCategory(8, 'Outils', { position: 1 }));
    app.writes.answer(writeAnswers.ok(aCategory(6, 'Outils')));
    await renderedCard('/category/6');
    const labels = [actionLabel()];

    await press(button('Vert'));
    labels.push(actionLabel());
    await pressAction();

    expect(labels).toEqual(['Enregistrer', 'Enregistrer']);
    expect(sent(app)).toEqual([['PATCH', '/api/categories/6', { color: '#32851B' }]]);
  });

  test('A category removed meanwhile is said gone', async () => {
    const app = await showing(aCategory(7, 'Kubernetes'));
    app.writes.answer(writeAnswers.problem(404));

    await edit('Kubernetes');
    await type('Nom', 'Conteneurs');
    await pressAction();

    expect(alertsShown().at(-1)?.title).toBe("Cette catégorie n'existe plus.");
    expect(app.pathname()).toBe('/library');
  });

  test('a name refused where it was is not once a sync brings the category elsewhere', async () => {
    const cuisine = aCategory(2, 'Cuisine', { parent_id: 4 });
    const app = await showing(MAISON, TECH, cuisine);
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN, 'Pris.'));
    await chooseAction(row('Cuisine'), 'Modifier…');
    await settle();
    await type('Nom', 'Outils');
    await pressAction();
    expect(actionLabel()).toBe(takenHere('Outils'));

    await app.syncs({ categories: [{ ...cuisine, parent_id: 9 }] });

    expect(path()).toBe('Tech ›');
    expect(actionLabel()).toBe('Enregistrer');
    expect(action()).toBeEnabled();
    expect(screen.queryByText(/existe déjà/)).toBeNull();
  });

  test('a copy that cannot be read any more keeps what was typed', async () => {
    let broken = false;
    const app = await renderApp({
      content: { categories: [MAISON] },
      initialUrl: '/category/new',
      openDb: async (db: CacheDb) => ({
        ...db,
        all: async (...asked: Parameters<CacheDb['all']>) => {
          if (broken) {
            throw new Error('Injected failure');
          }
          return db.all(...asked);
        },
      }),
    });
    await type('Nom', 'Jardin');
    const name = field('Nom');

    broken = true;
    await app.syncs({ categories: [aCategory(12, 'Actus')] });

    expect(field('Nom')).toBe(name);
    expect(field('Nom').props.value).toBe('Jardin');
    expect(rows()).toContain('Maison');
  });

  test('a sync during the edit keeps what was typed', async () => {
    const app = await showing(CUISINE);
    await edit('Cuisine');
    await type('Nom', 'Plats');

    await app.syncs({ categories: [{ ...CUISINE, description: 'Autre chose' }] });

    expect(field('Nom').props.value).toBe('Plats');
    expect(field(DESCRIPTION).props.value).toBe('Recettes');
  });
});

/** Two rows of the shelves have the same name: the card of one is opened by its route. */
async function renderedCard(url: '/category/6'): Promise<void> {
  const { router } = jest.requireActual<typeof import('expo-router')>('expo-router');
  await act(async () => router.push(url));
  await settle();
}

describe('The sheet of a category or a type keeps what was typed', () => {
  test.each([
    ['« Annuler »', cancel],
    ['pulling it down', swipeSheetDown],
  ])('Closing a sheet with changes asks first, a category by %s', async (_name, leave) => {
    const app = await showing(CUISINE);
    await edit('Cuisine');
    await press(button('Vert'));

    await leave();
    expect(alertsShown().at(-1)?.title).toBe('Abandonner tes changements ?');
    await pressAlertButton('Continuer');
    expect(selected('Vert')).toBe(true);

    await leave();
    await pressAlertButton('Abandonner');
    await settle();
    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
  });

  test('Closing a sheet without changes asks nothing, a subcategory under its parent', async () => {
    const app = await showing(VOYAGES);

    await chooseAction(row('Voyages'), 'Nouvelle sous-catégorie');
    await cancel();

    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/library');
  });

  test('A name refused after the sheet was closed is said, for a category', async () => {
    const app = await showing();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openNew();
    await type('Nom', 'Jardin');
    await pressAction();

    await cancel();
    held.release(writeAnswers.problem(409, NAME_TAKEN));
    await settle();

    expect(alertsShown().map(({ title }) => title)).toEqual([
      `${quoted('Jardin')} existe déjà à la racine.`,
    ]);
    expect(app.pathname()).toBe('/library');
  });

  test('Nothing is chosen in a sheet that is being sent', async () => {
    const app = await showing(MAISON);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openNew();
    await type('Nom', 'Jardin');
    await pressAction();
    expect(actionLabel()).toBe('Envoi au serveur…');
    expect(action()).toBeDisabled();

    await choose('Maison');
    await openTab('Couleur et icône');
    await press(button('Vert'));
    held.release(writeAnswers.problem(409, NAME_TAKEN));
    await settle();

    expect(path()).toBe('Premier niveau');
    expect(selected('Vert')).toBe(false);

    // Answered: the card takes choices again.
    await press(button('Vert'));
    expect(selected('Vert')).toBe(true);
  });

  test('A creation the server does not know keeps what was typed, for a category', async () => {
    const app = await showing();
    app.writes.answer(writeAnswers.problem(404));

    await openNew();
    await type('Nom', 'Jardin');
    await pressAction();

    expect(alertsShown().at(-1)).toMatchObject({
      title: 'Hippo a refusé',
      message: 'Le serveur a refusé ce changement (HTTP 404).',
    });
    expect(app.pathname()).toBe('/category/new');
    expect(field('Nom').props.value).toBe('Jardin');
  });

  test('An edition without answer sends its members again, for a category', async () => {
    const app = await showing(CUISINE);
    app.writes.answer(writeAnswers.noAnswer(), writeAnswers.ok(CUISINE));

    await edit('Cuisine');
    await press(button('Vert'));
    await pressAction();
    await press(button('Orange'));
    await type('Nom', 'Plats');
    await pressAction();

    expect(sent(app)).toEqual([
      ['PATCH', '/api/categories/2', { color: '#32851B' }],
      ['PATCH', '/api/categories/2', { name: 'Plats', color: '#BC5805' }],
    ]);
  });
});

describe('The card of a category, opened and closed', () => {
  test('a category gone before its card opened is said gone', async () => {
    const app = await renderApp({
      content: { categories: [CUISINE] },
      initialUrl: '/category/9',
    });

    expect(app.pathname()).toBe('/category/9');
    expect(screen.getByText("Cette catégorie n'existe plus.")).toBeVisible();
    expect(screen.queryByTestId('category-card')).toBeNull();
    expect(button('Annuler')).toBeVisible();
  });

  test('a link without a valid id opens the shelves', async () => {
    const app = await renderApp({ content: {}, initialUrl: '/category/abc?tab=place' });

    // As `/merge/category/abc` (merge.test.tsx): the path, not the native bar, is checked.
    expect(app.pathname()).toBe('/library');
  });

  test('a new subcategory of a category gone since asks where it goes', async () => {
    await renderApp({ content: { categories: [CUISINE] }, initialUrl: '/category/new?parent=9' });
    await type('Nom', 'Lille');

    expect(actionLabel()).toBe('Choisis où la mettre');
    expect(chosen()).toEqual([]);
    expect(rows()).toEqual(['Premier niveau', 'Cuisine']);
  });

  test('a category synced after the card was closed opens in it', async () => {
    const app = await showing(aCategory(2, 'Cuisine'));
    await edit('Cuisine');
    await cancel();

    await app.syncs({ categories: [aCategory(12, 'Jardin')] });
    await edit('Jardin');

    expect(field('Nom').props.value).toBe('Jardin');
    expect(screen.queryByText("Cette catégorie n'existe plus.")).toBeNull();
  });

  test('Annuler while the creation waits stays on the shelves', async () => {
    const app = await showing();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const said = announcements();
    await openNew();
    await type('Nom', 'Jardin');
    await pressAction();
    expect(said().at(-1)).toBe('Envoi au serveur…');

    await cancel();
    expect(app.pathname()).toBe('/library');
    held.release(writeAnswers.created(aCategory(12, 'Jardin')));
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(shownAppTab()).toBe('library');
    expect(screen.getByText(`${quoted('Jardin')} est créée.`)).toBeVisible();
  });

  test('Annuler while an edition waits stays on the shelves, even when the category is gone', async () => {
    const app = await showing(aCategory(7, 'Kubernetes'));
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await edit('Kubernetes');
    await type('Nom', 'Conteneurs');
    await pressAction();

    await cancel();
    held.release(writeAnswers.problem(404));
    await settle();

    expect(alertsShown().at(-1)?.title).toBe("Cette catégorie n'existe plus.");
    expect(app.pathname()).toBe('/library');
    expect(shownAppTab()).toBe('library');
  });
});
