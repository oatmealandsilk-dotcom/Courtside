/*
 * Animations run on the phone's own drawing thread, which can only call functions marked 'worklet'. One that is not marked
 * closes the whole app on an iPhone or Android the moment the page opens, while the website plays it perfectly, so neither
 * the type check nor the auto-tester ever sees it (Dec 30, 2026: the Groups welcome and the weekly promise both did this).
 * This reads every animation the way the phone build does, and names any function it calls that is not marked.
 *
 *   npm run phone-motion-check
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..');
process.chdir(root);
const babel = require('@babel/core');
const { parse } = require('@babel/parser');
const caller = { name: 'metro', bundler: 'metro', platform: 'ios', engine: 'hermes', isDev: false };

const asts = new Map();
const read = (file) => {
  if (!asts.has(file)) asts.set(file, parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] }));
  return asts.get(file);
};
const isFunction = (n) => n && /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(n.type);
const marked = (fn) => fn.body.type === 'BlockStatement' && fn.body.directives.some((d) => d.value.value === 'worklet');

function resolve(from, spec) {
  const base = spec.startsWith('@/') ? path.join('src', spec.slice(2)) : spec.startsWith('.') ? path.join(path.dirname(from), spec) : null;
  if (!base) return null;
  return ['.ios.tsx', '.ios.ts', '.native.tsx', '.native.ts', '.tsx', '.ts', '/index.tsx', '/index.ts'].map((e) => base + e).find((f) => existsSync(f)) ?? null;
}

/** The plain function a name stands for at the top of a file, followed through imports; null when it is anything else. */
function find(file, name, deep = 0) {
  if (deep > 5) return null;
  for (const top of read(file).program.body) {
    const node = top.type === 'ExportNamedDeclaration' && top.declaration ? top.declaration : top;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) return { file, fn: node };
    if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.name === name) return isFunction(d.init) ? { file, fn: d.init } : null;
    if (top.type === 'ImportDeclaration' || (top.type === 'ExportNamedDeclaration' && top.source)) {
      for (const s of top.specifiers) {
        const here = s.type === 'ExportSpecifier' ? s.exported.name : s.local.name;
        const there = s.type === 'ExportSpecifier' ? s.local.name : s.imported?.name;
        const target = here === name && there ? resolve(file, top.source.value) : null;
        if (target) return find(target, there, deep + 1);
      }
    }
  }
  return null;
}

const files = execSync("git ls-files 'src/*.ts' 'src/*.tsx' 'app/*.ts' 'app/*.tsx'").toString().trim().split('\n').filter((f) => !/\.web\.|\.d\.ts$/.test(f) && existsSync(f));
const wrong = new Set();
let animations = 0;
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  if (!/reanimated|worklet|gesture-handler/.test(source)) continue;
  const { ast } = babel.transformSync(source, { filename: path.join(root, file), cwd: root, caller, envName: 'production', ast: true, code: false });
  babel.traverse(ast, {
    // What the phone is handed: each animation as text, with the names it takes along.
    ObjectProperty({ node }) {
      if ((node.key.name ?? node.key.value) !== 'code' || node.value.type !== 'StringLiteral' || !/__closure|^\(?(async )?function/.test(node.value.value)) return;
      animations += 1;
      const code = node.value.value;
      const taken = /const\s*\{([^}]*)\}\s*=\s*this\.__closure;?/.exec(code);
      if (!taken) return;
      const rest = code.slice(taken.index + taken[0].length);
      for (const name of taken[1].split(',').map((n) => n.split(':')[0].trim()).filter(Boolean)) {
        if (!new RegExp(`(^|[^.\\w$])${name.replace(/\$/g, '\\$')}\\(`).test(rest)) continue;
        const found = find(file, name);
        if (found && !marked(found.fn)) wrong.add(`${file}: an animation calls ${name}(), which is not marked 'worklet'${found.file === file ? '' : ` (it is in ${found.file})`}`);
      }
    },
  });
}
if (animations < 100) { console.log(`PHONE MOTION CHECK FAILED: only ${animations} animations read, so it is not looking at what the phone gets`); process.exit(1); }
if (wrong.size) { for (const w of wrong) console.log(`  ✗ ${w}`); console.log(`PHONE MOTION CHECK FAILED: ${wrong.size} would close the app on a phone`); process.exit(1); }
console.log(`Phone motion check passed: ${animations} animations`);
