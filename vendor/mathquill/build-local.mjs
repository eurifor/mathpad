// Replicates the upstream Makefile's `all` target without needing GNU make.
// Run with: NODE_PATH=<dir with typescript, less, uglify-js> node build-local.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const less = require('less');
const UglifyJS = require('uglify-js');

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const build = join(root, 'build');
mkdirSync(join(build, 'fonts'), { recursive: true });

const base = [
  'has-spacing-bug.ts', 'utils.ts', 'dom.ts', 'unicode.ts', 'browser.ts', 'animate.ts',
  'services/aria.ts', 'domFragment.ts', 'tree.ts', 'cursor.ts', 'controller.ts',
  'publicapi.ts', 'services/parser.util.ts', 'services/saneKeyboardEvents.util.ts',
  'services/exportText.ts', 'services/focusBlur.ts', 'services/keystroke.ts',
  'services/latex.ts', 'services/mouse.ts', 'services/scrollHoriz.ts', 'services/textarea.ts',
];
const full = [
  ...base,
  'commands/math.ts', 'commands/text.ts', 'commands/math/advancedSymbols.ts',
  'commands/math/basicSymbols.ts', 'commands/math/commands.ts', 'commands/math/LatexCommandInput.ts',
];

let source = readFileSync(join(src, 'intro.js'), 'utf8');
for (const f of full) source += readFileSync(join(src, f), 'utf8');
source += readFileSync(join(src, 'outro.js'), 'utf8');
source = source.replace(/[^\x00-\x7F]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const js = ts.transpileModule(source, { compilerOptions: { target: 'es5' } }).outputText
  .replace(/\{VERSION\}/g, 'v0.10.1');
writeFileSync(join(build, 'mathquill.js'), js);

const ast = UglifyJS.parse(js);
ast.figure_out_scope();
const compressed = ast.transform(UglifyJS.Compressor({ hoist_vars: true }));
compressed.figure_out_scope();
compressed.mangle_names();
const minCode = compressed.print_to_string();
writeFileSync(join(build, 'mathquill.min.js'), minCode);

const css = await less.render(readFileSync(join(src, 'css/main.less'), 'utf8'), {
  filename: join(src, 'css/main.less'),
});
writeFileSync(join(build, 'mathquill.css'), css.css.replace(/\{VERSION\}/g, 'v0.10.1'));

for (const f of readdirSync(join(src, 'fonts'))) copyFileSync(join(src, 'fonts', f), join(build, 'fonts', f));
console.log('built', js.length, 'bytes js,', minCode.length, 'bytes min,', css.css.length, 'bytes css');
