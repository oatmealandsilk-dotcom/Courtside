/**
 * The website's second file: every page not already in the first (see webPages.tsx). The list here is of all of them;
 * the build leaves out of this file whatever the first one has.
 */
export const PAGES = require.context('../../../app', true, /^(?:\.\/)(?!(?:(?:(?:.*\+api)|(?:\+middleware)|(?:\+(html|native-intent))))\.[tj]sx?$).*(?:\.android|\.ios|\.native)?\.[tj]sx?$/, 'sync');
