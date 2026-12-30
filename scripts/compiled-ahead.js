/**
 * A step of the build (metro.config.js), after the usual squeezing. The app is about 2,700 small files, each one a
 * function handed to the browser and run a moment later, as the app starts. Chrome takes a function it is only handed for
 * one that may never be needed: it skims it, and reads it properly when it is run, holding everything up. All of them
 * together were a fifth of the work before the first page. In brackets of its own, a function is read properly as it
 * comes in, on the side, while the rest is still downloading. The brackets change nothing else, in any browser or phone.
 */
const squeeze = require('@expo/metro/metro-minify-terser');

module.exports = async function compiledAhead(options) {
  const done = await (squeeze.default ?? squeeze)(options);
  const code = done.code.trim();
  if (!code.startsWith('__d(function(') || !code.endsWith('});')) return done;
  return { ...done, code: `__d((${code.slice(4, -2)}));` };
};
