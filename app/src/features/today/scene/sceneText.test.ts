import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { asSummary } from '@/testing/review';

import { sceneText } from './sceneText';

const NBSP = '\u00a0';

/** An item in progress, as the copy gives it. */
const inProgress = (overrides: Partial<Item> = {}) => ({
  summary: asSummary(
    anItem({
      id: '01SPRING',
      title: 'Spring Boot',
      read_status: 'in_progress',
      read_progress: 0.42,
      ...overrides,
    }),
  ),
});

describe('The scene says the date and one thing to do', () => {
  test('a review that waits, before an item in progress', () => {
    const review = { items: 6, categories: 1, types: 1 };

    for (const resume of [null, inProgress()]) {
      expect(sceneText({ review, resume })).toEqual({
        overline: 'Revue de la nuit',
        sentence: "J'ai rangé 6 éléments.",
        holdsTitle: false,
        isPrivate: false,
        detail: '1 catégorie et 1 type proposés',
        action: {
          label: 'Faire la revue',
          accessibilityLabel: 'Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés',
          opens: '/review',
        },
      });
    }
  });

  test('one item filed, without a proposal', () => {
    const said = sceneText({ review: { items: 1, categories: 0, types: 0 }, resume: null });

    expect(said).toMatchObject({ sentence: "J'ai rangé 1 élément.", detail: null });
    expect(said?.action.accessibilityLabel).toBe('Faire la revue, 1 élément rangé');
  });

  test('without a review, the item in progress', () => {
    expect(sceneText({ review: null, resume: inProgress() })).toEqual({
      overline: null,
      sentence: `Tu en étais à 42${NBSP}% de «${NBSP}Spring Boot${NBSP}».`,
      holdsTitle: true,
      isPrivate: false,
      detail: null,
      action: {
        label: 'Reprendre',
        accessibilityLabel: 'Reprendre, Spring Boot, en cours, 42 %',
        opens: { pathname: '/item/[id]', params: { id: '01SPRING' } },
      },
    });
  });

  test('an item just begun, without its 0 %', () => {
    // Up to half a percent: the share is written whole.
    for (const read_progress of [0, 0.004]) {
      const said = sceneText({ review: null, resume: inProgress({ read_progress }) });

      expect(said?.sentence).toBe(`Tu as commencé «${NBSP}Spring Boot${NBSP}».`);
      expect(said?.action.accessibilityLabel).toBe('Reprendre, Spring Boot, en cours');
    }
    const further = sceneText({ review: null, resume: inProgress({ read_progress: 0.005 }) });
    expect(further?.sentence).toContain(`Tu en étais à 1${NBSP}%`);
  });

  test('a private item is said private', () => {
    const said = sceneText({ review: null, resume: inProgress({ is_private: true }) });

    expect(said?.isPrivate).toBe(true);
    expect(said?.action.accessibilityLabel).toBe('Reprendre, Spring Boot, privé, en cours, 42 %');
  });

  test('nothing otherwise, and not known while the copy has not answered', () => {
    expect(sceneText({ review: null, resume: null })).toBeNull();
    expect(sceneText(undefined)).toBeUndefined();
  });
});
