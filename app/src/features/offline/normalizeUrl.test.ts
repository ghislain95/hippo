// RG-05 in TypeScript, on the cases of the server's own test (news-keep design D6): one list, read
// by both suites, so that the two implementations cannot drift unseen.
import instagramCases from '../../../../backend/internal/capture/testdata/instagram.json';
import cases from '../../../../backend/internal/capture/testdata/normalize.json';

import { isInstagramPost, isYouTubeVideo, normalizeUrl } from './normalizeUrl';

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

// The cases of `TestVideoID` (backend/internal/extraction/youtube_test.go), its fictitious ids too.
describe('a YouTube video is recognised as the server does', () => {
  const id = 'aaaaaaaaaa1';

  test.each([
    ['watch', `https://www.youtube.com/watch?v=${id}`],
    ['watch with other parameters', `https://www.youtube.com/watch?t=42s&v=${id}&utm_source=x`],
    ['watch in a playlist', `https://www.youtube.com/watch?v=${id}&list=PLxyz`],
    ['watch with an escaped id', 'https://www.youtube.com/watch?v=aaaaaaaaa%2D1'],
    ['watch without www', `https://youtube.com/watch?v=${id}`],
    ['watch on the mobile site', `https://m.youtube.com/watch?v=${id}`],
    ['watch on music', `https://music.youtube.com/watch?v=${id}`],
    ['watch over http with a port', `http://www.youtube.com:8080/watch?v=${id}`],
    ['host in capitals with a final dot', `https://WWW.YouTube.COM./watch?v=${id}`],
    ['short link', `https://youtu.be/${id}`],
    ['short link with tracking', `https://youtu.be/${id}?si=abc&t=10`],
    ['short link with a trailing slash', `https://youtu.be/${id}/`],
    ['short', `https://www.youtube.com/shorts/${id}`],
    ['short on the mobile site', `https://m.youtube.com/shorts/${id}`],
    ['short with a trailing slash', `https://www.youtube.com/shorts/${id}/`],
    ['live', `https://www.youtube.com/live/${id}?feature=share`],
    ['embed', `https://www.youtube.com/embed/${id}`],
    ['embed with further segments', `https://www.youtube.com/embed/${id}/more`],
    ['old form', `https://www.youtube.com/v/${id}`],
    ['id with a dash and an underscore', 'https://youtu.be/a-b_c-d_e-f'],
    ['two v, the first one counts', `https://www.youtube.com/watch?v=${id}&v=bbbbbbbbbb2`],
    ['with a fragment', `https://www.youtube.com/watch?v=${id}#t=10`],
  ])('%s', (_name, url) => {
    expect(isYouTubeVideo(url)).toBe(true);
  });

  test.each([
    ['id of 10 characters', 'https://www.youtube.com/watch?v=aaaaaaaaaa'],
    ['id of 12 characters', 'https://www.youtube.com/watch?v=aaaaaaaaaa12'],
    ['short link id of 10 characters', 'https://youtu.be/aaaaaaaaaa'],
    ['short id of 12 characters', 'https://www.youtube.com/shorts/aaaaaaaaaa12'],
    ['id with a dot', 'https://www.youtube.com/watch?v=aaaaaaaaa.1'],
    ['two v, the first one invalid', `https://www.youtube.com/watch?v=bad&v=${id}`],
    ['watch without v', 'https://www.youtube.com/watch?list=PLxyz'],
    ['watch with an empty v', 'https://www.youtube.com/watch?v='],
    ['shorts without id', 'https://www.youtube.com/shorts/'],
    ['home page', 'https://www.youtube.com/'],
    ['home page without a slash', 'https://www.youtube.com'],
    ['channel handle', 'https://www.youtube.com/@exampletalks'],
    ['channel id', 'https://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx'],
    ['playlist', 'https://www.youtube.com/playlist?list=PLxyz'],
    ['search', 'https://www.youtube.com/results?search_query=sqlite'],
    ['id as a first segment on youtube.com', `https://www.youtube.com/${id}`],
    ['short link home', 'https://youtu.be/'],
    ['a watch form on the short host', `https://youtu.be/watch?v=${id}`],
    ['youtube-nocookie', `https://www.youtube-nocookie.com/embed/${id}`],
    ['youtube.com under another domain', `https://youtube.com.example.com/watch?v=${id}`],
    ['a subdomain of youtu.be', `https://www.youtu.be/${id}`],
    ['a domain ending like youtube.com', `https://notyoutube.com/watch?v=${id}`],
    ['user info naming YouTube', `https://www.youtube.com@example.com/watch?v=${id}`],
    ['an escape that is none', `https://www.youtube.com/watch?v=%zz&v=bad`],
  ])('not a video: %s', (_name, url) => {
    expect(isYouTubeVideo(url)).toBe(false);
  });
});
