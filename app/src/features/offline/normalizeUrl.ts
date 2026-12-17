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
  const kept = namesInstagramPost(authority, path) ? '' : normalizeQuery(query ?? '');
  return `${scheme.toLowerCase()}://${lowerHost(authority)}${path}${kept === '' ? '' : `?${kept}`}`;
}

/** Whether a link is the address of a reel or a post of Instagram (RG-104). */
export function isInstagramPost(url: string): boolean {
  const [, afterScheme] = cut(cut(cut(url.trim(), '#')[0], '?')[0], '://');
  return afterScheme !== null && namesInstagramPost(...authorityAndPath(afterScheme));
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
const POST_KINDS: ReadonlySet<string> = new Set(['reel', 'reels', 'p']);

/**
 * A reel or a post of Instagram, alone or after a user name, which loses its whole query (RG-05):
 * the twin of `capture.InstagramPostOf`, on the same cases. Its escapes are read first, as `url.Parse`
 * does; byte by byte, for only ASCII counts here. An escape that is none makes no address.
 */
function namesInstagramPost(authority: string, path: string): boolean {
  const host = authority.slice(authority.lastIndexOf('@') + 1).replace(/:\d*$/, '');
  if (!INSTAGRAM.has(host.toLowerCase().replace(/\.$/, ''))) {
    return false;
  }
  if (/%(?![\da-f]{2})/i.test(path)) {
    return false;
  }
  const read = path.replace(/%([\da-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
  let [kind = '', id = '', next = ''] = read.slice(1).split('/');
  if (!POST_KINDS.has(kind) && /^[\w.]{1,30}$/.test(kind) && kind.toLowerCase() !== 'share') {
    [kind, id] = [id, next];
  }
  return POST_KINDS.has(kind) && /^[\w-]{10,40}$/.test(id);
}
