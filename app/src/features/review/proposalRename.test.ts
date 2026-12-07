import { proposalRenameDecision, proposalRenamePrompt } from './proposalRename';
import type { ProposalRef } from './treated';

const kubernetes: ProposalRef = { kind: 'category', id: 7, name: 'Kubernetes' };
const twoLines: ProposalRef = { kind: 'category', id: 8, name: 'Kubernetes\nOps' };
const guide: ProposalRef = { kind: 'type', key: 'video_guide', name: 'Guide vidéo' };

describe('proposalRenamePrompt', () => {
  test('a category says the AI reads its name', () => {
    expect(proposalRenamePrompt(kubernetes)).toEqual({
      title: 'Renommer et accepter',
      message: "Le nouveau nom est lu par l'IA pour ranger tes éléments.",
      defaultValue: 'Kubernetes',
      verb: 'Accepter',
    });
  });

  test('a type has no message, its name on one line', () => {
    expect(proposalRenamePrompt({ ...guide, name: 'Guide\nvidéo' })).toEqual({
      title: 'Renommer et accepter',
      message: undefined,
      defaultValue: 'Guide vidéo',
      verb: 'Accepter',
    });
  });
});

describe('proposalRenameDecision', () => {
  const long = (n: number) => 'é'.repeat(n);

  test.each<[string, string, ProposalRef, object]>([
    ['blank', '   ', kubernetes, { kind: 'nothing' }],
    ['unchanged', 'Kubernetes', kubernetes, { kind: 'accept' }],
    ['unchanged with spaces', '  Kubernetes ', kubernetes, { kind: 'accept' }],
    ['unchanged with a stored line break', 'Kubernetes Ops', twoLines, { kind: 'accept' }],
    ['a new name, trimmed', '  Conteneurs ', kubernetes, { kind: 'send', name: 'Conteneurs' }],
    ['50 code points for a category', long(50), kubernetes, { kind: 'send', name: long(50) }],
    [
      '51 code points for a category',
      long(51),
      kubernetes,
      { kind: 'tooLong', message: '50 caractères au plus.' },
    ],
    ['40 code points for a type', long(40), guide, { kind: 'send', name: long(40) }],
    [
      '41 code points for a type',
      long(41),
      guide,
      { kind: 'tooLong', message: "Le nom d'un type a 40 caractères au plus." },
    ],
    ['emoji count as one', '🚀'.repeat(40), guide, { kind: 'send', name: '🚀'.repeat(40) }],
  ])('%s', (_name, typed, ref, expected) => {
    expect(proposalRenameDecision(typed, ref)).toEqual(expected);
  });
});
