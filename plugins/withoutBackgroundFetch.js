// Court detection (Dec 22) needs expo-task-manager, whose own add-on (applied by itself) puts "fetch" into the
// iPhone's UIBackgroundModes. CourtSide never fetches in the background: iOS wakes it only for a court's circle
// (region monitoring), which needs no background mode at all. Apple's guideline 2.5.4 allows background modes
// only for what an app really does, so this takes "fetch" back out (and the list itself if that leaves it empty).
const { withInfoPlist } = require('expo/config-plugins');

module.exports = function withoutBackgroundFetch(config) {
  return withInfoPlist(config, (c) => {
    const modes = c.modResults.UIBackgroundModes;
    if (Array.isArray(modes)) {
      const kept = modes.filter((m) => m !== 'fetch');
      if (kept.length) c.modResults.UIBackgroundModes = kept;
      else delete c.modResults.UIBackgroundModes;
    }
    return c;
  });
};
