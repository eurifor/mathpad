# Mathpad

A math scratchpad that types and navigates like the Desmos expression list.
Everything is typeset by Desmos's MathQuill fork; this project adds the list
around it, plus results and graphs when you ask for them. There are no automatic
errors or warnings.

**Stages 1 and 2 are ready to try, plus hover menus, evaluation, graphs,
complex numbers and dual numbers.**
The ruled-paper sheet design, line conversion shortcuts, line duplication,
folder collapse, Clear all, and LaTeX/JSON export and import are built.
Raw pasting of unsupported LaTeX is still a known limit.
See "Stages" below and `CHECKLIST.md`.

## Try it

Open `dist/mathpad.html` in a browser (double-click it). It is one HTML file,
about 1.2 MB, with MathQuill, Nerdamer, the Symbola font, the CSS and the app all
inlined. It needs no network connection and no server.

Typing, Enter, Backspace, arrows, Tab, Home/End, selection, copy/paste, undo/redo,
folders (with collapse), notes, LaTeX lines, reorder mode, the options menu,
Clear all, export and import work. Changes autosave to the browser's local
storage.

## Look and feel

- **Paper palette:** warm ivory page (`#f4eee2`) with a darker full grid
  background, pearl surfaces (`#fbf8f1`), and a centered ruled sheet
  (`#fdfbf6`, `max-width: 48rem` = 768 px). The header content aligns with the
  sheet edges. Floating math symbols and side decorations are removed.
- **Sticky header:** the top bar stays at the top (`position: sticky; top: 0;
  z-index: 40`) with a soft background blur. It holds the brand, Import, Export,
  and Clear all buttons.
- **Ruled sheet:** rows sit inside the sheet with subtle 1 px horizontal
  divider lines, as on ruled paper. Sheet corners are rounded (16 px).
- **Active line:** the focused row is flush with the sheet, has square corners
  and no margin, a light blue highlight (`#e8f3ff`), and a straight 3 px blue
  accent bar on its left edge. Math text grows from 21 px to 25 px.
- **Line numbers:** a left margin gutter (54 px) with right-aligned, 14 px,
  `tabular-nums` numbers. Notes show `≡`; LaTeX lines show `{}`.
- **Whole textbox is clickable:** the math field spans the row width, and
  clicking blank row or result space focuses the line. Note and folder fields
  also fill their rows. A far-right click places the MathQuill cursor.
- **Line menu button:** the `⋯` button on the active line is clearly visible
  (`#475569` / slate-600) with a darker hover background
  (`rgba(15, 23, 42, 0.1)`) and `150ms ease` transitions.
- **Focus rings:** `:focus-visible` outlines cover buttons, inputs, textareas,
  menu items, the empty-state button, and the active row. The active math row
  shows its ring only after keyboard use (`body.keyboard-nav`), so a mouse click
  does not add a second ring.
- **Empty state:** a compact strip inside the sheet shows whenever every line is
  blank (even with two or more blank lines). It hides as soon as you type any
  character and returns when all text is deleted. It has one **Start writing**
  button that focuses the first line.
- **Bottom tip bar:** a fixed bar at the bottom shows `Ctrl+L` LaTeX,
  `Ctrl+M` note, `Ctrl+S` standard, and `Ctrl+Enter` duplicate.

## Line menu, results and graphs

Hover over any line and click the `⋯` button at its right edge. The menu has the
same actions as Ctrl+Shift+O, plus these for expression lines:

- **Evaluate** shows the result or a friendly error below the line. Nothing is
  checked until you click it. Editing the line clears its old result.
- **Show graph** / **Hide graph** opens or closes a canvas graph below the line.
  Graph errors also appear only in the graph panel.

You can also open the menu with Ctrl+Shift+O for the focused line. Menu actions
always target the line you opened the menu on, even if another field has focus.

## Line types and shortcuts

Each line is one of four types: **standard math** (expression), **note**,
**LaTeX source**, or **folder**. Notes and LaTeX lines are editable plain-text
boxes; the LaTeX line has a `{}` gutter label. Convert the focused line:

| Shortcut | Turns the line into |
|---|---|
| `Ctrl+L` | LaTeX source |
| `Ctrl+M` (also `Ctrl+N` where the browser allows it) | note |
| `Ctrl+S` | standard math |

On a Mac, `Cmd` works in place of `Ctrl`. Browsers reserve `Ctrl+N` for a new
window, so the tip bar shows `Ctrl+M`. The same conversions are in the `⋯`
menu (**Turn into standard line**, **Turn into note**, **Turn into LaTeX
line**). Converting a standard line to LaTeX keeps its raw LaTeX; converting to
a note turns the LaTeX into plain text. Converting a note or LaTeX line back to
standard math uses its text as LaTeX. Conversion clears the result and graph,
and Undo restores the previous type and content.

Duplicate the focused line with `Ctrl+Enter` or `Ctrl+D` (also `Ctrl+Shift+C`).
The copy goes directly below the original and gets focus, so you can build
multi-step derivations quickly. `Ctrl+Shift+D` deletes the line. Browsers may
reserve `Ctrl+D` for bookmarks, so `Ctrl+Enter` is the reliable choice.

## Folders and collapse

A folder owns every line below it until the next folder. Click the folder
chevron to collapse or expand it. Collapsed lines stay saved but are hidden.
You can also use the folder's `⋯` menu (**Collapse folder** / **Expand
folder**), `Alt+Up` / `Alt+Down` for the current folder, and `Alt+Shift+Up` /
`Alt+Shift+Down` for all folders. The collapsed state survives reload and
Undo.

## Clear all, export and import

- **Clear all:** click **Clear all** in the header or press `Ctrl+Shift+L`. The
  page becomes one blank line; `Ctrl+Z` restores the previous page.
- **Export:** click **Export** in the header. Choose **LaTeX** or **JSON**, then
  **Copy** or **Download** (`.tex` or `.json`). LaTeX export joins every line
  with the literal token `\newline`: standard lines give their LaTeX, LaTeX
  lines give their source, notes become `\text{...}`, and folders become
  `\text{\textbf{...}}`. JSON keeps line types, folder titles and collapsed
  state, results, and graph views.
- **Import:** click **Import** in the header. Paste text or choose a `.tex`,
  `.txt`, or `.json` file. LaTeX input splits on every `\newline`; each part
  becomes a standard math line, except `\text{...}` (note) and
  `\text{\textbf{...}}` (folder). JSON input restores full line data. Import
  replaces the current page, and `Ctrl+Z` brings the old page back. Bad JSON
  shows a friendly message in the dialog.

Graph controls: mouse wheel zooms around the pointer, drag pans, double-click
resets the view. Graphs are y = f(x) (type `y=...` or just the expression) and use
`x` as the variable. The view and the last result/error are saved with the page.

Evaluation uses Nerdamer for symbolic algebra (simplify, expand, factor,
integrate, sum, product, equations) and supplies numeric functions for special
functions, integrals and series that have no closed form.

### What Evaluate understands

- Arithmetic, fractions, powers, roots, factorials, trigonometry, logs, `abs`.
- Equations: `y = ...` evaluates the right side; other equations give a friendly
  message.
- Special functions: `\zeta`, `\Gamma`, `\Beta(a,b)`, `\digamma`, `\psi` /
  `\polygamma` with an optional subscript order (`\psi_2(x)`), `\Li` /
  `\Li_s(x)` (dilogarithm / polylogarithm), `\Cl` / `\Cl_s(x)` (Clausen), and
  `\primepi(x)` (prime counting). `\Pi(x)` is `gamma(x + 1)`.
- Other function names can be written upright with `\special` (or `\op`):
  type `\special`, press Space, type the name, then press Right arrow. For
  example, `\special` Space `erf` Right `(x)` writes **erf(x)**. It exports as
  `\mathrm{erf}(x)`. This only gives the name a function style; Evaluate can
  compute it only if Mathpad knows the function.
- Definite and indefinite integrals: `\int_0^1 x^2`, `\int_0^\infty e^{-x}`,
  `\int x^2`. Exact antiderivatives are tried first; numeric integration is the
  fallback.
- Finite and infinite sums and products: `\sum_{n=1}^{10} n^2`,
  `\sum_{n=1}^{\infty} 1/n^2`, `\prod_{n=1}^{5} n`,
  `\prod_{n=2}^{\infty} (1 - 1/n^2)`. If no closed form is found for a numeric
  series, Mathpad shows a decimal approximation with `≈`.
- Special functions that stay symbolic (such as `\zeta(2)` or `\primepi(100)`)
  show the exact form and a decimal approximation with `≈`.
- Complex numbers: `i` is the imaginary unit. Arithmetic, powers, roots, logs,
  trig/hyperbolic functions, `abs`, `\operatorname{Re}`, `\operatorname{Im}`,
  `\operatorname{arg}`, `\operatorname{conj}` (also `re`, `im`, `Re`, `Im`,
  `arg`, `conj`), and special functions accept complex arguments. Expressions
  such as `(1+i)^2`, `e^{i\pi}`, `\sqrt{-4}`, `\ln(-1)` and `conj(3+4i)`
  simplify exactly. `\Gamma(i)`, `\zeta(2+i)`, `\Li(2)`, complex definite
  integrals and complex series show a decimal with `≈` (or an exact form when
  Nerdamer finds one). Complex values use principal branches.
- Dual numbers: `\varepsilon` or `\epsilon` inserts the dual unit ε with
  `ε² = 0`. Evaluate computes `f(a+bε) = f(a) + b f'(a)ε` for arithmetic,
  elementary functions, special functions, integrals and sums. For example:
  `\varepsilon^2` gives 0, `(1+\varepsilon)^3` gives `1+3ε`, `\sin(\varepsilon)`
  gives ε, `\Gamma(1+\varepsilon)` gives `≈ 1 − 0.577215664902ε`, and
  `\int_0^1 (1+\varepsilon x^2)` gives `1+\varepsilon/3`. `\Gamma(\varepsilon)`
  and `1/\varepsilon` return a friendly error because they are not finite at
  `ε = 0`. Special-function dual results are decimal approximations and show `≈`.

The engine simplifies symbolically first, then uses numeric fallbacks. Real
expressions stay on the real branch. Very slow or divergent series/integrals
return an error instead of a misleading value.

## Notation (stage 2)

Special notation uses backslash commands. Type `\`, the name, then Space (or
Enter or Tab).

| Type | You get |
|---|---|
| `\zeta`, `\Gamma`, `\beta`, `\Beta`, `\digamma` | ζ, Γ, β, Β, ϝ |
| `\polygamma` or `\psi` | ψ (`\polygamma` is an alias for ψ) |
| `\Li`, `\Cl` | Li, Cl (upright function names) |
| `\pi` | π (the constant, upright) |
| `\Pi` | Π (the Pi function, Π(x) = x!) |
| `\primepi` | π (the prime-counting function, bold italic) |
| `\special` or `\op` | starts an upright function name: type `\special`, then Space, then the name (for example `MeijerG`), then Right arrow. Exports as `\mathrm{...}` |
| `\in`, `\notin` | ∈, ∉ |
| `\N`, `\Z`, `\Q`, `\R`, `\C` | ℕ, ℤ, ℚ, ℝ, ℂ |
| `\varepsilon`, `\epsilon` | ε (dual unit when evaluated) |

The three pi forms look different: `\pi` is upright, `\Pi` is a capital letter,
and `\primepi` is bold italic. The Desmos base shortcuts (`pi`, `beta`, `alpha`,
`theta`, `phi`, `rho`, `tau`, `sum`, `prod`, `int`, `sqrt`, `infty`) still work
as typed names. Other special names need a backslash.

More notes:

- Sets: `a \in \R` gives **a ∈ ℝ**; `n \in \N` gives **n ∈ ℕ**; `x \notin \Z`
  gives **x ∉ ℤ**.
- `i` is the imaginary unit. `\varepsilon` and `\epsilon` both insert ε.
  Evaluate and graphs treat ε as the dual unit (`ε² = 0`); do not use ε as a
  free real variable in a line you evaluate or graph.
- `sum` and `prod` put `n=` in the lower limit. Type the lower limit, press Tab,
  then type `infty` for the upper limit. `int` starts in the lower limit: type
  `0`, Tab, `infty`.
- `f^3(x)` gives f with exponent 3, then `(x)` at the baseline in one go.

**Add more commands:** edit `COMMAND_ALIASES` near the top of `src/app.js`.
Each entry is `'name=command'` and makes `\name` use an existing MathQuill
command, for example `'polygamma=psi'`. A new symbol like `\Li` or `\primepi`
needs a command in `vendor/mathquill/src` and a MathQuill rebuild. Then run
`node build.mjs`.

## What the keys do

`CHECKLIST.md` lists every key in every cursor position, with:

- **V** — verified from MathQuill source, the Desmos shortcut page, or Desmos's
  live config bundle;
- **A** — assumed about Desmos and waiting for a side-by-side test in real
  Desmos (the list is at the end of `CHECKLIST.md`);
- **M** — our own choice.

## How it is built

```
src/index.html      page template and license notices
src/app.css         list, notes, folders, menu, result and graph panels
src/app.js          list logic: focus, folders, notes, undo/redo, autosave, menus
src/math.js         LaTeX -> Nerdamer conversion, evaluation, numeric helpers
src/complex.js      complex/dual arithmetic, special functions, numeric evaluators
src/graph.js        canvas graph panel
build.mjs           inlines everything into dist/mathpad.html
vendor/mathquill/   desmosinc/mathquill source (commit bb9974a) + local build
vendor/nerdamer/    Nerdamer 2.1.0 bundle + licenses
```

Rebuild the single file:

```
node build.mjs
```

Rebuild MathQuill itself (only needed if you change its source or config):

```
cd vendor/mathquill
npm ci
node build-local.mjs      # runs the same steps as the upstream Makefile
cd ../..
node build.mjs
```

`build-local.mjs` replaces the upstream `make` target, which is not available in
Git Bash on Windows. It builds `mathquill.js`, `mathquill.min.js` and
`mathquill.css` from `src/`.

`build.mjs` inlines `vendor/mathquill/build/mathquill.min.js` and
`mathquill.css`, replaces its `@font-face` with a data URI for
`Symbola.woff2` (woff2 only), adds Nerdamer and the math/graph modules, and adds
`src/app.css` and `src/app.js`.

## Desmos configuration

Taken from Desmos's public bundle
(`shared_calculator_desktop-bbe05312….js`, read 2026-12-25):

| Option | Value |
|---|---|
| `leftRightIntoCmdGoes` | `'up'` |
| `sumStartsWithNEquals` | `true` |
| `supSubsRequireOperand` | `true` |
| `charsThatBreakOutOfSupSub` | `'+-=<>*'` (Mathpad adds `(` and `[`) |
| `autoCommands` | `alpha beta sqrt theta phi rho pi tau nthroot cbrt sum prod integral percent infinity infty cross frac int degrees` (no `ans`) |
| `autoSubscriptNumerals` | `true` |
| `restrictMismatchedBrackets` | `'none'` |
| `typingPercentWritesPercentOf` | `true` |
| `autoOperatorNames` | Desmos operator list (in `src/app.js`) |
| `infixOperatorNames` | `'for with and or'` |
| `prefixOperatorNames` | `ln log` plus trig names |
| `resetCursorOnBlur` | `true` |
| `enableDigitGrouping` | `true` |
| `substituteTextarea` | `<textarea inputmode="none">` |

Two parts of Desmos's list come from modules that are not readable as plain
strings in the bundle (additional shared functions and the exact trig list for
`prefixOperatorNames`). Our lists are close but may differ; see `CHECKLIST.md`
C14, C15.

## Stages

| Stage | Content | Status |
|---|---|---|
| 1 | Typing and navigation in a numbered expression list; folders; notes; copy/paste; undo/redo; reorder; options menu; autosave. Single offline HTML. | done |
| 2 | Notation with backslash commands: `\zeta`, `\Gamma`, `\beta`, `\Beta`, `\digamma`, `\polygamma`, `\Li`, `\Cl`, the pi forms; lookalike inputs; `f^3(x)`; infinite sums/products/integrals; set declarations; easy alias list. | done |
| 2+ | Hover `⋯` line menu; on-request symbolic/numeric Evaluate; on-request canvas graphs for y = f(x); result/graph persistence. | done |
| 2++ | Complex numbers (`i`, principal complex branch, complex special functions, integrals and series) and dual numbers (`\varepsilon` / `\epsilon`, `ε² = 0`). | done |
| 2+++ | Ruled paper sheet design, flush active line with 3 px bar, aligned 14 px tabular line numbers, clearer menu button, compact all-blank empty state, bottom tip bar, line types (note / LaTeX), conversion shortcuts, duplicate shortcuts, folder collapse menu, header Import / Export / Clear all. | done |
| 2++++ | Export and import: LaTeX lines joined by `\newline`, JSON backup, copy or download, paste or file import, Undo support. | done |
| 3 | LaTeX paste/copy per line and whole page with unsupported LaTeX kept as raw text; final license review. | partly done: export/import built; raw unsupported paste is still not kept |

## Known limits

- Pasting unsupported LaTeX into a field is silently dropped by MathQuill
  (tested with `\foo{x}+1`). Stage 3 must keep it as raw text.
- Copying with no selection copies the whole line's LaTeX (assumed Desmos
  behavior; check `CHECKLIST.md` S2/S4).
- Moving between lines with Up/Down keeps the cursor's x position; Tab and
  Shift+Tab land at the end of the target line (assumed; `CHECKLIST.md` M10,
  M11, M23, M24).
- Reorder mode moves a folder together with its children; a plain item cannot
  move past a folder header (`CHECKLIST.md` L20).
- Shift+Left/Right does not select across lines (`CHECKLIST.md` S14).
- Only the woff2 cut of Symbola is inlined.
- Evaluation and graphs use `x` as the graph variable and support `y = f(x)`
  lines; other equations give a friendly message. A complex-valued expression
  graphs its real part and the hint says `Showing real part`; curves are skipped
  where the value is not finite. Dual-number graphs return an error in the graph
  panel (`Graphs need real values, not dual numbers`).
- `\varepsilon` and `\epsilon` mean the dual unit in Evaluate and graphs, not a
  free variable. Complex values use principal branches (log, powers, inverse
  functions, polylogarithm). Complex special functions without an exact form
  show decimal approximations with `≈`.
- Numerical fallbacks are approximations and display with `≈`. Infinite sums
  without a closed form use partial sums up to 20,000 terms with Richardson
  extrapolation; complex infinite sums use the same numeric scheme. Very large
  complex expansions are shown as a decimal approximation. Graphs of complex
  special functions can be slower because samples use the numeric fallback.
  Difficult or divergent cases may show an error.
- The result area and graph view are saved in local storage, like the rest of
  the page. They are not part of Undo history as separate actions (editing a
  line clears its result; Undo restores the old line and result).
- `\polygamma` inserts ψ. Put the order in the subscript (`\psi_2(x)`) or use
  `\polygamma(2,x)`.
- `\primepi`, `\Li` and `\Cl` are Mathpad commands, not standard LaTeX input.
  `\primepi` draws a bold italic π; `\Li` and `\Cl` are upright.
- Sets use `\N`, `\Z`, `\Q`, `\R`, `\C`. Typing `\mathbb` does not work.
- `(` and `[` at the end of a non-empty superscript move to the baseline.
  Mathpad adds them to `charsThatBreakOutOfSupSub`. To put a bracket inside an
  exponent, move left or type the bracket first.

## MathQuill changes in this project

Small additions to the vendored fork (`vendor/mathquill/src`, MPL 2.0):

- Commands in `basicSymbols.ts`: `\Beta` (via the existing uppercase Greek
  helper), `\Li` and `\Cl` (upright), and `\primepi` (bold italic π).
- `MQ.registerCommandAlias(name, command)` in `publicapi.ts`, so `\name` can
  reuse an existing command (`COMMAND_ALIASES` in `src/app.js`).

The superscript bracket rule is a config value in `src/app.js`, not a fork
change.

## License notices

The complex/dual layer in `src/complex.js` is project code; it adds no
third-party library or license.

- **MathQuill** (Desmos fork, `desmosinc/mathquill`, commit `bb9974a`):
  Copyright Han, Jeanine, and Mary. Mozilla Public License, v. 2.0
  (<http://mozilla.org/MPL/2.0/>). Source is vendored in `vendor/mathquill/src`.
  The built file keeps the upstream license header.
- **Symbola font** by George Douros, as distributed with MathQuill
  (`vendor/mathquill/src/fonts`). The MathQuill fork has no separate license
  file for the font; check its terms before redistributing.
- **Nerdamer 2.1.0**: Copyright Nerdamer contributors. Apache License 2.0
  (`vendor/nerdamer/LICENSE.md`). The bundle includes **decimal.js v10.6.0**,
  Copyright (c) 2025 Michael Mclaughlin, MIT Licence
  (`vendor/nerdamer/nerdamer.min.js.LICENSE.txt`).
- The HTML header in `src/index.html` repeats these notices.

## Additional limits of export and import

- Browsers can reserve `Ctrl+N` (new window), `Ctrl+D` (bookmark), and `Ctrl+L`
  (address bar). The `⋯` menu and the header buttons always work. The headless
  Edge checks call `preventDefault()` successfully, but real browser chrome may
  take a reserved key first.
- LaTeX export uses `\newline` as the line separator. Notes are wrapped as
  `\text{...}` and folders as `\text{\textbf{...}}`. Nested braces in note text
  are not escaped. Collapsed state is only kept in JSON.
- LaTeX import makes standard math lines, except `\text{...}` (note) and
  `\text{\textbf{...}}` (folder). The import keeps line order and replaces the
  current page; `Ctrl+Z` restores the old page.
