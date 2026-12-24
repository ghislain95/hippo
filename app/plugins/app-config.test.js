/**
 * @jest-environment node
 */
const { Buffer } = require('node:buffer');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const appConfig = require('../app.config').default;
const readPng = require('../art/readPng');
const tokens = require('../src/ui/theme/tokens.json');

describe('The morning notification needs no paid Apple account (morning-notification design D11)', () => {
  const { plugins } = appConfig({ config: { name: 'Hippo', slug: 'hippo' } });

  test('the notifications plugin adds no APNs entitlement', () => {
    expect(plugins).toContainEqual(['expo-notifications', { enableRemoteNotifications: false }]);
  });

  test('the background task plugin is listed', () => {
    expect(plugins).toContain('expo-background-task');
  });
});

describe('Titles are in the title font', () => {
  test('The build embeds the title font with its licence', () => {
    const { plugins } = appConfig({ config: { name: 'Hippo', slug: 'hippo' } });
    const [, { fonts }] = plugins.find((plugin) => plugin[0] === 'expo-font');

    expect(fonts).toHaveLength(1);
    const file = path.resolve(fonts[0]);
    const font = readFileSync(file);
    // A TrueType font: a variable or a web one would not be known to iOS by this name.
    expect(font.readUInt32BE(0)).toBe(0x00010000);
    expect(familyOf(font)).toBe(tokens.fonts.title);

    const licence = readFileSync(path.join(path.dirname(file), 'OFL.txt'), 'utf8');
    expect(licence).toMatch(/^Copyright .*Instrument Serif/);
    expect(licence).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });
});

/** The family a TrueType file gives itself: the record 1 of its table `name`, in UTF-16. */
function familyOf(font) {
  const tables = Array.from({ length: font.readUInt16BE(4) }, (_, i) => 12 + 16 * i);
  const entry = tables.find((at) => font.toString('latin1', at, at + 4) === 'name');
  const start = font.readUInt32BE(entry + 8);
  const records = Array.from(
    { length: font.readUInt16BE(start + 2) },
    (_, i) => start + 6 + 12 * i,
  );
  const WINDOWS = 3;
  const record = records.find(
    (at) => font.readUInt16BE(at) === WINDOWS && font.readUInt16BE(at + 6) === 1,
  );
  const from = start + font.readUInt16BE(start + 4) + font.readUInt16BE(record + 10);
  const bytes = font.subarray(from, from + font.readUInt16BE(record + 8));
  // `utf16le` is the only UTF-16 of Node: the bytes are swapped in a copy.
  return Buffer.from(bytes).swap16().toString('utf16le');
}

describe('The app has an icon and a launch screen of its own (art-direction design D8)', () => {
  test('The icon has its three appearances', () => {
    const { icon, ios } = appConfig({ config: { name: 'Hippo', slug: 'hippo' } });

    expect(Object.keys(ios.icon)).toEqual(['light', 'dark', 'tinted']);
    expect(icon).toBe(ios.icon.light);
    const drawn = Object.values(ios.icon).map((file) => {
      const { width, height, pixel } = readPng(path.relative('assets', file));
      const places = Array.from({ length: 64 * 64 }, (_, i) => [(i % 64) * 16, (i >> 6) * 16]);
      const pixels = places.map(([x, y]) => pixel(x, y));

      expect([width, height]).toEqual([1024, 1024]);
      expect(pixels.every(([, , , alpha]) => alpha === 255)).toBe(true);
      return pixels.join();
    });
    expect(new Set(drawn).size).toBe(3);
  });
});

describe('The entry of the app defines the background task first (morning-notification design D4)', () => {
  test('index.ts imports the task before expo-router', () => {
    const entry = readFileSync(path.resolve('index.ts'), 'utf8');
    const imports = [...entry.matchAll(/^import '([^']+)';$/gm)].map((match) => match[1]);

    expect(imports).toEqual(['@/features/notification/morningTask', 'expo-router/entry']);
    expect(require('../package.json').main).toBe('index.ts');
  });
});
