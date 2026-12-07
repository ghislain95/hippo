import { mapsUrl } from './mapsUrl';

describe('mapsUrl, the search of a place in Apple Plans (design D6)', () => {
  test.each([
    [
      'Café Exemple Vieux-Lille Lille',
      'https://maps.apple.com/?q=Caf%C3%A9%20Exemple%20Vieux-Lille%20Lille',
    ],
    [
      '1 rue A & B, 59000 Lille',
      'https://maps.apple.com/?q=1%20rue%20A%20%26%20B%2C%2059000%20Lille',
    ],
    ['a?b=c#d/e', 'https://maps.apple.com/?q=a%3Fb%3Dc%23d%2Fe'],
    ['', 'https://maps.apple.com/?q='],
  ])('%s', (query, url) => {
    expect(mapsUrl(query)).toBe(url);
  });
});
