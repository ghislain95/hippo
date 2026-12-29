// What the user did to the passages of a fiche, laid on the one of Hippo (RG-164, RG-165, fiche-passages
// design D3): the cases of the server, `TestShow` of backend/internal/fiche/show_test.go, as is. A rule
// changes there first, then in both.
import {
  anItem,
  aPassage,
  beforePassages,
  recipeFiche,
  type Fiche,
  type Item,
  type Passage,
} from '@/features/offline/__fixtures__/builders';

import cases from '../../../../backend/internal/fiche/testdata/passages.json';
import { passagesOf, shownFiche, shownText } from './passages';

type SharedCase = {
  name: string;
  analyzed_at: string;
  fiche: Fiche | null;
  passages: Passage[];
  expected: {
    fiche: Fiche | null;
    places: Record<string, string>;
    left: string[];
    annotations: string[];
    search_text: string;
  };
};

const FICHE_AT = '2026-11-20T03:00:00Z';
const TIP: Fiche = {
  template: 'tip',
  tip: 'Laisser refroidir.',
  steps: ['Couper le four.', 'Ouvrir la porte.'],
  materials: [],
  warnings: [],
};
const aTip = (overrides: Partial<Item> = {}) =>
  anItem({ analyzed_at: FICHE_AT, fiche: TIP, ...overrides });
const DOOR = { path: 'steps/1', text: 'Ouvrir la porte.' };

describe('The server and the app lay the passages in the same way', () => {
  const shared = cases as unknown as SharedCase[];

  test('the shared cases are all there', () => {
    expect(shared.length).toBeGreaterThanOrEqual(40);
  });

  test.each(shared.map((each) => [each.name, each] as const))(
    'The shared cases give the same answer: %s',
    (_name, { analyzed_at, fiche, passages, expected }) => {
      const before = JSON.stringify(fiche);

      const item = { analyzed_at, passages, fiche: fiche ?? undefined };
      const shown = shownFiche(item);

      // Compared as text: its members in the same order, which the flat text of the search follows.
      expect(JSON.stringify(shown.fiche ?? null)).toBe(JSON.stringify(expected.fiche));
      expect(Object.fromEntries(shown.places)).toEqual(expected.places);
      expect(shown.left.map(({ id }) => id)).toEqual(expected.left);
      expect(shown.annotations.map(({ id }) => id)).toEqual(expected.annotations);
      expect(shownText(item)).toBe(expected.search_text);
      // The one of Hippo is never written in.
      expect(JSON.stringify(fiche)).toBe(before);
    },
  );
});

describe('The fiche shown', () => {
  test('An item of an older server has no passage', () => {
    const item = beforePassages(aTip());

    expect(passagesOf(item)).toEqual([]);
    expect(shownFiche(item).fiche).toBe(item.fiche);
  });

  test('the same analysis written in another way is the same', () => {
    const item = aTip();
    const passage = aPassage(item, DOOR, "L'entrouvrir.", {
      analyzed_at: '2026-11-20T04:00:00.000+01:00',
    });

    expect(shownFiche({ ...item, passages: [passage] }).places.get(passage.id)).toBe('steps/1');
  });

  test('each entry of a list keeps its key, whatever is added or removed above it', () => {
    const item = anItem({
      analyzed_at: FICHE_AT,
      fiche: {
        ...(recipeFiche as Extract<Fiche, { template: 'recipe' }>),
        ingredients: ['farine', 'sel', 'eau'].map((name) => ({ name, quantity: null })),
      },
    });
    const removed = aPassage(item, { path: 'ingredients/1', text: 'sel' }, null, {
      change: 'removed',
    });
    const added = aPassage(item, { path: 'ingredients/0', text: 'farine' }, 'levain', {
      change: 'added',
    });

    const { keys } = shownFiche({ ...item, passages: [removed, added] });

    expect(keys.get('ingredients')).toEqual(['ingredients/0', added.id, 'ingredients/2']);
  });

  test('it is laid once while neither the fiche nor the passages change', () => {
    const item = aTip();
    const pinned: Item = { ...item, is_pinned: true };
    const passages = [aPassage(item, DOOR, "L'entrouvrir.")];
    const before = shownFiche({ ...item, passages });

    // A pin or a position gives another item, that holds the same fiche: no template is drawn again.
    expect(shownFiche({ ...pinned, passages })).toBe(before);
    expect(shownFiche(item)).toBe(shownFiche(pinned));
    const another = shownFiche({ ...item, passages: [aPassage(item, DOOR, 'La laisser.')] });
    expect(another.fiche).toMatchObject({ steps: ['Couper le four.', 'La laisser.'] });
    expect(shownFiche({ ...item, passages, analyzed_at: '2026-12-01T03:00:00Z' }).left).toEqual(
      passages,
    );
  });
});
