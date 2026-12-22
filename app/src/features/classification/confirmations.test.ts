import {
  categoryMergeConfirmation,
  categoryMergeLine,
  deleteConfirmation,
  tagMergeConfirmation,
  typeDeleteConfirmation,
  typeMergeConfirmation,
} from './confirmations';

const FINAL = "Une fusion ne s'annule pas.";

describe('confirmations', () => {
  test('a category merged into a subcategory, its whole path on one line', () => {
    expect(
      categoryMergeConfirmation({ name: 'Bricolage', item_count: 0 }, 'Mai\nson › Outils', true),
    ).toMatchObject({
      title: 'Fusionner « Bricolage » dans « Mai son › Outils » ?',
      message: `« Bricolage » est vide et disparaît. Ses sous-catégories passent sous Mai son › Outils ; celles de même nom y sont réunies. ${FINAL}`,
    });
  });

  test('a deletion, its name on one line', () => {
    expect(deleteConfirmation('Mé\nnage')).toEqual({
      title: 'Supprimer « Mé nage » ?',
      message: "Elle est vide. La suppression ne s'annule pas.",
      verb: 'Supprimer',
    });
  });

  test('a type deleted, its name on one line', () => {
    expect(typeDeleteConfirmation('Pod\ncast')).toEqual({
      title: 'Supprimer le type « Pod cast » ?',
      message: "Il est vide. La suppression ne s'annule pas.",
      verb: 'Supprimer',
    });
  });

  test.each([
    [3, false, `Ses 3 éléments y passent et « Kubernetes » disparaît. ${FINAL}`],
    [1, false, `Son élément y passe et « Kubernetes » disparaît. ${FINAL}`],
    [0, false, `« Kubernetes » est vide et disparaît. ${FINAL}`],
    [
      2,
      true,
      `Ses 2 éléments y passent et « Kubernetes » disparaît. Ses sous-catégories passent sous Infra & DevOps ; celles de même nom y sont réunies. ${FINAL}`,
    ],
  ])('a category of %i items, with subcategories: %s', (count, subs, message) => {
    expect(
      categoryMergeConfirmation({ name: 'Kubernetes', item_count: count }, 'Infra & DevOps', subs),
    ).toEqual({
      title: 'Fusionner « Kubernetes » dans « Infra & DevOps » ?',
      message,
      verb: 'Fusionner',
    });
  });

  test.each([
    [
      4,
      `Ses 4 éléments y passent. Leurs fiches gardent leur format jusqu'à une réanalyse. ${FINAL}`,
    ],
    [1, `Son élément y passe. Sa fiche garde son format jusqu'à une réanalyse. ${FINAL}`],
    [0, `Il n'a aucun élément. ${FINAL}`],
  ])('a type of %i items', (count, message) => {
    expect(
      typeMergeConfirmation({ name: 'Guide vidéo', item_count: count }, { name: 'Tuto' }),
    ).toEqual({
      title: 'Fusionner le type « Guide vidéo » dans « Tuto » ?',
      message,
      verb: 'Fusionner',
    });
  });

  test.each([
    [6, `Ses 6 éléments portent désormais « kubernetes ». ${FINAL}`],
    [1, `Son élément porte désormais « kubernetes ». ${FINAL}`],
    [0, `Aucun élément ne le porte. ${FINAL}`],
  ])('a tag of %i items', (count, message) => {
    expect(
      tagMergeConfirmation({ name: 'k8s', item_count: count }, { name: 'kubernetes' }),
    ).toEqual({
      title: 'Fusionner le tag « k8s » dans « kubernetes » ?',
      message,
      verb: 'Fusionner',
    });
  });

  test.each([
    [3, 'Ses 3 éléments y passent. La cible garde son nom, sa couleur et sa description.'],
    [1, 'Son élément y passe. La cible garde son nom, sa couleur et sa description.'],
    [0, "Elle n'a aucun élément. La cible garde son nom, sa couleur et sa description."],
  ])('the line above the targets of a category of %i items', (count, line) => {
    expect(categoryMergeLine(count)).toBe(line);
  });
});

test('French quotes hold non-breaking spaces, never plain ones', () => {
  const texts = [
    deleteConfirmation('Ménage'),
    typeDeleteConfirmation('Podcast'),
    categoryMergeConfirmation({ name: 'A', item_count: 2 }, 'B', true),
    typeMergeConfirmation({ name: 'A', item_count: 2 }, { name: 'B' }),
    tagMergeConfirmation({ name: 'a', item_count: 2 }, { name: 'b' }),
  ].flatMap(({ title, message }) => [title, message]);

  for (const text of texts) {
    expect(text).not.toMatch(/« | »/);
  }
  expect(texts.join(' ')).toMatch(/«\u00a0/);
});
