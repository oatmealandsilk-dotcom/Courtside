module.exports = function (api) {
  if (api.caller((caller) => caller?.platform) !== 'web') return { presets: ['babel-preset-expo'] };
  // The website. Every small animation function used to carry a second copy of itself as text, which only the phone apps
  // read: left out here, the download is smaller. (The preset's own copy of the same step is switched off for it.)
  return {
    presets: [['babel-preset-expo', { worklets: false, reanimated: false }]],
    plugins: ['./scripts/page-names', ['react-native-worklets/plugin', { omitNativeOnlyData: true }]],
  };
};
