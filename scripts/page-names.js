/**
 * A step of the website's build (babel.config.js). `require.context(…, 'lazy-once')` is used in one place,
 * src/features/navigation/webPages.tsx, for the names of all the pages. Left as it is, the list would also make a file of
 * its own out of every page it names. This takes the pages out of it and leaves the names.
 *
 * The build writes such a list itself, as a file called "app?ctx=…"; the other two lists of pages use `require`, never
 * `import()`, so they are left alone. Should this step ever not run, the site still works, only slower to open.
 */
module.exports = function pageNames({ types }) {
  return {
    name: 'courtside-page-names',
    visitor: {
      CallExpression(path, state) {
        if (path.node.callee.type === 'Import' && /app\?ctx=/.test(state.filename ?? '')) path.replaceWith(types.nullLiteral());
      },
    },
  };
};
