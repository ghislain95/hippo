/**
 * 32 bits that change whole with any letter: FNV-1a, then the last mix of MurmurHash3. The same on
 * every iPhone and at every start: the pattern of an item and the item that comes back up in
 * Aujourd'hui are drawn from it.
 */
export function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}
