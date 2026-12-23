// What the fiche shows of its links (RG-144, RG-145, related-items design D11). Pure; the items and
// their sentences are invented.
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';

import { foldOf, linksOf, removalAlertOf, type Link } from './related';
import { plainSpaces, relatedLabel, relatedOriginText, relatedText, seeOtherLinks } from './texts';

type Related = Item['related'][number];

const adds = 'Donne la commande de sauvegarde.';
const completedBy = (id: string): Related => ({ item_id: id, relation: 'completed_by', adds });

const aLink = (overrides: Partial<Link> = {}): Link => ({
  id: 'B',
  title: 'Orane sur un NAS',
  relation: 'completed_by',
  adds,
  ...overrides,
});
const links = (count: number) => Array.from({ length: count }, (_, i) => aLink({ id: `L${i}` }));

describe('The links of an item', () => {
  test('each has the title the copy holds now, in the order of the server', () => {
    const item = anItem({ related: [completedBy('C'), completedBy('B')] });

    expect(linksOf({ item, relatedTitles: { B: 'Orane sur un NAS', C: 'Orane 3' } }, [])).toEqual([
      { id: 'C', title: 'Orane 3', relation: 'completed_by', adds },
      { id: 'B', title: 'Orane sur un NAS', relation: 'completed_by', adds },
    ]);
  });

  test('an item without the member has none', () => {
    const { related: _, ...older } = anItem();

    expect(linksOf({ item: older as Item, relatedTitles: {} }, [])).toEqual([]);
  });

  test('a link to an item the copy does not hold is left out', () => {
    const item = anItem({ related: [completedBy('C'), completedBy('B')] });

    expect(linksOf({ item, relatedTitles: { B: 'Orane sur un NAS' } }, [])).toHaveLength(1);
  });

  test('a pair removed is left out from both sides, and no other', () => {
    const removed = [{ itemId: 'A', otherId: 'B' }];
    const relatedTitles = { A: 'Installer Orane', B: 'Orane sur un NAS', C: 'Orane 3' };
    const idsOf = (id: string, others: string[]) =>
      linksOf(
        { item: anItem({ id, related: others.map(completedBy) }), relatedTitles },
        removed,
      ).map((link) => link.id);

    expect(idsOf('A', ['C', 'B'])).toEqual(['C']);
    expect(idsOf('B', ['C', 'A'])).toEqual(['C']);
    expect(idsOf('C', ['B', 'A'])).toEqual(['B', 'A']);
  });
});

describe('Three links are shown, the others folded', () => {
  test.each([
    [1, 1, 0],
    [3, 3, 0],
    [4, 3, 1],
    [5, 3, 2],
  ])('of %i, %i are shown and %i folded', (count, shown, others) => {
    const fold = foldOf(links(count), false);

    expect(fold.shown.map((link) => link.id)).toEqual(
      links(count)
        .slice(0, shown)
        .map((link) => link.id),
    );
    expect(fold.others).toBe(others);
  });

  test('unfolded, all are shown', () => {
    expect(foldOf(links(5), true)).toEqual({ shown: links(5), others: 0 });
  });

  test('the row names how many are folded', () => {
    expect(seeOtherLinks(1)).toBe("Voir l'autre lien");
    expect(seeOtherLinks(2)).toBe('Voir les 2 autres');
  });
});

describe('The words of a link', () => {
  test('the AI is named, for one link and for several', () => {
    expect(relatedOriginText(1)).toBe("Lien trouvé et phrase écrite par l'IA");
    expect(relatedOriginText(2)).toBe("Liens trouvés et phrases écrites par l'IA");
  });

  test('the relation is read from the fiche shown', () => {
    const text = (link: Link) => plainSpaces(relatedText(link));

    expect(text(aLink())).toBe('Complétée par « Orane sur un NAS »');
    expect(text(aLink({ relation: 'completes', title: 'Installer Orane' }))).toBe(
      'Complète « Installer Orane »',
    );
  });

  test('VoiceOver reads the relation and the title, then the sentence, as two sentences', () => {
    expect(relatedLabel(aLink())).toBe(`Complétée par Orane sur un NAS. ${adds}`);
    expect(relatedLabel(aLink({ relation: 'completes', title: 'Pourquoi Orane ?' }))).toBe(
      `Complète Pourquoi Orane ? ${adds}`,
    );
  });
});

describe('What a removal says', () => {
  test('nothing once the link is gone, now or before', () => {
    expect(removalAlertOf({ kind: 'done', data: undefined })).toBeNull();
    expect(removalAlertOf({ kind: 'gone' })).toBeNull();
    expect(removalAlertOf({ kind: 'busy' })).toBeNull();
  });

  test('that it could not be done without answer', () => {
    expect(removalAlertOf({ kind: 'noAnswer' })).toEqual({
      title: 'Retrait impossible : serveur injoignable. Réessaie avec le réseau.',
    });
  });

  test('the refusal of the server, as the other network actions say it', () => {
    expect(removalAlertOf({ kind: 'tokenRefused' })?.title).toBe('Accès refusé');
    expect(removalAlertOf({ kind: 'refused', status: 500, type: null, detail: null })?.title).toBe(
      'Hippo a refusé',
    );
  });
});
