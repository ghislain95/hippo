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

describe('A build signed by Xcode replaces the app SideStore installed', () => {
  const env = process.env;

  afterEach(() => {
    process.env = env;
  });

  /** The iOS configuration of a build for this team: the file reads the variables as it loads. */
  function iosFor(team) {
    process.env = { ...env, HIPPO_APPLE_TEAM_ID: team };
    let ios;
    jest.isolateModules(() => {
      ({ ios } = require('../app.config').default({ config: { name: 'Hippo', slug: 'hippo' } }));
    });
    return ios;
  }

  test('a signed build has the identifier SideStore gives, which ends with the team', () => {
    expect(iosFor('ABCDE12345')).toMatchObject({
      bundleIdentifier: 'com.ghislain95.hippo.ABCDE12345',
      appleTeamId: 'ABCDE12345',
    });
  });

  test('an unsigned build has no team in its identifier', () => {
    expect(iosFor('').bundleIdentifier).toBe('com.ghislain95.hippo');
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

describe('The app has an icon of its own (art-direction design D8)', () => {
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

describe('The launch screen is the mascot on the colour of the page (capture-and-states design D2)', () => {
  test('The launch screen has the colours of the page', () => {
    const { plugins } = appConfig({ config: { name: 'Hippo', slug: 'hippo' } });
    const [, launch] = plugins.find((plugin) => plugin[0] === 'expo-splash-screen');
    const WIDEST_IPHONE = 440;

    expect(Object.keys(launch).sort()).toEqual(['backgroundColor', 'dark', 'image', 'imageWidth']);
    expect(launch.imageWidth).toBe(WIDEST_IPHONE);
    for (const [theme, given] of [
      ['light', launch],
      ['dark', launch.dark],
    ]) {
      const { background, text } = tokens.colors[theme];
      expect(given.backgroundColor).toBe(background);
      const { width, height, pixel } = readPng(path.relative('assets', given.image));
      // Three pixels a point: iOS enlarges nothing.
      expect([width, height]).toEqual([WIDEST_IPHONE * 3, WIDEST_IPHONE * 3]);
      // On no background of its own, in the ink of the theme, and its line reaches both edges.
      expect(pixel(0, 0)[3]).toBe(0);
      const inked = (x) =>
        Array.from({ length: height }, (_, y) => pixel(x, y)).filter(
          ([, , , alpha]) => alpha === 255,
        );
      // One point from each edge: the very end of a line is softened.
      for (const x of [3, width / 2, width - 4]) {
        const hex = new Set(inked(x).map((rgba) => hexOf(rgba)));
        expect([x, [...hex]]).toEqual([x, [text]]);
      }
    }
  });
});

const hexOf = ([red, green, blue]) =>
  `#${Buffer.from([red, green, blue]).toString('hex').toUpperCase()}`;

describe('The entry of the app keeps the launch screen, then defines the background task', () => {
  test('index.ts imports both before expo-router, in this order', () => {
    const entry = readFileSync(path.resolve('index.ts'), 'utf8');
    const imports = [...entry.matchAll(/^import '([^']+)';$/gm)].map((match) => match[1]);

    // Imports, not calls: a call would run after every import (capture-and-states design D1;
    // morning-notification design D4).
    expect(imports).toEqual([
      '@/features/launch/holdAtStart',
      '@/features/notification/morningTask',
      'expo-router/entry',
    ]);
    expect(require('../package.json').main).toBe('index.ts');
  });
});
