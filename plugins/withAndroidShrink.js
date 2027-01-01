// Android only (Jan 1): the released app leaves out the code and pictures it never uses ("shrinking", done by Google's
// own tool, R8), so it is a smaller download. From February 15, 2027 Google Play asks it of every app with more than 10 MB
// of code: at least a quarter shrunk, optimized and renamed
// (https://support.google.com/googleplay/android-developer/answer/18852573).
//
// Expo's Android project has the switches, off by default (gradle.properties). Its rules file is swapped for the
// "optimize" one: the plain one turns optimizing off. Each native package brings its own list of what must stay.
// The iPhone app is untouched. If a page breaks only in the built Android app, try it with this plugin taken out first.
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const SWITCHES = { 'android.enableMinifyInReleaseBuilds': 'true', 'android.enableShrinkResourcesInReleaseBuilds': 'true' };
const PLAIN = 'getDefaultProguardFile("proguard-android.txt")';
const OPTIMIZE = 'getDefaultProguardFile("proguard-android-optimize.txt")';

module.exports = function withAndroidShrink(config) {
  config = withGradleProperties(config, (mod) => {
    for (const [key, value] of Object.entries(SWITCHES)) {
      mod.modResults = mod.modResults.filter((line) => !(line.type === 'property' && line.key === key));
      mod.modResults.push({ type: 'property', key, value });
    }
    return mod;
  });
  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(OPTIMIZE)) {
      if (!mod.modResults.contents.includes(PLAIN)) throw new Error('withAndroidShrink: the rules line is not in app/build.gradle any more');
      mod.modResults.contents = mod.modResults.contents.replace(PLAIN, OPTIMIZE);
    }
    return mod;
  });
};
