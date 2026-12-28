// The field of « Ranger » and what it finds (filing-sheet design D4, D5), then the types and the tags.
import { fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { toastText } from '@/features/edition/__fixtures__/edition';
import { openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  startingContentTypes,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  categoryIconIn,
  chooseAction,
  press,
  scrollCommands,
  settle,
  within,
} from '@/testing/renderApp';

import { patches } from '../__fixtures__/followedItem';
import {
  announcements,
  anItemIn,
  button,
  category,
  CUISINE,
  DEEP,
  DEV,
  fiche,
  field,
  FLAT,
  IA,
  isShown,
  JARDIN,
  kind,
  labels,
  list,
  MAISON,
  move,
  openKind,
  plusOf,
  openSheet,
  pressReturn,
  save,
  shownFiling,
  showSheet,
  TECH,
  type,
  typeText,
  unfold,
} from './__fixtures__/filingSheet';

const typed = () => field().props.value;

// The size of jest is an accessibility one, where the button is in the bar (`layout.test.tsx`).
beforeEach(async () => {
  jest.spyOn(Keyboard, 'dismiss');
  await setFontScale(1);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('The field finds what exists', () => {
  const categories = [
    aCategory(MAISON, 'Maison'),
    aCategory(JARDIN, 'Ménage', { parent_id: MAISON }),
    aCategory(CUISINE, 'Cuisine'),
    aCategory(DEV, 'Cuisine du monde', { parent_id: CUISINE }),
  ];

  test('A category is found whatever its accents and its depth', async () => {
    await showSheet(anItemIn(CUISINE), { categories });
    expect(isShown('Ménage')).toBe(false);

    await typeText('menage');
    expect(labels()).toEqual(['Ménage, dans Maison, 0 élément']);
    expect(within(category('Ménage')).getByText('Maison')).toBeVisible();
    expect(categoryIconIn(category('Ménage'))?.square).toBeNull();
    scrollCommands();
    await move('Ménage');

    expect(typed()).toBe('');
    expect(Keyboard.dismiss).toHaveBeenCalled();
    expect(category('Maison').props.accessibilityState).toMatchObject({ expanded: true });
    expect(shownFiling()).toEqual([['Ménage'], []]);
    // Where it is in the tree, on the screen.
    expect(scrollCommands()).toHaveLength(1);
  });

  test('one found is shown to VoiceOver in its place', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    const announced = announcements();
    await showSheet(anItemIn(CUISINE), { categories });
    await typeText('menage');
    focused.mockClear();

    await move('Ménage');
    await settle();

    // The row is read with the focus: « Ménage, dans Maison, catégorie principale ».
    expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);
    expect(announced).not.toHaveBeenCalled();

    // Taken out from there, it leaves the main place to none: that is said.
    await typeText('menage');
    await chooseAction(category('Ménage'), 'Retirer');
    expect(announced.mock.calls).toEqual([["Sans catégorie, l'élément est dans À trier."]]);
  });

  test('the plus of one found adds it, and shows it in its place too', async () => {
    await showSheet(anItemIn(CUISINE), { categories });
    await typeText('menage');

    await press(plusOf(category('Ménage')));

    expect(typed()).toBe('');
    expect(shownFiling()).toEqual([['Cuisine'], ['Ménage']]);
  });

  test('A category is found however the iPhone types its name', async () => {
    await showSheet(anItemIn(IA), {
      categories: [
        ...FLAT,
        aCategory(30, "Biscuits à la pâte d'amande"),
        aCategory(31, "Pâte d'amande"),
        aCategory(32, 'Œufs', { parent_id: CUISINE }),
      ],
    });

    await typeText('pâte d’amande');
    expect(labels()).toEqual([
      "Pâte d'amande, 0 élément",
      "Biscuits à la pâte d'amande, 0 élément",
    ]);
    await pressReturn();
    expect(shownFiling()).toEqual([["Pâte d'amande"], []]);

    await typeText('oeufs');
    expect(labels()).toEqual(['Œufs, dans Cuisine, 0 élément']);
    await pressReturn();
    expect(shownFiling()).toEqual([['Œufs'], []]);
  });

  test('Two categories of the same name are told apart', async () => {
    await showSheet(anItemIn(CUISINE), {
      categories: [
        ...DEEP,
        aCategory(20, 'Outils', { parent_id: DEV }),
        aCategory(21, 'Outils', { parent_id: MAISON }),
      ],
    });

    await typeText('outils');

    expect(labels()).toEqual([
      'Outils, dans Maison, 0 élément',
      'Outils, dans Tech › Dev, 0 élément',
    ]);
    expect(within(category('Outils', 'dans Maison')).getByText('Maison')).toBeVisible();
    expect(within(category('Outils', 'dans Tech')).getByText('Tech › Dev')).toBeVisible();

    await press(within(category('Outils', 'dans Tech')).getByTestId('category-name'));
    await save('Ranger dans Outils');
    expect(fiche().getByText('Tech › Dev › Outils')).toBeVisible();
  });

  test('The return key does not choose between two of the same name', async () => {
    await showSheet(anItemIn(CUISINE), {
      categories: [
        ...DEEP,
        aCategory(20, 'Outils', { parent_id: DEV }),
        aCategory(21, 'Outils', { parent_id: MAISON }),
      ],
    });
    await typeText('outils');

    await pressReturn();

    expect(typed()).toBe('outils');
    expect(labels()).toHaveLength(2);
    expect(button('Ranger dans Cuisine')).toBeVisible();
  });

  test('The return key chooses only what has this very name', async () => {
    const app = await showSheet(anItemIn(MAISON), { categories });

    await typeText('cuisine');
    expect(labels()).toEqual(['Cuisine, 0 élément', 'Cuisine du monde, dans Cuisine, 0 élément']);
    await pressReturn();
    expect(shownFiling()).toEqual([['Cuisine'], []]);
    expect(typed()).toBe('');

    await typeText('jardin');
    expect(list().getByText('Aucune catégorie de ce nom.')).toBeVisible();
    jest.mocked(Keyboard.dismiss).mockClear();
    await pressReturn();
    // The keyboard is closed by iOS itself, as for any field of one line.
    expect(field().props.submitBehavior ?? 'blurAndSubmit').toBe('blurAndSubmit');
    expect(typed()).toBe('jardin');
    expect(button('Ranger dans Cuisine')).toBeVisible();
    expect(app.writes.requests).toEqual([]);
  });

  test('one already chosen is found too, and not changed by the return key', async () => {
    await showSheet(anItemIn(CUISINE), { categories });

    await typeText('Cuisine');
    await pressReturn();

    expect(typed()).toBe('');
    expect(shownFiling()).toEqual([['Cuisine'], []]);
  });

  test('another kind opened empties the field', async () => {
    await showSheet(anItemIn(CUISINE), { categories });
    await typeText('menage');

    await openKind('Type');
    expect(typed()).toBe('');
    await typeText('tu');
    await openKind('Catégorie');

    expect(typed()).toBe('');
    expect(isShown('Cuisine')).toBe(true);
  });

  test('the open kind touched again keeps what is typed', async () => {
    await showSheet(anItemIn(CUISINE), { categories });
    await typeText('menage');
    scrollCommands();

    await openKind('Catégorie');

    expect(typed()).toBe('menage');
    expect(labels()).toEqual(['Ménage, dans Maison, 0 élément']);
    expect(scrollCommands()).toEqual([]);
  });

  test('what is unfolded comes back once the field is empty', async () => {
    await showSheet(anItemIn(CUISINE), { categories });
    await unfold('Maison');

    await typeText('cui');
    expect(isShown('Maison')).toBe(false);
    await typeText('');

    expect(isShown('Ménage')).toBe(true);
  });

  test('a proposed category found is marked', async () => {
    await showSheet(anItemIn(CUISINE), {
      categories: [
        ...categories,
        aCategory(TECH, 'Kubernetes', { parent_id: MAISON, status: 'proposed' }),
      ],
    });

    await typeText('kube');

    expect(category('Kubernetes').props.accessibilityLabel).toBe(
      'Kubernetes, dans Maison, proposée, 0 élément',
    );
  });
});

describe('A type is chosen', () => {
  const contentTypes = [
    ...startingContentTypes(),
    aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
  ];
  const types = () => within(screen.getByTestId('type-choices')).getAllByRole('button');
  const names = () => types().map((row) => String(row.props.accessibilityLabel).split(', ')[0]);

  test('The types are listed with their proposals', async () => {
    await showSheet(anItemIn(IA, [], { content_type: 'tutorial' }), { contentTypes });

    await openKind('Type');

    expect(types()).toHaveLength(8);
    expect(types().filter((row) => row.props.accessibilityState.selected)).toEqual([
      type('Tutoriel'),
    ]);
    expect(within(type('Guide vidéo')).getByText('Proposé')).toBeVisible();
    expect(list().getAllByText('Proposé')).toHaveLength(1);
    expect(list().getByText('La fiche garde sa mise en forme.')).toBeVisible();
    expect(
      list().getByText("Une correction n'est jamais défaite par une réanalyse."),
    ).toBeVisible();
  });

  test('one is found by its name, and given', async () => {
    await showSheet(anItemIn(IA, [], { content_type: 'tutorial' }), { contentTypes });
    await openKind('Type');

    await typeText('video');
    expect(names()).toEqual(['Guide vidéo']);
    await press(type('Guide vidéo'));

    expect(typed()).toBe('');
    expect(Keyboard.dismiss).toHaveBeenCalled();
    expect(types()).toHaveLength(8);
    expect(kind('Type').props.accessibilityLabel).toBe('Type, Guide vidéo');

    await typeText('tutoriel');
    await pressReturn();
    expect(kind('Type').props.accessibilityLabel).toBe('Type, Tutoriel');
    await typeText('podcast');
    expect(list().getByText('Aucun type de ce nom.')).toBeVisible();
    await pressReturn();
    expect(typed()).toBe('podcast');
  });

  test('an item without a fiche has none to keep', async () => {
    const item = anItem({ title: 'Journal', is_private: true, status: 'extracted' });
    await openFiche([item], { content: { categories: FLAT, contentTypes } });
    await openSheet();

    await openKind('Type');

    expect(list().queryByText('La fiche garde sa mise en forme.')).toBeNull();
  });
});

describe('Tags are chosen, five at most', () => {
  const chosen = () =>
    within(screen.getByTestId('chosen-tags'))
      .getAllByRole('button')
      .map((chip) => chip.props.accessibilityLabel);
  const existing = () =>
    within(screen.getByTestId('existing-tags'))
      .getAllByRole('button')
      .map((row) => row.props.accessibilityLabel);

  test('A typed tag is normalised', async () => {
    const app = await showSheet(anItemIn(IA, [], { tag_ids: [1] }), { tags: [aTag(1, 'java')] });
    app.writes.networkOff = true;
    await openKind('Tags');
    expect(
      list().getByText('5 tags au plus. Écrits en minuscules, avec des tirets.'),
    ).toBeVisible();

    await typeText('Spring Boot');
    await press(button('Créer « spring-boot »'));

    expect(chosen()).toEqual(['Retirer java', 'Retirer spring-boot']);
    expect(typed()).toBe('');
    expect(kind('Tags').props.accessibilityLabel).toBe('Tags, java, spring-boot');
    await save('Ranger dans IA');
    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([
      { tags: ['java', 'spring-boot'] },
    ]);
    expect(toastText()).toBe('Tags modifiés.');
    expect(fiche().getByText('spring-boot')).toBeVisible();
  });

  test('the return key adds a valid tag, known or not', async () => {
    await showSheet(anItemIn(IA), { tags: [aTag(1, 'java')] });
    await openKind('Tags');

    for (const name of ['Java', 'Spring Boot']) {
      await typeText(name);
      await pressReturn();
    }

    expect(chosen()).toEqual(['Retirer java', 'Retirer spring-boot']);
    await typeText('c++');
    await pressReturn();
    expect(typed()).toBe('c++');
  });

  test('An invalid, duplicate or sixth tag is not added', async () => {
    const tags = [
      aTag(1, 'java'),
      aTag(3, 'go'),
      aTag(4, 'docker'),
      aTag(5, 'linux'),
      aTag(6, 'sql'),
      aTag(7, 'rust'),
    ];
    const app = await showSheet(anItemIn(IA, [], { tag_ids: [1, 3, 4, 5, 6] }), { tags });
    await openKind('Tags');
    const five = chosen();
    expect(five).toHaveLength(5);

    for (const name of ['Java', 'c++', 'rust', 'perl']) {
      await typeText(name);
      expect(screen.queryByRole('button', { name: /^Créer / })).toBeNull();
      await pressReturn();
      expect(chosen()).toEqual(five);
    }
    // One that exists is shown, and cannot be added.
    await typeText('rust');
    expect(within(screen.getByTestId('existing-tags')).getByRole('button')).toBeDisabled();
    await save('Ranger dans IA');

    expect(patches(app)).toEqual([]);
  });

  test('a duplicate and an invalid one are not offered while there is room', async () => {
    await showSheet(anItemIn(IA, [], { tag_ids: [1] }), { tags: [aTag(1, 'java')] });
    await openKind('Tags');

    for (const name of ['Java', 'c++']) {
      await typeText(name);
      expect(screen.queryByRole('button', { name: /^Créer / })).toBeNull();
    }
  });

  test('Existing tags are filtered while typing', async () => {
    const tagged = (title: string, tagIds: number[]) => anItem({ title, tag_ids: tagIds });
    const item = anItemIn(IA);
    await openFiche(
      [item, tagged('A', [10, 30]), tagged('B', [10, 30]), tagged('C', [10]), tagged('D', [20])],
      {
        content: {
          categories: FLAT,
          tags: [aTag(10, 'kubernetes', 3), aTag(20, 'kotlin', 1), aTag(30, 'java', 2)],
        },
      },
    );
    await openSheet();
    await openKind('Tags');

    await typeText('k');

    expect(existing()).toEqual(['kotlin, 1 élément', 'kubernetes, 3 éléments']);
    await press(within(screen.getByTestId('existing-tags')).getByText('kotlin'));
    expect(chosen()).toEqual(['Retirer kotlin']);
    expect(existing()).toEqual(['java, 2 éléments', 'kubernetes, 3 éléments']);
  });

  test('VoiceOver is told a tag added, and a tag taken out', async () => {
    await showSheet(anItemIn(IA), { tags: [aTag(1, 'java')] });
    await openKind('Tags');
    const announced = announcements();

    await press(within(screen.getByTestId('existing-tags')).getByText('java'));
    await typeText('Spring Boot');
    await pressReturn();
    await press(button('Retirer java'));

    // Each leaves the row or the chip that was touched: nothing else reads them.
    expect(announced.mock.calls).toEqual([
      ['java ajouté'],
      ['spring-boot ajouté'],
      ['java retiré'],
    ]);
  });

  test('a chosen tag is taken out by its cross', async () => {
    const app = await showSheet(anItemIn(IA, [], { tag_ids: [1, 2] }), {
      tags: [aTag(1, 'java'), aTag(2, 'go')],
    });
    await openKind('Tags');

    await press(button('Retirer java'));
    expect(chosen()).toEqual(['Retirer go']);
    await save('Ranger dans IA');

    expect(patches(app)).toEqual([{ tags: ['go'] }]);
  });
});

test('typing goes back to the top of what is found', async () => {
  await showSheet(anItemIn(IA));
  scrollCommands();

  await fireEvent.changeText(field(), 'cui');

  expect(scrollCommands()).toHaveLength(1);
});
