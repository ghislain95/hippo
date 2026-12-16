import { router } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  inTab,
  listedTitles,
  menuChildStyles,
  press,
  pressTab,
  renderApp,
  searchCommands,
  settle,
  shownTab,
  styleOf,
  typeSearch,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

afterEach(tearDown);

const explore = () => inTab('explore');
const library = () => inTab('library');

async function showExplore(options: AppOptions) {
  const app = await renderApp(options);
  await pressTab('explore');
  return app;
}

/** The labels of the rows of a section, in order. */
function rows(section: 'categories' | 'types'): string[] {
  const labels = explore()
    .getAllByRole('button')
    .map((button) => String(button.props.accessibilityLabel ?? ''));
  return section === 'categories'
    ? labels.filter((label) => /, \d+ éléments?$/.test(label) && !/^[a-z0-9-]+, /.test(label))
    : labels;
}

const row = (name: string) => explore().getByRole('button', { name: new RegExp(`^${name}, `) });

const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));

describe('Explorer shows the category tree with its counts', () => {
  test('The tree lists roots and subcategories by name with their counts', async () => {
    await showExplore({
      content: {
        categories: [
          aCategory(3, 'Java & Spring', { parent_id: 1 }),
          aCategory(1, 'Dev'),
          aCategory(4, 'Bases de données', { parent_id: 1 }),
          aCategory(2, 'Cuisine'),
        ],
        items: [
          anItem({ category_id: 1 }),
          ...items(2, { category_id: 3 }),
          anItem({ category_id: 2 }),
        ],
      },
    });

    expect(rows('categories')).toEqual([
      'Cuisine, 1 élément',
      'Dev, 3 éléments',
      'Bases de données, dans Dev, 0 élément',
      'Java & Spring, dans Dev, 2 éléments',
    ]);
  });

  test('A proposal carries its badge', async () => {
    await showExplore({
      content: {
        categories: [
          aCategory(3, 'Infra & DevOps'),
          aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' }),
        ],
      },
    });

    expect(explore().getAllByText('Proposée')).toHaveLength(1);
    expect(within(row('Kubernetes')).getByText('Proposée')).toBeVisible();
    expect(row('Kubernetes').props.accessibilityLabel).toBe(
      'Kubernetes, dans Infra & DevOps, proposée, 0 élément',
    );
    expect(within(row('Infra & DevOps')).queryByText('Proposée')).toBeNull();
  });

  test('Private items are counted', async () => {
    await showExplore({
      content: {
        categories: [aCategory(9, 'Ménage')],
        items: [anItem({ category_id: 9, is_private: true })],
      },
    });

    expect(rows('categories')).toEqual(['Ménage, 1 élément']);
  });

  test('A subcategory whose root is not in the copy is listed among the roots', async () => {
    await showExplore({
      content: {
        categories: [aCategory(5, 'Lille', { parent_id: 4 }), aCategory(2, 'Cuisine')],
        items: [anItem({ category_id: 5 })],
      },
    });

    expect(rows('categories')).toEqual(['Cuisine, 0 élément', 'Lille, 1 élément']);
  });

  /** Where the content of a row starts. */
  const startOf = (name: string) => Number(styleOf(row(name)).paddingLeft);

  test('A tree of four levels is listed in order with its counts', async () => {
    await showExplore({
      content: {
        categories: [
          aCategory(4, 'Spring Boot', { parent_id: 2 }),
          aCategory(3, 'IA', { parent_id: 9 }),
          aCategory(2, 'Java & Spring', { parent_id: 1 }),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(9, 'Tech'),
        ],
        items: [9, 1, 3, 2, 4].map((id) => anItem({ category_id: id })),
      },
    });

    expect(rows('categories')).toEqual([
      'Tech, 5 éléments',
      'Dev, dans Tech, 3 éléments',
      'Java & Spring, dans Tech › Dev, 2 éléments',
      'Spring Boot, dans Tech › Dev › Java & Spring, 1 élément',
      'IA, dans Tech, 1 élément',
    ]);
    expect(startOf('Dev')).toBeGreaterThan(startOf('Tech'));
    expect(startOf('Java & Spring')).toBeGreaterThan(startOf('Dev'));
    expect(startOf('Spring Boot')).toBeGreaterThan(startOf('Java & Spring'));
    expect(startOf('IA')).toBe(startOf('Dev'));
  });

  test('Beyond the fifth level the rows are set in no further', async () => {
    const levels = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept'];
    await showExplore({
      content: {
        categories: levels.map((name, i) =>
          aCategory(i + 1, name, { parent_id: i === 0 ? null : i }),
        ),
      },
    });

    expect(startOf('Cinq')).toBeGreaterThan(startOf('Quatre'));
    expect(startOf('Six')).toBe(startOf('Cinq'));
    expect(startOf('Sept')).toBe(startOf('Cinq'));
    expect(row('Sept').props.accessibilityLabel).toBe(
      'Sept, dans Un › Deux › Trois › Quatre › Cinq › Six, 0 élément',
    );
  });

  test('At an accessibility text size the rows are set in by a smaller step', async () => {
    const window = Dimensions.get('window');
    const setFontScale = (fontScale: number) =>
      act(async () => Dimensions.set({ window: { ...window, fontScale } }));
    await showExplore({
      content: { categories: [aCategory(9, 'Tech'), aCategory(1, 'Dev', { parent_id: 9 })] },
    });
    const { sm, xl } = tokens.spacing;

    // A row drawn follows the setting of iOS.
    await setFontScale(1);
    expect(startOf('Dev') - startOf('Tech')).toBe(xl);
    await setFontScale(3.571);
    expect(startOf('Dev') - startOf('Tech')).toBe(sm);

    await setFontScale(window.fontScale);
  });

  test('A category whose parent is not in the copy keeps those below it', async () => {
    const app = await showExplore({
      content: {
        categories: [
          aCategory(4, 'Voyages'),
          aCategory(5, 'Lille', { parent_id: 4 }),
          aCategory(6, 'Vieux-Lille', { parent_id: 5 }),
        ],
      },
    });

    await app.syncs({ deletedCategories: [4] });

    expect(rows('categories')).toEqual(['Lille, 0 élément', 'Vieux-Lille, dans Lille, 0 élément']);
    expect(startOf('Vieux-Lille')).toBeGreaterThan(startOf('Lille'));
  });
});

describe('Explorer shows the content types with their counts', () => {
  test('Types are listed by name with their counts and badge', async () => {
    await showExplore({
      content: {
        contentTypes: [
          aContentType('tutorial', 'Tuto'),
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
        ],
        items: [...items(2, { content_type: 'tutorial' }), anItem({ content_type: 'video_guide' })],
      },
    });

    expect(explore().getByRole('header', { name: 'Types' })).toBeVisible();
    expect(rows('types').filter((label) => /^(Guide vidéo|Tuto), /.test(label))).toEqual([
      'Guide vidéo, proposé, 1 élément',
      'Tuto, 2 éléments',
    ]);
    expect(within(row('Guide vidéo')).getByText('Proposé')).toBeVisible();
    expect(within(row('Tuto')).queryByText('Proposé')).toBeNull();
  });
});

describe('Explorer shows the tags carried by an item as a cloud', () => {
  test('A tag carried by no item is not shown', async () => {
    await showExplore({
      content: {
        tags: [aTag(1, 'kubernetes'), aTag(2, 'vinaigre')],
        items: [anItem({ tag_ids: [1] })],
      },
    });

    expect(explore().getByRole('button', { name: 'kubernetes, 1 élément' })).toBeVisible();
    expect(explore().queryByText('vinaigre')).toBeNull();
  });

  test('The size of a tag follows its count', async () => {
    await showExplore({
      content: {
        tags: [aTag(3, 'nas'), aTag(1, 'kubernetes'), aTag(2, 'helm')],
        items: [
          ...items(3, { tag_ids: [1, 2] }),
          ...items(3, { tag_ids: [1] }),
          anItem({ tag_ids: [3] }),
        ],
      },
    });
    const sizeOf = (label: string) =>
      styleOf(within(explore().getByRole('button', { name: label })).getByText(/^[a-z]+$/))
        .fontSize;

    expect(sizeOf('kubernetes, 6 éléments')).toBe(tokens.textSizes.subheading);
    expect(sizeOf('helm, 3 éléments')).toBe(tokens.textSizes.body);
    expect(sizeOf('nas, 1 élément')).toBe(tokens.textSizes.callout);
  });

  test('Without any carried tag there is no Tags section', async () => {
    await showExplore({
      content: { categories: [aCategory(2, 'Cuisine')], tags: [aTag(2, 'vinaigre')] },
    });

    expect(explore().getByRole('header', { name: 'Catégories' })).toBeVisible();
    expect(explore().queryByRole('header', { name: 'Tags' })).toBeNull();
    expect(explore().queryByRole('header', { name: 'Types' })).toBeNull();
  });
});

describe('Explorer follows the copy, online or not', () => {
  test('A sync updates Explorer', async () => {
    const app = await showExplore({ content: { categories: [aCategory(2, 'Cuisine')] } });
    expect(row('Cuisine')).toBeVisible();

    await app.syncs({
      categories: [aCategory(2, 'Recettes')],
      tags: [aTag(5, 'pain')],
      items: [anItem({ tag_ids: [5] })],
    });

    expect(row('Recettes')).toBeVisible();
    expect(explore().queryByText('Cuisine')).toBeNull();
    expect(explore().getByRole('button', { name: 'pain, 1 élément' })).toBeVisible();
  });

  test('Explorer offline shows the copy', async () => {
    await showExplore({
      content: { categories: [aCategory(2, 'Cuisine')] },
      syncedAt: '2026-12-03T08:12:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });

    expect(row('Cuisine')).toBeVisible();
    expect(explore().getByText('Hors ligne · copie de 08:12')).toBeVisible();
  });
});

describe('Explorer says where its gestures are and how to create a category', () => {
  test('The help line is shown below the content', async () => {
    await showExplore({
      content: {
        categories: [aCategory(2, 'Cuisine')],
        contentTypes: [aContentType('recipe', 'Recette')],
        tags: [aTag(1, 'pain')],
        items: [anItem({ category_id: 2, content_type: 'recipe', tag_ids: [1] })],
      },
    });
    const help = 'Appui long sur une catégorie, un type ou un tag pour le gérer.';
    const texts = explore()
      .getByTestId('explore-screen')
      .queryAll((node) => node.type === 'Text')
      .map((node) => String(node.props.children));

    expect(explore().getByText(help)).toBeVisible();
    expect(texts.at(-1)).toBe(help);
    for (const shown of ['Cuisine', 'Recette', 'pain']) {
      expect(texts.indexOf(shown)).toBeGreaterThanOrEqual(0);
      expect(texts.indexOf(shown)).toBeLessThan(texts.indexOf(help));
    }
  });
});

describe('Touching a row opens the library filtered on it', () => {
  const selected = () =>
    library()
      .queryAllByRole('button', { selected: true })
      .map((chip) => chip.props.accessibilityLabel);

  test('A category opens the library on it and its subcategories', async () => {
    const app = await renderApp({
      content: {
        categories: [
          aCategory(1, 'Dev'),
          aCategory(3, 'Java & Spring', { parent_id: 1 }),
          aCategory(2, 'Cuisine'),
        ],
        items: [
          anItem({ title: 'Go', category_id: 1, created_at: '2026-11-03T09:00:00Z' }),
          anItem({ title: 'Spring', category_id: 3, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Kubernetes', category_id: 2, is_pinned: true }),
        ],
      },
    });
    await pressTab('library');
    await press(library().getByRole('button', { name: 'Épinglés' }));
    await typeSearch('kube');
    await settle(50);
    expect(listedTitles()).toEqual(['Kubernetes']);
    await pressTab('explore');

    await press(row('Dev'));

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/library');
    expect(listedTitles()).toEqual(['Go', 'Spring']);
    expect(selected()).toEqual(['Dev']);
    expect(searchCommands()).toEqual(['cancelSearch']);
  });

  test('A type opens the library on it', async () => {
    await showExplore({
      content: {
        contentTypes: [aContentType('recipe', 'Recette'), aContentType('tutorial', 'Tuto')],
        items: [
          anItem({ title: 'Tarte tatin', content_type: 'recipe' }),
          anItem({ title: 'Go', content_type: 'tutorial' }),
        ],
      },
    });

    await press(row('Recette'));

    expect(shownTab()).toBe('library');
    expect(listedTitles()).toEqual(['Tarte tatin']);
    expect(selected()).toEqual(['Recette']);
  });

  test('A tag opens the library on it, leaving an opened item', async () => {
    const opened = anItem({ title: 'Ouvert', user_note: 'Note ouverte' });
    const app = await renderApp({
      content: {
        tags: [aTag(8, 'helm')],
        items: [opened, anItem({ title: 'Chart', tag_ids: [8] })],
      },
    });
    await pressTab('library');
    await press(library().getByRole('button', { name: /^Ouvert/ }));
    expect(library().getByText('Note ouverte')).toBeVisible();
    await pressTab('explore');

    await press(explore().getByRole('button', { name: 'helm, 1 élément' }));

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/library');
    expect(listedTitles()).toEqual(['Chart']);
    expect(selected()).toEqual(['helm']);
    expect(library().queryByText('Note ouverte')).toBeNull();
    expect(router.canGoBack()).toBe(true);
    await act(async () => router.back());
    await settle(50);
    expect(app.pathname()).not.toBe(`/item/${opened.id}`);
    expect(screen.queryByText('Note ouverte')).toBeNull();
  });
});

describe('The rows of Explorer and their context menu', () => {
  test('every row and tag gives the context menu a flat style', async () => {
    await showExplore({
      content: {
        categories: [aCategory(1, 'Dev'), aCategory(4, 'Java & Spring', { parent_id: 1 })],
        contentTypes: [aContentType('recipe', 'Recette')],
        tags: [aTag(1, 'pain')],
        items: [anItem({ category_id: 4, content_type: 'recipe', tag_ids: [1] })],
      },
    });
    const styles = menuChildStyles();

    // Dev, Java & Spring, Recette and pain, at least once each.
    expect(styles.length).toBeGreaterThanOrEqual(4);
    for (const style of styles) {
      // The menu's link (a Radix Slot) drops an array or a function on iOS.
      expect(typeof style).toBe('object');
      expect(style).not.toBeNull();
      expect(Array.isArray(style)).toBe(false);
    }
  });

  test('a tag is a target of 44 points each way', async () => {
    await showExplore({ content: { tags: [aTag(1, 'go')], items: [anItem({ tag_ids: [1] })] } });

    const tag = explore().getByRole('button', { name: 'go, 1 élément' });
    expect(styleOf(tag)).toMatchObject({
      minWidth: tokens.sizes.target,
      minHeight: tokens.sizes.target,
      alignItems: 'center',
    });
  });
});

describe('Explorer says where its gestures are, when it has some', () => {
  test('without any row, no help line', async () => {
    await showExplore({ content: { tags: [aTag(1, 'vinaigre')] } });

    expect(explore().getByRole('button', { name: 'Nouvelle catégorie' })).toBeVisible();
    expect(
      explore().queryByText('Appui long sur une catégorie, un type ou un tag pour le gérer.'),
    ).toBeNull();
  });

  test('a tag is shown and read on one line', async () => {
    await showExplore({
      content: { tags: [aTag(1, 'pain\nfrais')], items: [anItem({ tag_ids: [1] })] },
    });

    // Raw props: the queries of the testing library fold white space.
    const tag = explore().getByRole('button', { name: /^pain/ });
    expect(tag.props.accessibilityLabel).toBe('pain frais, 1 élément');
    expect(within(tag).getByText(/^pain/).props.children).toBe('pain frais');
  });
});
