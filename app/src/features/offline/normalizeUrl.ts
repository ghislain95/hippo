const TRACKING: ReadonlySet<string> = new Set(['fbclid', 'gclid', 'igsh', 'si', 'ref']);

/**
 * The normalised form of a link, by which a page already there is found (RG-04, RG-05): the twin of
 * `capture.Normalize` of the server, on the same cases (news-keep design D6). On the string as it
 * is: `URL` re-encodes what the server keeps.
 */
export function normalizeUrl(url: string): string {
  const [withoutFragment] = cut(url, '#');
  const [address, query] = cut(withoutFragment, '?');
  const [scheme, afterScheme] = cut(address, '://');
  if (afterScheme === null) {
    return url;
  }
  const [authority, path] = authorityAndPath(afterScheme);
  const kept = instagramKind(authority, path) !== null ? '' : normalizeQuery(query ?? '');
  return `${scheme.toLowerCase()}://${lowerHost(authority)}${path}${kept === '' ? '' : `?${kept}`}`;
}

/** Whether a link is the address of a reel or a post of Instagram (RG-104). */
export function isInstagramPost(url: string): boolean {
  return instagramKindOf(url) !== null;
}

/** What a link to Instagram is the address of: a reel, a post; null for anything else (RG-104). */
export function instagramKindOf(url: string): InstagramKind | null {
  const [, afterScheme] = cut(cut(cut(url.trim(), '#')[0], '?')[0], '://');
  return afterScheme === null ? null : instagramKind(...authorityAndPath(afterScheme));
}

/** The first segments of a path of youtube.com whose second one is the id of a video. */
const VIDEO_PATHS: ReadonlySet<string> = new Set(['shorts', 'live', 'embed', 'v']);

/**
 * Whether a link names a YouTube video: the twin of `videoID` (`backend/internal/extraction/youtube.go`),
 * on the same cases. A channel, a list or the home page is read as any other page (RG-22, RG-23).
 */
export function isYouTubeVideo(url: string): boolean {
  const [address, query] = cut(cut(url.trim(), '#')[0], '?');
  const [, afterScheme] = cut(address, '://');
  if (afterScheme === null) {
    return false;
  }
  const [authority, path] = authorityAndPath(afterScheme);
  const host = hostOf(authority);
  const [first = '', second = ''] = (unescaped(path) ?? '').slice(1).split('/');
  let id = '';
  if (host === 'youtu.be') {
    id = first;
  } else if (host !== 'youtube.com' && !host.endsWith('.youtube.com')) {
    return false;
  } else if (first === 'watch') {
    id = firstValue(query ?? '', 'v');
  } else if (VIDEO_PATHS.has(first)) {
    id = second;
  }
  return /^[\w-]{11}$/.test(id);
}

/** The value of the first pair of this name; a pair with an escape that is none does not count. */
function firstValue(query: string, name: string): string {
  for (const pair of query.split('&')) {
    const [key, value] = cut(pair, '=').map((part) => unescaped(part ?? ''));
    if (key === name && typeof value === 'string') {
      return value;
    }
  }
  return '';
}

/** What follows `://`, without its query: the authority, then the path without its last slash. */
function authorityAndPath(afterScheme: string): [string, string] {
  const slash = afterScheme.indexOf('/');
  return slash < 0
    ? [afterScheme, '']
    : [afterScheme.slice(0, slash), afterScheme.slice(slash).replace(/\/$/, '')];
}

/** What is before the first `separator`, and after it; null without any. */
function cut(text: string, separator: string): [string, string | null] {
  const at = text.indexOf(separator);
  return at < 0 ? [text, null] : [text.slice(0, at), text.slice(at + separator.length)];
}

/** The host in lower case, the user info and the port as they are. */
function lowerHost(authority: string): string {
  const hostAt = authority.lastIndexOf('@') + 1;
  const hostPort = authority.slice(hostAt);
  // The port of an IPv6 literal follows its closing bracket.
  const end = hostPort.startsWith('[') ? hostPort.indexOf(']') + 1 : hostPort.lastIndexOf(':');
  const host = end <= 0 ? hostPort : hostPort.slice(0, end);
  return authority.slice(0, hostAt) + host.toLowerCase() + hostPort.slice(host.length);
}

/** The host alone, in lower case, without its final dot. */
function hostOf(authority: string): string {
  return authority
    .slice(authority.lastIndexOf('@') + 1)
    .replace(/:\d*$/, '')
    .toLowerCase()
    .replace(/\.$/, '');
}

/** Its escapes read byte by byte, for only ASCII counts here; null with an escape that is none. */
function unescaped(text: string): string | null {
  return /%(?![\da-f]{2})/i.test(text)
    ? null
    : text.replace(/%([\da-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/** The pairs but the empty and the tracking ones, by name, those of one name in their order. */
function normalizeQuery(query: string): string {
  return query
    .split('&')
    .map((pair) => ({ pair, name: cut(pair, '=')[0] }))
    .filter(({ pair, name }) => pair !== '' && !isTracking(name.toLowerCase()))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map(({ pair }) => pair)
    .join('&');
}

const isTracking = (name: string) => TRACKING.has(name) || name.startsWith('utm_');

const INSTAGRAM: ReadonlySet<string> = new Set([
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
]);
export type InstagramKind = 'reel' | 'post';
const POST_KINDS: ReadonlyMap<string, InstagramKind> = new Map([
  ['reel', 'reel'],
  ['reels', 'reel'],
  ['p', 'post'],
]);

/**
 * A reel or a post of Instagram, alone or after a user name, which loses its whole query (RG-05):
 * the twin of `capture.InstagramPostOf`, on the same cases. Its escapes are read first, as `url.Parse`
 * does. An escape that is none makes no address.
 */
function instagramKind(authority: string, path: string): InstagramKind | null {
  const read = unescaped(path);
  if (!INSTAGRAM.has(hostOf(authority)) || read === null) {
    return null;
  }
  let [kind = '', id = '', next = ''] = read.slice(1).split('/');
  if (!POST_KINDS.has(kind) && /^[\w.]{1,30}$/.test(kind) && kind.toLowerCase() !== 'share') {
    [kind, id] = [id, next];
  }
  return /^[\w-]{10,40}$/.test(id) ? (POST_KINDS.get(kind) ?? null) : null;
}
