// The status bar's icons over the phone's own launch screen (Oct 25), before any of the app has run.
//
// The launch screen has two looks, light and dark, and the phone shows whichever matches its own
// light or dark mode (expo-splash-screen's `dark` in app.config.js). From Oct 25 the light look was
// white, and from Nov 27 the icon reversed on dark green, with light icons on both looks. Since Dec 26 it
// is beige (scripts/make-splash-c.py), so the icons follow the phone again: dark on the beige, light on
// the dark look (UIStatusBarStyleDefault on the iPhone; on Android windowLightStatusBar, on the app's
// theme and on the launch screen's own, from a yes/no resource that is no when the phone is dark).
//
// The app sets the icons itself from its first screen on, on both (LaunchMark's launchStatusStyle,
// then ThemedStatusBar in app/_layout.tsx).
//
// Native config, so it arrives with a store build (iPhone: after 32; Android: after versionCode 1),
// the same builds whose launch picture is beige (src/lib/splashLook.ts, BEIGE_LAUNCH).
// Android's window behind the app (the theme's android:windowBackground, @color/activityBackground) is the
// launch screen's ground too: the beige's top by day (app.config.js backgroundColor) and, from here, the dark
// look's #0F1412 when the phone is in dark mode (values-night), so a frame where the window shows before
// the app's first draw is never beige next to the dark launch screen.
const NIGHT_GROUND = '#0F1412';

const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidColorsNight, withAndroidStyles, withDangerousMod, withInfoPlist } = require('expo/config-plugins');

/** Android's yes/no for dark status-bar icons: yes by day, no when the phone is dark. */
const DARK_ICONS = 'launch_dark_status_icons';

module.exports = function withLaunchStatusBar(config) {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.UIStatusBarStyle = 'UIStatusBarStyleDefault';
    return mod;
  });
  config = withAndroidStyles(config, (mod) => {
    for (const parent of [AndroidConfig.Styles.getAppThemeGroup(), { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }]) {
      mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
        add: true,
        parent,
        name: 'android:windowLightStatusBar',
        value: `@bool/${DARK_ICONS}`,
      });
    }
    return mod;
  });
  config = withDangerousMod(config, ['android', (mod) => {
    for (const [folder, value] of [['values', true], ['values-night', false]]) {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res', folder);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'launch_bools.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <bool name="${DARK_ICONS}">${value}</bool>\n</resources>\n`);
    }
    return mod;
  }]);
  config = withAndroidColorsNight(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, { name: 'activityBackground', value: NIGHT_GROUND });
    return mod;
  });
  return config;
};
