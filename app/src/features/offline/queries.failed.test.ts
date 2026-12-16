// The failed items of the copy, for « Échecs » in Réglages (settings design D5): a real copy filled
// by fake sync pages.
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { setUp, syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import { listFailed } from '@/features/offline/queries';

afterEach(tearDown);

const DEV = aCategory(1, 'Dev');
const GO = aCategory(2, 'Go', { parent_id: 1 });

describe('The failed items are read from the copy', () => {
  test('newest update first, with their category, reason and private flag', async () => {
    const older = anItem({
      title: 'Comprendre les generics en Go 1.24',
      status: 'failed',
      last_error: 'too_long',
      category_id: 2,
      updated_at: '2026-12-01T10:00:00Z',
    });
    const newer = anItem({
      title: 'Sans catégorie',
      status: 'failed',
      last_error: 'invalid_response',
      updated_at: '2026-12-02T10:00:00Z',
    });
    const secret = anItem({
      title: 'Privé',
      status: 'failed',
      is_private: true,
      updated_at: '2026-11-30T10:00:00Z',
    });
    const analysed = anItem({ title: 'Analysé', updated_at: '2026-12-03T10:00:00Z' });
    const h = await setUp();
    // Out of order: the order comes from the query.
    await syncLast(h, { items: [secret, older, analysed, newer], categories: [DEV, GO] }, 'T1');

    const failed = await listFailed(h.db);

    expect(failed.map((entry) => entry.title)).toEqual([
      'Sans catégorie',
      'Comprendre les generics en Go 1.24',
      'Privé',
    ]);
    expect(failed[0]).toEqual({
      id: newer.id,
      title: 'Sans catégorie',
      isPrivate: false,
      category: null,
      lastError: 'invalid_response',
    });
    expect(failed[1]).toEqual({
      id: older.id,
      title: 'Comprendre les generics en Go 1.24',
      isPrivate: false,
      category: {
        id: 2,
        name: 'Go',
        color: expect.any(String),
        icon: 'folder',
        parents: [{ id: 1, name: 'Dev' }],
      },
      lastError: 'too_long',
    });
    expect(failed[2]).toEqual(
      expect.objectContaining({ id: secret.id, isPrivate: true, lastError: null }),
    );
  });

  test('a copy without failure lists none', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem(), anItem({ status: 'extracted' })] }, 'T1');

    expect(await listFailed(h.db)).toEqual([]);
  });
});
