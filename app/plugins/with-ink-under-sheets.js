// Keeps the colours of the drawings under a sheet. A drawing is an `Image` coloured by its `tintColor`
// (the waves of Aujourd'hui, the ink), and iOS greys every tint behind a sheet: the sea went grey, cut
// from the water below it, which is a plain colour. The icons of `ui/Icon` were never concerned, they
// have their colour in the image. React Native has no property for it (`UIView.tintAdjustmentMode`),
// hence one line in the native app, for the images only.
//
// Apple does not list this property among those `appearance()` takes: it works on iOS 27, and another
// version may ignore it without an error. To be looked at with each new iOS: Réglages over Aujourd'hui.
const { withAppDelegate } = require('expo/config-plugins');

const LINE = '    UIImageView.appearance().tintAdjustmentMode = .normal\n';
/** At the launch, before there is a window: iOS gives it to a view when it enters one. */
const ANCHOR = '    let delegate = ReactNativeDelegate()\n';

/**
 * @param {string} source `AppDelegate.swift`, as Expo writes it
 * @returns {string}
 */
function keepInk(source) {
  if (source.includes(LINE)) {
    return source;
  }
  if (!source.includes(ANCHOR)) {
    throw new Error('with-ink-under-sheets: AppDelegate.swift has changed, find another anchor.');
  }
  return source.replace(ANCHOR, `${LINE}${ANCHOR}`);
}

/**
 * @param {import('expo/config').ExpoConfig} config
 * @returns {import('expo/config').ExpoConfig}
 */
function withInkUnderSheets(config) {
  return withAppDelegate(config, (modConfig) => {
    modConfig.modResults.contents = keepInk(modConfig.modResults.contents);
    return modConfig;
  });
}

module.exports = withInkUnderSheets;
module.exports.keepInk = keepInk;
