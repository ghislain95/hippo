import type { ConfigContext, ExpoConfig } from 'expo/config';

import { resolveApiUrl, usesPlainHttp } from './plugins/with-share-config';
import tokens from './src/ui/theme/tokens.json';

// The server URL and the API token are injected at build time (ADR-0014, ADR-0016): set
// HIPPO_API_URL and HIPPO_API_TOKEN in the shell that runs `expo start`, `make build-ios-sim` or
// `make ipa`. They are never written in the code nor committed. The share extension gets the same
// values from ./plugins/with-share-config.js, which refuses a missing token or an insecure URL at
// prebuild (design D1). HIPPO_APPLE_TEAM_ID is only set for a signed device build, by
// `make install-iphone`.
const apiUrl = resolveApiUrl(process.env);

// SideStore adds the team to the identifier of the apps it signs. A build signed by Xcode takes the
// same one: it then replaces the installed app and keeps its data, instead of adding a second Hippo.
const appleTeamId = process.env.HIPPO_APPLE_TEAM_ID;
const bundleIdentifier = ['com.ghislain95.hippo', appleTeamId].filter(Boolean).join('.');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Hippo',
  slug: 'hippo',
  scheme: 'hippo',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon/light.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier,
    supportsTablet: false,
    appleTeamId,
    // Made from app/art/icon/ by `make art` (art-direction design D8).
    icon: {
      light: './assets/icon/light.png',
      dark: './assets/icon/dark.png',
      tinted: './assets/icon/tinted.png',
    },
    // Plain HTTP only reaches the local backend on the simulator; an https URL needs no exception.
    infoPlist: usesPlainHttp(apiUrl)
      ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } }
      : {},
  },
  // The photo picker runs in iOS's own process and asks no access (app-capture design D7): its
  // plugin, applied even when it is not listed, must declare no use of the photos, the camera nor
  // the microphone. The share extension's target comes from targets/share/ (ADR-0036); its
  // configuration is written after it, at prebuild. The morning notification is local (RG-135,
  // morning-notification design D11): its plugin, applied even when it is not listed, would add the
  // APNs entitlement, which a free Apple account cannot sign; the background task adds
  // `UIBackgroundModes: processing` and its identifier, no entitlement.
  plugins: [
    'expo-router',
    // The font of the titles, in the app and its `UIAppFonts` (art-direction design D5): known to
    // iOS by its family, `fonts.title` of the theme. Its licence is beside it.
    ['expo-font', { fonts: ['./assets/fonts/InstrumentSerif-Regular.ttf'] }],
    // The launch screen: the mascot on the colour of the page, as wide as the widest iPhone, so that
    // its line reaches both edges (capture-and-states design D2). Drawn by `make art`.
    [
      'expo-splash-screen',
      {
        image: './assets/icon/splash-light.png',
        imageWidth: 440,
        backgroundColor: tokens.colors.light.background,
        dark: {
          image: './assets/icon/splash-dark.png',
          backgroundColor: tokens.colors.dark.background,
        },
      },
    ],
    [
      'expo-image-picker',
      { photosPermission: false, cameraPermission: false, microphonePermission: false },
    ],
    ['expo-notifications', { enableRemoteNotifications: false }],
    'expo-background-task',
    '@bacons/apple-targets',
    './plugins/with-share-config',
    './plugins/with-ink-under-sheets',
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl,
    apiToken: process.env.HIPPO_API_TOKEN ?? '',
  },
});
