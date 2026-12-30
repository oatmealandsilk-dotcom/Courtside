const { getDefaultConfig } = require('expo/metro-config');

// Expo's own settings, with one step of ours at the end of the squeezing (scripts/compiled-ahead.js says why).
const config = getDefaultConfig(__dirname);
config.transformer.minifierPath = require.resolve('./scripts/compiled-ahead');

module.exports = config;
