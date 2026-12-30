# Mathpad behavior checklist

What every key does, in every cursor position, compared with the Desmos graphing
calculator. Written before the app code.

**Status legend**

- **V** — verified from a source: the MathQuill fork source
  (`vendor/mathquill/src/...`, desmosinc/mathquill `bb9974a`), the config object in
  Desmos's live public bundle
  (`shared_calculator_desktop-bbe05312….js`, read 2026-12-25), or the official
  shortcut tables at <https://www.desmos.com/shortcuts>.
- **A** — assumed about Desmos. Not verified from source or docs. Test these in
  real Desmos (see "Test in real Desmos" at the end).
- **M** — our own choice, including Mathpad extras such as the hover line menu, on-request evaluation and graphs.

## 1. MathQuill configuration that Desmos uses (verified from its bundle)

Call `config({...})` at start-up. Desmos's public bundle contains:

```js
leftRightIntoCmdGoes: "up"
sumStartsWithNEquals: true
supSubsRequireOperand: true
charsThatBreakOutOfSupSub: "+-=<>*"
autoCommands: Jc({ additionalCommands: ["int","degrees"], disallowAns: true })
autoSubscriptNumerals: true
restrictMismatchedBrackets: "none"
typingPercentWritesPercentOf: true
autoOperatorNames: <Desmos operator list>
infixOperatorNames: "for with and or"
prefixOperatorNames: "ln log" + trig names
resetCursorOnBlur: true
enableDigitGrouping: true
```

Consequences that we take as **V** for MathQuill behaviour:

| # | Item | Source |
|---|---|---|
| C1 | `Jc({disallowAns:true, additionalCommands:["int","degrees"]})` = base list `alpha beta sqrt theta phi rho pi tau nthroot cbrt sum prod integral percent infinity infty cross`, plus `frac`, plus `int degrees`. No `ans`. | Desmos bundle + fork `basicSymbols.ts` |
| C2 | `restrictMismatchedBrackets: "none"` turns off range matching, so `(` never pairs with `]`. Typing `[a,b)` gives `\left[\left(a,b\right)\right]` (observed in browser). (The fork's `Config.md` says `true` and accepts `'none'`; Desmos passes `"none"`.) | Desmos bundle; browser |
| C3 | `leftRightIntoCmdGoes: "up"`, observed in browser: Left from the right of a fraction enters the numerator at its right end; Right from the left of a fraction enters the numerator at its left end; Left at the start of the denominator leaves the fraction to its left. | fork `Config.md`, `keystroke.ts`; browser |
| C4 | `close`/`open` characters that break out of a superscript: `+ - = < > *`. They do not break out as the first character (`x^-6`). | fork `Config.md`, `commands.ts` |
| C5 | `supSubsRequireOperand: true` means `^` or `_` with nothing to the left does nothing. | fork `Config.md` |
| C6 | `sumStartsWithNEquals: true` gives `\sum_{n=}^{ }` for `sum`, `prod`, `coprod`. | fork `Config.md` |
| C7 | `autoSubscriptNumerals: true` makes a digit typed right after a letter or `)` a subscript. | fork `commands.ts` |
| C8 | `/` wraps the expression to its left: `1/2` becomes `\frac{1}{2}`. `typingSlashCreatesNewFraction` is not set by Desmos (and the fork's meaning is "do not scan left"). | fork `commands.ts` |
| C9 | `%` becomes `\%\operatorname{of}`, shown as "50% of" (observed: `50%` gives `50\%\operatorname{of}`). | fork `math.ts`; browser |
| C10 | `*` becomes `\cdot` (observed: `2*3` gives `2\cdot3`). | browser; fork |
| C11 | Spaces: `spaceBehavesLikeTab` is not set by Desmos, so Space inserts a space. | Desmos bundle; fork `math.ts` (Space typed as text) — **A** for what Desmos's input layer does with Space |
| C12 | `enableDigitGrouping: true` adds thin spaces every three digits. | fork `basicSymbols.ts` |
| C13 | `infixOperatorNames: "for with and or"` stops `/` scanning at those words and treats a following `-` as prefix. | fork `Config.md`, Desmos bundle |
| C14 | `prefixOperatorNames`: `ln log` plus trig names; a `-` right after them is unary. | Desmos bundle (exact trig list inferred from the operator list) |
| C15 | `autoOperatorNames`: Desmos list; names not in the list stay italic. | Desmos bundle |
| C16 | `resetCursorOnBlur: true` puts the cursor at the end of the line when the field is refocused. | fork `focusBlur.ts` |
| C17 | MathQuill's textarea is replaced with `<textarea inputmode="none">` to suppress the virtual keyboard. | fork `Config.md` (says Desmos does this) |
| C18 | MathQuill copies the selected content as LaTeX into `text/plain` and `application/x-latex`; pastes parse the text as LaTeX. | fork `saneKeyboardEvents.util.ts` |

Not set by Desmos and therefore off: `maxDepth`, `statelessClipboard`, `disableCopyPaste` (copy/paste enabled), `spaceBehavesLikeTab`.

## 2. Keys inside one math field

Cursor positions: **E** = empty field; **T** = top level of the line, between
items; **B** = inside a block (fraction numerator/denominator, superscript,
subscript, brackets, sqrt, sum/integral limits); **S** = a selection exists.

| # | Key | Position | Expected behavior | Status |
|---|---|---|---|---|
| K1 | letter `a`–`z` | T, B | Inserts the letter (italic). | V (fork) |
| K2 | letters that match an autoCommand (`pi`, `theta`, `sqrt`, `sum`, …) | T, B | Last letters turn into the command as soon as the name completes (`pi` → π). | V (fork `checkAutoCmds`) |
| K3 | letters that match an autoOperatorName (`sin`, `ln`, …) | T, B | Word becomes upright operator name. | V (fork) |
| K4 | letters inside a subscript | T, B | Auto-commands still apply unless `disableAutoSubstitutionInSubscripts` (Desmos does not set it). | V (fork) |
| K5 | digit | T | Inserts the digit; grouping spaces appear every three digits. | V (fork) |
| K6 | digit after letter / `)` | T | Digit becomes a subscript (`autoSubscriptNumerals`). | V (fork) |
| K7 | `+ - = < > *` inside a superscript/subscript, not first char | B | Leaves the sup/sub and inserts the char at top level. | V (fork) |
| K8 | `-` as first char of sup/sub | B | Stays inside (`x^-6`). | V (fork) |
| K9 | `/` with content to the left | T, B | Builds `\frac{left}{}` and puts cursor in the denominator. | V (fork) |
| K10 | `/` with nothing to the left | T, B | Empty fraction, cursor in numerator (`/`, `a`, `b` gives `\frac{ab}{ }`). | V (fork; browser) |
| K11 | `^` / `_` after something | T, B | Opens superscript / subscript block. Typing `^` while still inside a subscript puts the exponent inside the subscript (`x_1^2` gives `x_{1^{2}}`); `+` breaks out (`x_1+2` gives `x_{1}+2`). Observed in browser. | V (fork; browser) |
| K12 | `^` / `_` with nothing to the left | T, B | Ignored (`supSubsRequireOperand`). | V (fork) |
| K13 | `^` when a superscript already exists | B | Moves into the existing superscript. | V (fork) |
| K14 | `(` `[` `{` `|` | T, B | Opens a matched bracket block; typing the closing bracket leaves it. | V (fork) |
| K15 | `)` `]` `}` when not in a matching bracket | T, B | Inserts the bracket; MathQuill balances it. | V (fork) |
| K16 | `|` | T, B | Absolute value block, or exits it (MathQuill `restrictMismatchedBrackets` off). | V (fork) |
| K17 | `\` | T, B | Opens MathQuill's command input; a known command name + space/Enter inserts it. | V (fork `LatexCommandInput.ts`) |
| K18 | `%` | T, B | Inserts `\%`. | V (fork) |
| K19 | `'` | T, B | Inserts prime. | V (fork) |
| K20 | Space | T, B | Inserts a space. | V (fork); **A** for Desmos |
| K21 | Space with a selection | S | Replaces selection with a space. | V (fork) |
| K22 | `,` `;` `:` `.` `!` `?` `"` etc. | T, B | Plain symbol. | V (fork) |
| K23 | two spaces | T | MathQuill turns the second space into a wider space after non-space? (fork: `Space` checks previous). | V (fork), verify in browser |
| K24 | mouse click | T, B | Cursor goes to nearest position (MathQuill `seek`). | V (fork `mouse.ts`) |
| K25 | drag with mouse | T, B | Selects the dragged span within the line. | V (fork `mouse.ts`) |
| K26 | double click | T, B | Selects the clicked node? | A (fork mouse.ts; verify in browser) |

## 3. Editing keys inside one math field

| # | Key | Position | Expected | Status |
|---|---|---|---|---|
| E1 | Backspace | T, not at left end | Deletes the item left of the cursor (a whole fraction/sup block in one go). | V (fork `deleteDir`) |
| E2 | Backspace | T, at left end, line not empty | Nothing (cursor stays at start). | **A** (the fork calls `deleteOutOf`; Desmos's list handler choice unknown) |
| E3 | Backspace | T, at left end, line empty | Removes the line, focuses the previous line at its end. | **A** (shortcut table: "Remove Selected Empty Expression: Backspace") |
| E4 | Backspace | T, at left end of line 1, empty | Line stays (one empty line always exists). | M |
| E5 | Backspace | B, at left end of a block | Pulls the block's content out / unwraps (`unwrapGramp`). | V (fork `math.ts deleteOutOf`) |
| E6 | Backspace | S | Deletes the selection. | V (fork) |
| E7 | Ctrl+Backspace | T, B | Deletes the whole block left of the cursor, not just one item (`a+b+c` with the cursor before `c` gives `+c`). At the line start it does nothing. Observed in browser. | V (fork `ctrlDeleteDir`; browser) |
| E8 | Delete | T, at right end, not empty | Nothing. | **A** |
| E9 | Delete | T, at right end, line empty | Removes the line, focuses the next line. | **A** |
| E10 | Delete | T, before an item | Deletes the item to the right (observed: `a+b`, Home, Delete gives `+b`). | V (fork; browser) |
| E11 | Delete | B / S | Deletes forward inside block / deletes selection. | V (fork) |
| E12 | Ctrl+Delete | T, B | Deletes the item right of the cursor. | V (fork) |

## 4. Cursor movement inside one math field

| # | Key | Position | Expected | Status |
|---|---|---|---|---|
| M1 | Left / Right | T, B | Move one position. At left/right end of the line: no movement, does not leave the line. | V (fork movement); **A** for "stays in line" in Desmos |
| M2 | Left | inside denominator (`leftRightIntoCmdGoes:"up"`) | Goes up to the numerator. | V (fork `Config.md`) |
| M3 | Right | inside numerator | Goes to the right of the fraction (skips denominator). | V (fork `Config.md`) |
| M4 | Left / Right | S | Collapses selection to its left/right edge. | V (fork) |
| M5 | Ctrl+Left / Ctrl+Right | T, B | Does nothing. | V (fork: empty cases in `keystroke.ts`) |
| M6 | Shift+Left / Shift+Right | T, B | Grows/shrinks selection one item. | V (fork) |
| M7 | Shift+Left at line start | T | Does not select across lines (no-op). | **A** |
| M8 | Up | inside a fraction / at top of a block | Moves up into the numerator or the block above. | V (fork `moveUpDown`) |
| M9 | Down | inside a fraction / block | Moves down into the denominator or the block below. | V (fork) |
| M10 | Up | T, not at a block | Focus leaves the line: goes to the previous item, at the same x position (observed: `Q` typed after Up landed inside `abcd` at the column of the lower line's cursor). Note: at the right of a superscript, Up first enters that superscript (fork behavior, observed). | **A** for Desmos; landing column verified in browser |
| M11 | Down | T, not at a block | Focus leaves the line: goes to the next item. | **A** (same) |
| M12 | Shift+Up / Shift+Down | T, B | Selects to the start/end of the current block. | V (fork `keystroke.ts`) |
| M13 | Home | B | Cursor to the start of the current block (observed: inside a denominator it moves to the denominator start). | V (fork; browser) |
| M14 | End | B | Cursor to the end of the current block. | V (fork) |
| M15 | Home / End | T | Same as Ctrl+Home / Ctrl+End (start / end of the line). | V (fork) |
| M16 | Ctrl+Home / Ctrl+End | T, B | Start / end of the whole expression. Right after Ctrl+Home enters a leading fraction at its numerator start (observed: `\frac{912}{345}+`). | V (fork; browser); listed in Desmos shortcuts |
| M17 | Shift+Home / Shift+End | B, T | Selects to the start / end of the current block. | V (fork) |
| M18 | Ctrl+Shift+Home / Ctrl+Shift+End | T, B | Selects to the start / end of the expression. | V (fork) |
| M19 | Tab | B | Leaves the block to the right (`escapeDir R`); observed: from the denominator it goes to the right of the fraction even from the denominator start. | V (fork `escapeDir`; browser; Desmos shortcut "Exit Current Block: Tab") |
| M20 | Shift+Tab | B | Leaves the block to the left; observed: from the start of the denominator it goes into the numerator at its right end. | V (fork; browser) |
| M21 | Esc | B | Same as Tab (MathQuill treats Esc as Tab). | V (fork `keystroke.ts`) |
| M22 | Shift+Esc | B | Same as Shift+Tab. | V (fork) |
| M23 | Tab | T (not prevented by MathQuill) | Goes to the next item. | **A** (shortcut table: "Move to Next Expression: DOWN ARROW, Tab") |
| M24 | Shift+Tab | T | Goes to the previous item. | **A** (shortcut table: "Move to Previous Expression: UP ARROW, SHIFT + Tab") |
| M25 | Page Up / Page Down | anywhere in item | Previous / next item. | V (shortcut table: "Move to Previous/Next Item") |
| M26 | Ctrl+A | T, B | Selects the whole expression. | V (fork); listed in Desmos shortcuts |

## 5. Selection, clipboard, undo

| # | Key | Position | Expected | Status |
|---|---|---|---|---|
| S1 | Ctrl+C with selection | S | Copies selected LaTeX as `text/plain` (and `application/x-latex`). Verified with the real clipboard. | V (fork; browser) |
| S2 | Ctrl+C with cursor only | T, B | Copies the whole line's LaTeX. Verified in our app; still **A** for Desmos. | **A** (Desmos help: "with your cursor in an expression line, use the copy shortcut") |
| S3 | Ctrl+X with selection | S | Copies and deletes the selection. Verified with the real clipboard (undo brings it back). | V (fork; browser) |
| S4 | Ctrl+X with cursor only | T, B | Copies and clears the whole line. Verified in our app; still **A** for Desmos. | **A** |
| S5 | Ctrl+V of LaTeX into a field | T, B | Parses the LaTeX and inserts it at the cursor; a selection is replaced. Verified with the real clipboard: pasting `\frac{a}{b}` into an empty line gives `\frac{a}{b}`. | V (fork; browser) |
| S6 | Ctrl+V of plain text into a field | T, B | MathQuill parses it as LaTeX (letters become italic variables). | V (fork) |
| S7 | Ctrl+V of unsupported LaTeX (`\foo{x}`) | T, B | Currently dropped by MathQuill. Verified in browser: pasting `\foo{x}+1` changed nothing. Stage 3 must keep it intact as raw text. | V (fork limitation; browser) |
| S8 | Ctrl+Z | any | Undo one step (typing burst = one step). Verified in browser, including undo of Enter, clear all and cut. | **A** for Desmos (shortcut table "Undo"); app verified |
| S9 | Ctrl+Shift+Z / Ctrl+Y | any | Redo. Both verified in browser. | V (shortcut table lists Ctrl+Shift+Z; Ctrl+Y not listed → **A** for Desmos) |
| S10 | Ctrl+Shift+C | focused item | Duplicate the focused expression (insert copy below). | V (shortcut table "Duplicate the Expression that has Keyboard Focus"); exact placement is **A** |
| S11 | Ctrl+Shift+D | focused item | Delete the focused expression. | V (shortcut table); next focus target is **A** |
| S12 | Ctrl+Shift+L | anywhere | Clear all items (becomes one empty expression). | V (shortcut table "Clear All") |
| S13 | Delete selected empty expression | gutter clicked, empty line | Backspace removes it. | V (shortcut table) |
| S14 | Shift+click / drag across lines | — | Not supported: selection stays inside one field. | M |
| S15 | Ctrl+A on a note | note | Selects the note text. | V (browser default) |

## 6. Expression list (items)

| # | Action | Expected | Status |
|---|---|---|---|
| L1 | Line numbers | Expressions are numbered 1, 2, …; notes and folders are not numbered. | **A** |
| L2 | Enter in an expression | Inserts a new empty expression directly below and focuses it. | **A** (Desmos help: "press Enter from an existing expression line to add a new blank line") |
| L3 | Enter in an empty expression | Also inserts a new line below (no special case). | **A** |
| L4 | Backspace in empty expression | Removes the line; previous item focused at end. | **A** |
| L5 | Enter in a note | New line of text inside the note. | **A** |
| L6 | Ctrl+Enter (or Ctrl+D) in a note | Duplicates the note directly below and focuses the copy (same global duplicate shortcut as on any line). | M |
| L7 | Backspace in an empty note | Removes the note. | M |
| L8 | Tab / Shift+Tab in a note | Next / previous item. | **A** |
| L9 | Ctrl+Alt+X | Adds an expression at the end and focuses it. | V (shortcut table "Add an Expression"); position **A** |
| L10 | Ctrl+Alt+O | Adds a note at the end and focuses it. | V (shortcut table); position **A** |
| L11 | Ctrl+Alt+F | Adds a folder at the end and focuses its title. | V (shortcut table); position **A** |
| L12 | Folder grouping | A folder owns every item below it until the next folder, at any depth; drawn with a left grouping line. | **A** |
| L13 | Alt+Up, folder chevron click, or folder menu **Collapse folder** | Collapses the folder that owns the focused item (or the focused folder). Hidden lines stay saved. | V (shortcut table "Collapse Selected Folder"); chevron and menu M; ownership rule **A** |
| L14 | Alt+Down | Expands that folder. | V (shortcut table) |
| L15 | Alt+Shift+Up | Collapses all folders. | V (shortcut table) |
| L16 | Alt+Shift+Down | Expands all folders. | V (shortcut table) |
| L17 | Folder title | Editable text; Enter inserts an expression below the folder and focuses it. | **A** |
| L18 | Collapse with focus inside the folder | Focus moves to the folder row (so it is not lost). | M |
| L19 | Alt+Shift+M | Enters keyboard reorder mode on the focused item. | V (shortcut table "Enter Keyboard Reorder List Mode") |
| L20 | Up/Down in reorder mode | Moves the item (a folder moves with its children). | V ("use the up and down arrow keys to move the expression"); exact folder/child rules **A** |
| L21 | Enter in reorder mode | Places the item there and exits; Escape cancels. | V (Enter); Escape is **A** |
| L22 | Ctrl+Shift+O, or hover the line and click `⋯` | Opens the line menu for the focused item or the hovered item (Evaluate and Show/Hide graph for expression lines; turn into standard line / note / LaTeX line for non-folder lines; Collapse/Expand folder for folders; duplicate, delete, insert note/folder below, move up/down, copy LaTeX). Actions target the line the menu was opened on, even if another field has focus. | V (shortcut table "Open Options for the Expression that has Keyboard Focus"); hover button and new menu items M |
| L23 | Ctrl+Alt+E | Focuses the expression list (first item or last selected). | V (shortcut table "Focus the Expression List"); target **A** |
| L24 | Gutter click | Selects the item (highlight) without editing. | **A** |
| L25 | Note and folder glyphs | Notes show a text glyph; folders show a chevron and a folder glyph. | M |
| L26 | No automatic evaluation, no errors, no warnings | Nothing is parsed or computed until the user clicks Evaluate or Show graph in the line menu. Incomplete expressions are never flagged while typing. | M |

## 7. Later stages (not in stage 1)

| # | Item | Status |
|---|---|---|
| N1 | Type special functions by backslash command: `\zeta`, `\Gamma`, `\beta`, `\Beta`, `\digamma`, `\polygamma`, `\Li`, `\Cl`, `\pi`, `\Pi`, `\primepi`. | done (stage 2), see section 9 |
| N2 | Distinct input for lookalikes: `\Beta` vs `\beta`; `\pi` vs `\Pi` vs `\primepi`. | done (stage 2), see section 9 |
| N3 | `f^3(x)`, infinite sums/products/integrals, `a \in \R`, `n \in \N`. | done (stage 2), see section 9 |
| N4 | Easy way to add more command aliases (one list at the top of the app). | done (stage 2): `COMMAND_ALIASES` in `src/app.js` (`'polygamma=psi'`), plus `\special` / `\op` for arbitrary upright function names |
| N5 | LaTeX paste/copy per line and whole page; unsupported LaTeX kept intact as raw text. | planned (stage 3) |
| N6 | Export and import (LaTeX with `\newline` and JSON; paste, copy, download, or file). | done (stage 2++++), see section 13 |
| N7 | License notices in the delivered HTML. | done at build time; final review in stage 3 |
| N8 | Hover `⋯` button on every line that opens the same menu as Ctrl+Shift+O. | done (stage 2+), see section 10 |
| N9 | On-request Evaluate with symbolic results, special functions, integrals, sums and products. | done (stage 2+), see section 10 |
| N10 | On-request canvas graph per expression line (y = f(x), zoom, pan, reset). | done (stage 2+), see section 10 |
| N11 | Complex numbers: arithmetic, simplification, principal complex branch, special functions, integrals and series. | done (stage 2++), see section 11 |
| N12 | Dual numbers: `\varepsilon` / `\epsilon` with `ε² = 0`, derivatives through elementary and special functions. | done (stage 2++), see section 11 |
| N13 | Paper color scheme, sticky blurred header, larger focused line with light blue highlight and side decorations, 150ms button transitions and press states, whole-row click target, darker dropdown hover ring, `:focus-visible` rings, and an empty state with one call-to-action. | done (stage 2+++), superseded by section 13 |
| N14 | Ruled paper sheet design, flush active line, aligned line numbers, clearer menu button, compact all-blank empty state, bottom tip bar, note/LaTeX line types, conversion shortcuts, duplicate shortcuts, folder collapse menu, header Import/Export/Clear all. | done (stage 2+++), see section 13 |
| N15 | Export/import with LaTeX (`\newline` separator) and JSON, Undo support. | done (stage 2++++), see section 13 |

## Test in real Desmos (assumed items)

Compare side by side with Desmos at <https://www.desmos.com/calculator>:

1. **Backspace at the start of a non-empty expression** (E2): does it stay put, or merge with the line above?
2. **Backspace/Delete at the start/end of a non-empty line** (E8): any merge or join?
3. **Left at the start / Right at the end of an expression** (M1): stays in the line or moves to the neighbour?
4. **Up/Down between lines** (M10, M11): where does the cursor land — same x position, end, or start?
5. **Tab / Shift+Tab from the top level** (M23, M24): landing position — start or end of the target line?
6. **Space inside an expression** (K20): does it insert a space or act like Tab?
7. **`*` key** (C10): what does it produce?
8. **Enter on an empty line** (L3): new line below, or move down?
9. **Enter inside a note** (L5): newline in the note? How do you leave a note with the keyboard?
10. **Ctrl+C with only a cursor (no selection)** (S2): copies the whole line?
11. **Ctrl+X with only a cursor** (S4): cuts the whole line?
12. **Ctrl+Y** (S9): redo in addition to Ctrl+Shift+Z?
13. **Duplicate placement** (S10): copy directly below the original, and where is focus?
14. **Delete focus** (S11): next item or previous item gets focus?
15. **Line numbers** (L1): are notes and folders unnumbered? Do numbers count only expressions?
16. **Folder ownership** (L12): does a folder own every item below it until the next folder?
17. **Alt+Up / Alt+Down** (L13, L14): does it act on the folder owning the focused item?
18. **Reorder mode** (L20, L21): how far can an item move into or out of a folder? Does Escape cancel?
19. **Enter in a folder title** (L17): what happens?
20. **Ctrl+Alt+X / O / F** (L9–L11): inserted at the end, or next to the focused item?

## Verified in a real browser (stage 1)

Updated after browser tests; see the delivery message and `README.md`.

## 8. Verified in a real browser (stage 1, Edge headless, real key and clipboard events)

Run on `dist/mathpad.html` through the Chrome DevTools Protocol with real
`keyDown`/`keyUp` events, real mouse clicks and the real clipboard.

**Field keys (53 checks, all passed):** auto commands `pi`, `theta`, `sum` (with
`n=`), `sqrt`, `alpha`, `int`, `frac`; `ans` is not a command; operator names
`sin`, `ln`, `max`; `arg` stays italic; `^` with no operand; `x2` subscript
digit; `+`, `*` break out of a superscript; `x^-6`; subscript breakout; fraction
creation and cursor in denominator; Left/Right into a fraction; Left out of the
denominator; `/` alone; `[a,b)`; `(x+1)`; `50%`; `2*3`; Space; `\sqrt` + Space;
prime; digit grouping; Backspace/Delete at the edges of a line; Ctrl+Backspace;
Delete before an item; Shift+Left selection + Backspace; Ctrl+A + typing; Tab,
Shift+Tab, Esc inside a fraction; Ctrl+Home; Home inside a block; Ctrl+Alt
shortcuts are list-level (below).

**List keys (57 checks, 56 passed; the one failure was a wrong test expectation,
confirmed by a separate probe):** Enter inserts below the current line; Backspace
on an empty line removes it and focuses the previous line's end; Delete on an
empty line removes it and focuses the next line's start; Up/Down between lines
with x position preserved, and staying at the first/last line; Up/Down inside a
fraction stay in the line; Tab/Shift+Tab between lines; undo/redo (Ctrl+Z,
Ctrl+Shift+Z, Ctrl+Y); duplicate; delete; clear all (and its undo); notes
(Ctrl+Alt+O, Enter inside a note, Ctrl+Enter, Tab out, Backspace on empty note);
folders (Ctrl+Alt+F, title Enter, ownership, Alt+Up/Down, Alt+Shift+Up/Down,
chevron click, collapse moving focus to the folder row); reorder mode
(Alt+Shift+M, up, Enter, Escape cancel); options menu (open, Duplicate); Page
Up/Down; Ctrl+Alt+X; Ctrl+Alt+E; autosave across reload; mouse click placement.

**Clipboard (real):** Ctrl+C with no selection copies the whole line LaTeX;
Ctrl+C with a selection copies the selection; Ctrl+X with a selection cuts it
(undo restores it); Ctrl+X with only a cursor cuts the whole line; Ctrl+V of
`\frac{a}{b}` inserts the fraction; Ctrl+V of `\foo{x}+1` is silently dropped
(Known limit S7).

**Not verified in a real browser** (source-verified only, or untested):
mouse drag selection (K25), double click (K26), two spaces (K23), `|` absolute
value (K16), `{` braces, `Shift+Up/Down` selection (M12), `Shift+Home/End`
(M17), `Ctrl+Shift+Home/End` (M18), Ctrl+Delete (E12), Space with a selection
(K21), Ctrl+A inside a note (S15), gutter click selection (L24), Ctrl+Shift+O
menu items other than Duplicate, real-Desmos comparison for every **A** item,
and the woff2-only font fallback in older browsers.

Font: Symbola loaded from the inlined data URI (`document.fonts.check` true).
No console errors or exceptions occurred in any run.

## 9. Stage 2 notation (built)

Mathpad additions (not Desmos):

| # | Item | Source / note |
|---|---|---|
| C19 | `charsThatBreakOutOfSupSub: '+-=<>*(['`. Desmos uses `'+-=<>*'`; Mathpad adds `(` and `[` so typing either at the end of a non-empty superscript leaves it. `f^3(x)` gives `f^{3}\left(x\right)` in one go. | Config in `src/app.js`; own choice M |
| C20 | New symbol commands in `basicSymbols.ts`: `Beta` (existing uppercase Greek helper), `Li` and `Cl` (upright), `primepi` (bold italic π). | Mathpad additions; M |
| C21 | `registerCommandAlias(name, command)` in `publicapi.ts` lets `\name` reuse an existing command. List in `src/app.js`: `COMMAND_ALIASES = ['polygamma=psi']`. | Mathpad addition; M |

Commands (type `\`, the name, then Space, Enter or Tab):

| Type | Result | Note |
|---|---|---|
| `\zeta`, `\Gamma`, `\beta`, `\Beta`, `\digamma` | ζ, Γ, β, Β, ϝ | |
| `\polygamma`, `\psi` | ψ | `\polygamma` is an alias |
| `\Li`, `\Cl` | Li, Cl (upright) | Mathpad commands |
| `\pi` | π (upright) | constant |
| `\Pi` | Π | capital Pi, Π(x) = x! |
| `\primepi` | π (bold italic) | prime-counting function; Mathpad command |
| `\in`, `\notin` | ∈, ∉ | |
| `\N`, `\Z`, `\Q`, `\R`, `\C` | ℕ, ℤ, ℚ, ℝ, ℂ | `\RR` and the other double-letter forms are not commands |

Notes:

- **Pi forms**: `\pi` is upright normal, `\Pi` is a capital Π, and `\primepi` is bold italic π.
- **Bare names**: `zeta`, `Gamma`, `Beta`, `digamma`, `polygamma`, `Li`, `Cl`, `Pi` stay as plain letters. Desmos base shortcuts (`pi`, `beta`, `alpha`, `theta`, `phi`, `rho`, `tau`, `sum`, `prod`, `int`, `sqrt`, `infty`) still work by name.
- **Sums and integrals**: `sum` and `prod` put `n=` in the lower limit; Tab moves to the upper limit; type `infty` for ∞. `int` starts in the lower limit.
- **Sets**: `a \in \R` gives `a ∈ ℝ`; `n \in \N` gives `n ∈ ℕ`; `x \notin \Z` gives `x ∉ ℤ`.

Browser check (stage 2 review, Edge headless, real key events): all 21 checks
passed. That covers every command above, `a \in \R`, `n \in \N`, `x \notin \Z`,
`f^3(x)`, `x^(2)` (brackets stay in the exponent), and reload of saved
`\primepi+\Beta`. Computed styles: `\pi` is upright normal (weight 400), `\Pi`
is capital, `\primepi` is bold (weight 700) italic; the styles survive reload.
No console errors occurred. Not checked: real-Desmos comparison of C19.

## 10. Stage 2+ extras: hover menu, evaluation and graphs (built)

| # | Item | Behavior |
|---|---|---|
| X1 | Hover/focus line menu | Every row has a `⋯` button at its right edge, visible on hover, focus-within or while its menu is open. It opens the same fixed menu as Ctrl+Shift+O, targeted at that row's id. Expression rows get **Evaluate** and **Show graph** / **Hide graph**; notes and folders keep the old actions. |
| X2 | Evaluate | Runs only on click. Shows exact result (typeset with MathQuill StaticMath) and/or `≈` decimal below the line, or a friendly error. Editing the line clears the result. |
| X3 | Graph | Runs only when Show graph is clicked. Draws grid, axes, tick labels and a blue curve in a 280 px canvas below the line. Wheel zooms around the pointer, drag pans, double-click resets. Errors show only in the graph panel. |
| X4 | Saved state | Result/error and graph view persist in `localStorage` under `mathpad.v1`; reload restores them. |

Evaluation engine notes (`src/math.js` + `vendor/nerdamer/nerdamer.min.js`):

- Nerdamer 2.1.0 does symbolic algebra; numeric helpers supply `gamma`, `digamma`,
  `polygamma`, `zeta`, `polylog`/`Li`, Clausen `Cl`, `primepi` and tanh-sinh
  quadrature. Connected names are exposed to Nerdamer's parser.
- Integrals try an exact antiderivative and bound substitution first, then numeric
  quadrature. Sums/products use Nerdamer first; numeric infinite sums use 5,000 /
  10,000 / 20,000 partial sums with Richardson extrapolation and show `≈`.
- `\Pi(x)` maps to `gamma(x + 1)`; `\psi_2(x)` maps to `polygamma(2, x)`;
  `\Li_s(x)` maps to `polylog(s, x)` (plain `\Li(x)` is the dilogarithm);
  `\Cl_s(x)` maps to `clausen(s, x)` (plain `\Cl(x)` is Cl2).
- Complex and dual handling was added later; see section 11. Real expressions
  stay on the real branch.

Browser check (Edge headless, real key/mouse events; 48 checks passed): page load
with all three modules; typing; hover button visibility; menu items; Evaluate on
fractions, `\zeta(2)`, `\Gamma(5)`, `\beta`, definite/indefinite/improper
integrals, infinite sums/products, `\primepi(100)`, `\psi_2(1)` and Greek letters;
error only after Evaluate; hover action on an unfocused row; graph draw with blue
curve pixels; zoom/pan save; double-click reset; Show/Hide graph label; graph
error in graph panel only; note creation and note menu; reload persistence of
results, graphs and notes; edit clears result; no console errors. A screenshot
was reviewed for the menu, results and graph layout. Not checked visually on a
touch screen or in real Desmos.

## 11. Stage 2++ extras: complex and dual numbers (built)

| # | Item | Behavior |
|---|---|---|
| Y1 | Complex numbers | `i` is the imaginary unit. Symbolic simplification still comes from Nerdamer (`(1+i)^2 → 2i`, `e^{iπ} → −1`, `sqrt(-4) → 2i`, `conj(3+4i) → 3−4i`). Complex arithmetic, trig/hyperbolic/inverse functions, `erf`, `gamma`, `digamma`, `polygamma`, `zeta` and its derivative, polylog/`Li`, Clausen/`Cl` and `primepi` have numeric evaluators in `src/complex.js` using principal branches. `Re`/`Im`/`arg`/`conj` (and aliases) are upright operator names. |
| Y2 | Complex integrals and series | Definite integrals try exact integration first, then real or complex tanh-sinh quadrature; bounds may be constants such as `π`. Finite and infinite sums/products try Nerdamer first; complex numeric fallback uses partial sums (up to 20,000 terms with Richardson extrapolation for infinite sums). Numeric complex results show `≈`. |
| Y3 | Dual numbers | `\varepsilon` and `\epsilon` insert ε, treated as the dual unit with `ε² = 0`. Exact symbolic dual results use substitution with a derivative; special functions and functions that need complex derivatives use the numeric dual evaluator and show `≈`. Poles such as `\Gamma(\varepsilon)` or `1/\varepsilon` return `This dual expression is not finite at ε = 0`. |
| Y4 | Complex/dual graphs | A complex-valued graph plots the real part and the hint reads `Showing real part`. Dual graphs show `Graphs need real values, not dual numbers` in the graph panel. |
| Y5 | Persistence and errors | `approximate` is saved with results, so reload keeps the `≈` label for numeric dual results. Complex and dual errors still appear only after Evaluate or Show graph; nothing is auto-checked. |

Engine notes:

- `src/complex.js` is a standalone numeric layer (`window.MathpadNum`): complex arithmetic, special functions, complex quadrature, dual arithmetic with complex coefficients, dual chain-rule wrappers and formatting helpers. It is inlined before `src/math.js` by `build.mjs`.
- `src/math.js` routes engines containing ε to dual evaluation, tries Nerdamer's real `buildFunction` first, and falls back to the complex evaluator when the imaginary unit or complex values are present. A literal `*` is accepted as multiplication in addition to `\cdot`.
- Very large complex exact expansions (for example `\Beta(i,2)`) are shown as decimal approximations with `≈`.

Browser check (Edge headless, real key/mouse events; 24 checks passed): page load
with MathQuill, complex layer and math engine; real fraction regression;
complex `(1+i)^2`, `e^{iπ}`, `\Gamma(i)`, `\zeta(2+i)`, `\Li(2)`; complex
integral `\int_0^π \sin(x)e^{ix}` and infinite sum `\sum i^n/n^2`; `Re` and
`conj`; dual `ε²`, `(1+ε)^3`, `\sin(ε)`, `1/(1+ε)`, `\Gamma(1+ε)`,
`\zeta(2+ε)` and the `\Gamma(ε)` error; complex graph real-part pixels and
`Showing real part` hint; dual graph panel error; autosave and reload of
complex/dual results and graphs; no console errors or exceptions. A screenshot
of complex and dual results was reviewed. Other complex/dual cases were checked
in Node against mathjs reference values (not added to the project). Not checked:
real Desmos comparison (it does not support this), touch screens, or every
special-function branch cut.

## 12. Stage 2+++ visual polish (built)

| # | Item | Behavior |
|---|---|---|
| Z1 | Paper palette | Body uses ivory `#f4eee2` with soft paper gradients; graphs, menus and cards use pearl tones; no pure white page background. |
| Z2 | Sticky header | `.topbar` is full width, `position: sticky; top: 0; z-index: 40`, translucent ivory with `backdrop-filter: blur(12px) saturate(1.12)`. Brand mark sits beside the title. |
| Z3 | Active line hierarchy | `.item.focused` grows with a 14 px radius, light blue gradient, blue inset bar, soft shadow, 25 px math text (from 21 px), bold blue gutter number, and faint math glyphs on the right. Dotted margins and vertical math marks decorate the page sides; the row decoration hides when a graph panel is open. |
| Z4 | Click targets | `.math-field` is block-level and full width. Clicking far-right empty field space places the cursor through MathQuill; clicking blank row or result space focuses the line at the click or end. Notes and folder inputs fill their rows. |
| Z5 | Micro-interactions | Interactive elements use 150ms ease transitions. The `⋯` button gets a darker border, blue fill and ring on hover, a small lift, and a press scale. Folder toggle, CTA, menu items and rows have hover and active states. |
| Z6 | Focus rings | `:focus-visible` gives a 3 px blue outline to buttons, inputs, textareas, menu items, `[tabindex]`, CTA and the active line. `.row-menu-btn` and `.folder-toggle` become visible on focus-visible. Mouse clicks keep the normal highlight without keyboard rings. |
| Z7 | Empty state | Fresh start or Clear all shows a pearl card with one CTA, **Add your first expression**, plus decorative side glyphs. Clicking the CTA reveals and focuses the first line; typing a character directly also starts the first expression. Saved populated pages skip the empty state. |

Browser check (Edge headless, real key and mouse events; 26 checks passed): ivory
background, sticky header position/z-index/blur, side decorations, empty state
with one CTA, keyboard `:focus-visible` ring on CTA, typing on empty state,
larger focused line and side decoration, 150ms computed transitions, full-width
math field, far-right textbox click placing the cursor, row hover revealing menu
button, darker hover ring and active press state, dropdown menu and Evaluate,
row/result click focusing, menu item focus ring, pearl graph canvas, sticky
header after scrolling 500 px, reload keeping the populated list, Clear all
returning to the empty state, CTA focusing the first line, and no console
errors. Screenshots of the empty state, focused line and graph list were
reviewed. Not checked: touch screens, older browsers without `:has()` or
`backdrop-filter`, or real Desmos comparison.

## 13. Stage 2+++ and 2++++: sheet design, shortcuts, folders, export/import (built)

| # | Item | Behavior |
|---|---|---|
| Q1 | Centered ruled sheet | `.sheet` is 768 px wide (`max-width: 48rem`) and centered. `#app` and `.topbar-inner` use `max-width: calc(48rem + 40px)` so header content and sheet edges line up. Body uses grid lines every 28 px with darker lines every 112 px. No floating math glyphs or side decorations remain. |
| Q2 | Flush active line | `.item.focused` has square corners, no margin, light blue `#e8f3ff` background, a 3 px inset left accent bar, and 25 px math text. The row is flush with the sheet border. |
| Q3 | Ruled dividers and gutter | Rows have 1 px horizontal dividers. The 54 px gutter holds right-aligned, 14 px, `tabular-nums` line numbers; notes show `≡`, LaTeX lines show `{}`. |
| Q4 | Menu button visibility | `.row-menu-btn` is visible on the focused, hovered, or menu-open row, colored `#475569` (slate-600), with `rgba(15, 23, 42, 0.1)` hover background and `150ms ease` transitions. |
| Q5 | Focus rings | `:focus-visible` covers buttons, inputs, textareas, menu items, and `[tabindex]`. The active math row gets a 2 px blue ring only while `body.keyboard-nav` is set (any keydown adds it; pointerdown removes it), so mouse clicks show one clean highlight. |
| Q6 | Empty state | A compact strip inside `.sheet` is shown whenever every line is blank, including 2 or more blank lines. It hides on the first typed character and returns when all text is deleted. `#list` stays visible; there is no front screen. **Start writing** focuses the first expression or adds one. |
| Q7 | Bottom tip bar | Fixed `.tipbar` shows `Ctrl+L` LaTeX, `Ctrl+M` note, `Ctrl+S` standard, `Ctrl+Enter` duplicate, and `⋯` for more. |
| Q8 | Line types and conversion | Items are `expression`, `note`, `latex`, or `folder`. `Ctrl+L` → LaTeX, `Ctrl+M` (and `Ctrl+N` alias) → note, `Ctrl+S` → standard math, also in the `⋯` menu. Conversion clears result/graph; Undo restores type and content. |
| Q9 | Duplicate shortcuts | `Ctrl+Enter`, `Ctrl+D`, and `Ctrl+Shift+C` duplicate the focused line directly below and focus the copy. `Ctrl+Shift+D` deletes. Folders duplicate with their children. |
| Q10 | Folder collapse | Folder chevron toggles collapse, the folder menu has **Collapse folder** / **Expand folder**, and Alt+Up/Down and Alt+Shift+Up/Down work. Collapsed state is saved and survives reload. |
| Q11 | Clear all | Header **Clear all** button and `Ctrl+Shift+L` reset the page to one blank line; `Ctrl+Z` restores it. |
| Q12 | Export and import | Header **Import** / **Export** buttons open a dialog. Export offers LaTeX (lines joined by `\newline`; notes `\text{...}`, folders `\text{\textbf{...}}`) and JSON (line types, folder state, results, graphs), with Copy and Download. Import accepts pasted or chosen file text: LaTeX splits on every `\newline`; JSON restores full line data. Import replaces the page, Undo restores it, invalid JSON shows a friendly message. Escape or the backdrop closes the dialog. |
| Q13 | Undo after type conversion | Restoring a snapshot whose item type differs from the current row recreates the row for the old type; this fixed an exception when undoing a conversion. |

Browser check (Edge headless via CDP, real key, mouse, and file-input events;
58/58 checks passed): dark grid background and no text-decoration after-pseudo
elements; 768 px centered sheet with aligned header; sticky blurred header;
flush square active row with inset 3 px blue bar, light blue background, 25 px
math; 14 px tabular line numbers; ruled row dividers; empty state showing with
1 and 2 blank lines while the list stays visible; hiding on the first typed
character and returning after deletion; CTA focusing a line; far-right click
focusing MathQuill; no row ring on mouse and a 2 px ring after keyboard use;
slate-600 menu button, hover background and 150ms transitions; `Ctrl+L`,
`Ctrl+S`, `Ctrl+M`, `Ctrl+N` conversions and round trips; `Ctrl+Enter` and
`Ctrl+D` duplication with focus on the copy; menu conversion actions; folder
chevron collapse/expand, collapsed rows hidden, folder menu Collapse/Expand,
Alt+Shift+Down; LaTeX export with `\newline`, JSON export validity, LaTeX import
splitting, JSON import restoring expression/folder/note/LaTeX, file chooser
import, invalid JSON message, Escape close, reload persistence of types and
collapsed state, Clear all and Undo, Evaluate regression (`2+3` → 5), no console
errors. Four screenshots (empty 2-line sheet, active `x²` line, mixed line
types, collapsed folder) were reviewed. Not checked: real browser chrome
handling of reserved shortcuts (`Ctrl+N`, `Ctrl+D`, `Ctrl+L`), touch screens,
actual download files, or older browsers. `Ctrl+Enter`/`Ctrl+M` and the `⋯`
menu are the reliable alternatives when the browser takes a reserved key.
