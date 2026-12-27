// Builds dist/mathpad.html: one HTML file that works offline.
// Inlines MathQuill (built from vendor/mathquill), the Symbola woff2 font as a
// data URI, Nerdamer, the math and graph modules, and the app CSS and JS.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const vendor = join(root, 'vendor', 'mathquill', 'build');

const escapeScript = (s) => s.replace(/<\/script/gi, '<\\/script');

const fontB64 = readFileSync(join(vendor, 'fonts', 'Symbola.woff2')).toString('base64');
const fontFace = `@font-face{font-family:Symbola;src:url(data:font/woff2;base64,${fontB64}) format('woff2');}`;

let mqCss = readFileSync(join(vendor, 'mathquill.css'), 'utf8');
mqCss = mqCss.replace(/@font-face\s*\{[^}]*\}/g, '');
mqCss = fontFace + '\n' + mqCss;

const mqJs = readFileSync(join(vendor, 'mathquill.min.js'), 'utf8');
const nerdamerJs = readFileSync(join(root, 'vendor', 'nerdamer', 'nerdamer.min.js'), 'utf8');
const complexJs = readFileSync(join(root, 'src', 'complex.js'), 'utf8');
const mathJs = readFileSync(join(root, 'src', 'math.js'), 'utf8');
const graphJs = readFileSync(join(root, 'src', 'graph.js'), 'utf8');
const appCss = readFileSync(join(root, 'src', 'app.css'), 'utf8');
const appJs = readFileSync(join(root, 'src', 'app.js'), 'utf8');

let html = readFileSync(join(root, 'src', 'index.html'), 'utf8');
const put = (marker, text) => {
  if (!html.includes(marker)) throw new Error('missing marker ' + marker);
  html = html.replace(marker, () => text);
};
put('/*__MATHQUILL_CSS__*/', mqCss);
put('/*__APP_CSS__*/', appCss);
put('/*__MATHQUILL_JS__*/', escapeScript(mqJs));
put('/*__NERDAMER_JS__*/', escapeScript(nerdamerJs));
put('/*__COMPLEX_JS__*/', escapeScript(complexJs));
put('/*__MATH_JS__*/', escapeScript(mathJs));
put('/*__GRAPH_JS__*/', escapeScript(graphJs));
put('/*__APP_JS__*/', escapeScript(appJs));

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'mathpad.html'), html);
console.log('dist/mathpad.html', html.length, 'bytes');
