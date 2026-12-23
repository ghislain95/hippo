import { aCategory, aContentType, anItem } from '@/features/offline/__fixtures__/builders';
import { aReview } from '@/testing/review';

import { deckOf } from './deck';

const proposed = { status: 'proposed' as const, item_count: 1 };
const filed = { status: 'analyzed' as const, category_id: 5, content_type: 'recipe' };

/** The cards of a deck: the key of a proposal, the title of an item. */
const names = (review: ReturnType<typeof aReview>) =>
  deckOf(review).map((card) =>
    card.kind === 'proposal' ? card.key : review.items.find((item) => item.id === card.id)?.title,
  );

describe('the order of the cards', () => {
  test('categories, then types, then items, each group in the order answered', () => {
    const review = aReview({
      items: [anItem({ ...filed, title: 'A' }), anItem({ ...filed, title: 'B' })],
      proposed_categories: [aCategory(7, 'Kubernetes', proposed), aCategory(2, 'Jardin', proposed)],
      proposed_content_types: [aContentType('video_guide', 'Guide vidéo', proposed)],
    });

    expect(names(review)).toEqual(['category:7', 'category:2', 'type:video_guide', 'A', 'B']);
  });

  test('what asks for a look comes before the rest, both in the order answered', () => {
    const review = aReview({
      items: [
        anItem({ ...filed, title: 'Fine 1' }),
        anItem({ ...filed, title: 'Failed', status: 'failed' }),
        anItem({ ...filed, title: 'Fine 2' }),
        anItem({ ...filed, title: 'Unsorted', category_id: null }),
      ],
    });

    expect(names(review)).toEqual(['Failed', 'Unsorted', 'Fine 1', 'Fine 2']);
  });

  test('a review holding nothing has no card', () => {
    expect(deckOf(aReview())).toEqual([]);
  });
});

describe('what asks for a look', () => {
  test.each<[string, Parameters<typeof anItem>[0], boolean]>([
    ['nothing to say', {}, false],
    ['no category while analysed', { category_id: null }, true],
    ['a private item without category', { category_id: null, is_private: true }, true],
    ['a proposed category', { category_id: 7 }, true],
    ['another category that is proposed', { secondary_category_ids: [7] }, false],
    ['a proposed type', { content_type: 'video_guide' }, true],
    ['no type', { content_type: null }, false],
    ['a partial content', { content_ok: false }, true],
    ['a content never judged', { content_ok: null }, false],
    ['a failed analysis', { status: 'failed' }, true],
    ['an analysis in the queue', { status: 'queued' }, true],
    ['an analysis sent', { status: 'submitted' }, true],
  ])('%s', (_name, overrides, flagged) => {
    const review = aReview({
      items: [
        anItem({ ...filed, title: 'Before' }),
        anItem({ ...filed, title: 'Seen', ...overrides }),
      ],
      proposed_categories: [aCategory(7, 'Kubernetes', proposed)],
      proposed_content_types: [aContentType('video_guide', 'Guide vidéo', proposed)],
    });

    expect(names(review).slice(2)).toEqual(flagged ? ['Seen', 'Before'] : ['Before', 'Seen']);
  });
});
