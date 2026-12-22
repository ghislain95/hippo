import { renameDecision, renamePrompt } from './renamePrompt';

describe('renamePrompt', () => {
  test('a tag, its name on one line', () => {
    expect(renamePrompt('helm\nchart')).toEqual({
      title: 'Renommer le tag',
      message: 'Minuscules, sans accent ; les espaces deviennent des tirets.',
      defaultValue: 'helm chart',
    });
  });
});

describe('renameDecision', () => {
  test.each<[string, string, string, object]>([
    [
      'a tag as typed, trimmed',
      ' Kubernetes Helm ',
      'helm',
      { kind: 'send', name: 'Kubernetes Helm' },
    ],
    ['a blank name', '   ', 'helm', { kind: 'nothing' }],
    ['an empty name', '', 'helm', { kind: 'nothing' }],
    ['the name shown', ' helm ', 'helm', { kind: 'nothing' }],
    ['the name shown on one line', 'helm chart', 'helm\nchart', { kind: 'nothing' }],
    [
      'a tag of 41 characters, cut by the server',
      't'.repeat(41),
      'helm',
      { kind: 'send', name: 't'.repeat(41) },
    ],
  ])('%s', (_name, typed, stored, expected) => {
    expect(renameDecision(typed, stored)).toEqual(expected);
  });
});
