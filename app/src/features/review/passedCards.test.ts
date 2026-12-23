import type { PassedCard } from '@/features/offline/passedCards';

import type { DeckCard } from './deck';
import { cardToKeep, cardToMatch, startOf } from './passedCards';

const item = (id: string): DeckCard => ({ kind: 'item', key: `item:${id}`, id });
const proposal = (key: string): DeckCard => ({ kind: 'proposal', key });
const CARDS = [proposal('category:7'), item('A'), item('B'), item('C')];

/** A card kept: an item analysed at 1000 unless told otherwise, a proposal without any analysis. */
const kept = (key: string, analyzedMs = 1000): PassedCard => ({
  key,
  analyzedMs: key.startsWith('item:') ? analyzedMs : null,
});
/** What the copy says of each card now, all analysed at 1000. */
const matchOf = (card: DeckCard) => kept(card.key);

const order = (start: { cards: readonly DeckCard[] }) => start.cards.map(({ key }) => key);

describe('where a review starts', () => {
  test('nothing kept: the order of the deck, nothing passed', () => {
    expect(startOf(CARDS, [], matchOf)).toEqual({ cards: CARDS, passed: [] });
  });

  test('what was passed first, in the order it was passed', () => {
    const start = startOf(CARDS, [kept('item:B'), kept('category:7')], matchOf);

    expect(order(start)).toEqual(['item:B', 'category:7', 'item:A', 'item:C']);
    expect(start.passed).toEqual([kept('item:B'), kept('category:7')]);
  });

  test('a new item is a card to see, in its place among those left', () => {
    const start = startOf([item('NEW'), ...CARDS], [kept('category:7'), kept('item:A')], matchOf);

    expect(order(start)).toEqual(['category:7', 'item:A', 'item:NEW', 'item:B', 'item:C']);
    expect(start.passed).toHaveLength(2);
  });

  test('an item analysed again is a card to see', () => {
    const start = startOf(CARDS, [kept('item:A'), kept('item:B')], (card) =>
      card.key === 'item:A' ? kept('item:A', 2000) : matchOf(card),
    );

    expect(order(start)).toEqual(['item:B', 'category:7', 'item:A', 'item:C']);
    expect(start.passed).toEqual([kept('item:B')]);
  });

  test('a card that matches nothing is never supposed passed', () => {
    const start = startOf(CARDS, [kept('item:A')], (card) =>
      card.key === 'item:A' ? null : matchOf(card),
    );

    expect(start).toEqual({ cards: CARDS, passed: [] });
  });

  test('a card kept that the review does not have, or kept twice, counts for nothing', () => {
    const start = startOf(CARDS, [kept('item:GONE'), kept('item:A'), kept('item:A')], matchOf);

    expect(start.passed).toEqual([kept('item:A')]);
    expect(start.cards).toHaveLength(CARDS.length);
  });
});

describe('what is kept of a card', () => {
  const copied = { analyzedMs: 1000, updatedMs: Date.parse('2026-12-07T02:00:00Z') };

  test('a proposal is told by its key alone', () => {
    expect(cardToKeep(proposal('type:video_guide'), null)).toEqual(kept('type:video_guide'));
    expect(cardToMatch(proposal('type:video_guide'), null, null)).toEqual(kept('type:video_guide'));
  });

  test('an item is told with the date of the analysis its card showed', () => {
    expect(cardToKeep(item('A'), copied)).toEqual(kept('item:A'));
    expect(cardToMatch(item('A'), copied, '2026-12-07T02:00:00Z')).toEqual(kept('item:A'));
  });

  test.each([
    ['an item the copy does not hold', null],
    ['an item the copy holds without its analysis', { ...copied, analyzedMs: null }],
  ])('%s is not kept', (_name, held) => {
    expect(cardToKeep(item('A'), held)).toBeNull();
    expect(cardToMatch(item('A'), held, '2026-12-07T02:00:00Z')).toBeNull();
  });

  test('a copy behind the answer keeps the analysis it shows, but matches nothing', () => {
    expect(cardToKeep(item('A'), copied)).toEqual(kept('item:A'));
    expect(cardToMatch(item('A'), copied, '2026-12-07T02:00:01Z')).toBeNull();
  });

  test('a copy ahead of the answer matches', () => {
    expect(cardToMatch(item('A'), copied, '2026-12-07T01:59:59Z')).toEqual(kept('item:A'));
  });

  test('an answered date that cannot be read matches nothing', () => {
    expect(cardToMatch(item('A'), copied, 'yesterday')).toBeNull();
  });
});
