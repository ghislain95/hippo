import {
  proposalKey,
  proposalLabel,
  treatedAnnouncement,
  treatedLines,
  withTreatment,
  type ProposalRef,
  type Treatment,
} from './treated';

const kubernetes: ProposalRef = { kind: 'category', id: 7, name: 'Kubernetes' };
const guide: ProposalRef = { kind: 'type', key: 'video_guide', name: 'Guide vidéo' };

describe('treatedLines', () => {
  test.each<[string, ProposalRef, Treatment, number, object]>([
    [
      'an accepted category',
      kubernetes,
      { kind: 'accepted' },
      3,
      { kicker: '✓ Acceptée', title: 'Kubernetes', line: 'Sous Infra · 3 éléments' },
    ],
    [
      'an accepted type',
      guide,
      { kind: 'accepted' },
      4,
      { kicker: '✓ Accepté', title: 'Guide vidéo', line: 'Sous Infra · 3 éléments' },
    ],
    [
      'a renamed category',
      kubernetes,
      { kind: 'renamed', to: 'Conteneurs' },
      3,
      {
        kicker: '✓ Renommée et acceptée',
        title: 'Kubernetes → Conteneurs',
        line: 'Sous Infra · 3 éléments',
      },
    ],
    [
      'a renamed type',
      guide,
      { kind: 'renamed', to: 'Tuto vidéo' },
      4,
      {
        kicker: '✓ Renommé et accepté',
        title: 'Guide vidéo → Tuto vidéo',
        line: 'Sous Infra · 3 éléments',
      },
    ],
    [
      'a merged category',
      kubernetes,
      { kind: 'merged', target: 'Infra & DevOps' },
      3,
      {
        kicker: '✓ Fusionnée',
        title: 'Kubernetes → Infra & DevOps',
        line: '3 éléments passés dans Infra & DevOps',
      },
    ],
    [
      'a merged type of one item',
      guide,
      { kind: 'merged', target: 'Tuto' },
      1,
      { kicker: '✓ Fusionné', title: 'Guide vidéo → Tuto', line: '1 élément passé dans Tuto' },
    ],
    [
      'a merged type without item',
      guide,
      { kind: 'merged', target: 'Tuto' },
      0,
      { kicker: '✓ Fusionné', title: 'Guide vidéo → Tuto', line: '0 élément passé dans Tuto' },
    ],
  ])('%s', (_name, ref, treatment, count, expected) => {
    expect(treatedLines(ref, treatment, { line: 'Sous Infra · 3 éléments', count })).toEqual(
      expected,
    );
  });

  test('names are drawn on one line', () => {
    expect(
      treatedLines(
        { ...guide, name: 'Guide\nvidéo' },
        { kind: 'merged', target: 'Tu\nto' },
        {
          line: '',
          count: 2,
        },
      ),
    ).toEqual({
      kicker: '✓ Fusionné',
      title: 'Guide vidéo → Tu to',
      line: '2 éléments passés dans Tu to',
    });
  });
});

describe('withTreatment', () => {
  test('keys a proposal by its kind and id or key', () => {
    expect(proposalKey(kubernetes)).toBe('category:7');
    expect(proposalKey(guide)).toBe('type:video_guide');
  });

  test('the last treatment wins', () => {
    const accepted = withTreatment(new Map(), 'type:video_guide', { kind: 'accepted' });
    const merged = withTreatment(accepted, 'type:video_guide', { kind: 'merged', target: 'Tuto' });

    expect(accepted.get('type:video_guide')).toEqual({ kind: 'accepted' });
    expect(merged.get('type:video_guide')).toEqual({ kind: 'merged', target: 'Tuto' });
    expect(merged.size).toBe(1);
  });
});

describe('what VoiceOver says of a proposal', () => {
  const usual = { line: 'Sous Infra & DevOps · 3 éléments', count: 3 };

  test.each<[string, ProposalRef, Treatment | undefined, string | null, string]>([
    [
      'an untreated category, its reason unquoted',
      kubernetes,
      undefined,
      'Plusieurs éléments.',
      'Catégorie proposée : Kubernetes, Sous Infra & DevOps, 3 éléments, Plusieurs éléments.',
    ],
    [
      'an untreated type without reason',
      guide,
      undefined,
      null,
      'Type proposé : Guide vidéo, Sous Infra & DevOps, 3 éléments',
    ],
    [
      'an accepted category',
      kubernetes,
      { kind: 'accepted' },
      null,
      'Acceptée : Kubernetes, Sous Infra & DevOps, 3 éléments',
    ],
    [
      'a renamed type',
      guide,
      { kind: 'renamed', to: 'Tuto vidéo' },
      null,
      'Renommé et accepté : Guide vidéo en Tuto vidéo, Sous Infra & DevOps, 3 éléments',
    ],
    [
      'a merged type',
      guide,
      { kind: 'merged', target: 'Tuto' },
      null,
      'Fusionné : Guide vidéo dans Tuto, 3 éléments passés dans Tuto',
    ],
  ])('%s', (_name, ref, treatment, reason, expected) => {
    const label = proposalLabel(ref, treatment, { ...usual, reason });
    expect(label).toBe(expected);
    expect(label).not.toMatch(/[✓→·«»]/);
  });
});

describe('what is announced once a gesture is done', () => {
  test.each<[ProposalRef, Treatment, string]>([
    [kubernetes, { kind: 'accepted' }, 'Kubernetes acceptée'],
    [guide, { kind: 'accepted' }, 'Guide vidéo accepté'],
    [
      kubernetes,
      { kind: 'renamed', to: 'Conteneurs' },
      'Kubernetes renommée Conteneurs et acceptée',
    ],
    [guide, { kind: 'renamed', to: 'Tuto vidéo' }, 'Guide vidéo renommé Tuto vidéo et accepté'],
    [
      kubernetes,
      { kind: 'merged', target: 'Infra & DevOps' },
      'Kubernetes fusionnée dans Infra & DevOps',
    ],
    [
      { kind: 'type', key: 'podcast', name: 'Podcast' },
      { kind: 'merged', target: 'Ressource' },
      'Podcast fusionné dans Ressource',
    ],
  ])('%o %o', (ref, treatment, expected) => {
    expect(treatedAnnouncement(ref, treatment)).toBe(expected);
  });
});
