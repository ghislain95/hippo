// RG-05 in TypeScript, on the cases of the server's own test (news-keep design D6): one list, read
// by both suites, so that the two implementations cannot drift unseen.
import instagramCases from '../../../../backend/internal/capture/testdata/instagram.json';
import cases from '../../../../backend/internal/capture/testdata/normalize.json';

import { isInstagramPost, normalizeUrl } from './normalizeUrl';

test('the cases are those of the server', () => {
  expect(cases.length).toBeGreaterThanOrEqual(40);
});

test.each(cases)('$name', ({ in: url, want }) => {
  expect(normalizeUrl(url)).toBe(want);
});

test('a text that is no URL is left as it is', () => {
  expect(normalizeUrl('octet.example.com/a')).toBe('octet.example.com/a');
});

describe('a reel or a post of Instagram is recognised as the server does', () => {
  test('the cases are those of the server', () => {
    expect(instagramCases.length).toBeGreaterThanOrEqual(51);
  });

  test.each(instagramCases)('$name', ({ in: url, want }) => {
    expect(isInstagramPost(url)).toBe(want !== null);
  });
});
