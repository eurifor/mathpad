/*
 * Mathpad — a math scratchpad with Desmos-style typing and navigation.
 *
 * MathQuill (desmosinc fork) owns every math field and all in-field editing.
 * This file owns the expression list around the fields: items, focus movement,
 * folders, notes, undo/redo, saving, and the on-request result and graph
 * panels. Evaluation and graph errors appear only when the user asks for them.
 */
(function () {
  'use strict';

  var MQ = MathQuill.getInterface(3);
  var L = MQ.L;
  var R = MQ.R;
  var STORAGE_KEY = 'mathpad.v1';
  var GRAPH_HINT_BASE = 'Scroll: zoom · Drag: pan · Double-click: reset';

  /* ------------------------------------------------------------------ *
   * Desmos configuration (read from Desmos's public bundle).
   * See CHECKLIST.md section 1.
   * ------------------------------------------------------------------ */

  var AUTO_COMMANDS = [
    // Desmos base list, plus "frac" (added by its autoCommands helper),
    // plus "int" and "degrees" (added for the graphing calculator).
    // "ans" is left out on purpose.
    'alpha', 'beta', 'sqrt', 'theta', 'phi', 'rho', 'pi', 'tau', 'nthroot',
    'cbrt', 'sum', 'prod', 'integral', 'percent', 'infinity', 'infty',
    'cross', 'frac', 'int', 'degrees'
  ].join(' ');

  var OPERATOR_NAMES = [
    'exp', 'ln', 'log',
    'total', 'length', 'count', 'mean', 'median', 'quantile', 'quartile',
    'nCr', 'nPr', 'stats',
    'stdev', 'stddev', 'stdDev', 'stdevp', 'stddevp', 'stdDevP', 'mad',
    'var', 'varp', 'variance', 'cov', 'covp', 'corr', 'spearman',
    'lcm', 'mcm', 'gcd', 'mcd', 'gcf', 'mod', 'ceil', 'floor', 'round',
    'abs', 'min', 'max', 'sign', 'signum', 'sgn',
    'arg', 'conj', 'conjugate', 're', 'im', 'Re', 'Im',
    'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
    'sinh', 'cosh', 'tanh', 'csch', 'sech', 'coth',
    'arcsin', 'arccos', 'arctan', 'arccsc', 'arcsec', 'arccot',
    'arcsinh', 'arccosh', 'arctanh', 'arccsch', 'arcsech', 'arccoth',
    'arsinh', 'arcosh', 'artanh', 'arcsch', 'arsech', 'arcoth',
    'polygon', 'contains', 'distance', 'midpoint',
    'sort', 'shuffle', 'join', 'unique', 'erf', 'ttest', 'TScore', 'tscore',
    'normaldist', 'tdist', 'poissondist', 'binomialdist', 'uniformdist',
    'chisqdist', 'geodist', 'pdf', 'cdf', 'random', 'inverseCdf',
    'inversecdf', 'histogram', 'dotplot', 'boxplot',
    'rgb', 'hsv', 'okhsv', 'oklab', 'oklch',
    'for', 'width', 'height', 'with', 'and', 'or', 'repeat', 'tone',
    'det', 'inv', 'transpose', 'rref', 'trace', 'rows', 'columns', 'rank'
  ].join(' ');

  var PREFIX_OPERATORS = [
    'ln', 'log',
    'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
    'sinh', 'cosh', 'tanh', 'csch', 'sech', 'coth',
    'arcsin', 'arccos', 'arctan', 'arccsc', 'arcsec', 'arccot',
    'arsinh', 'arcosh', 'artanh', 'arcsch', 'arsech', 'arcoth'
  ].join(' ');

  var INFIX_OPERATORS = 'for with and or';

  /*
   * Backslash command aliases: add 'name=command' here to make \name use an
   * existing MathQuill command. Example: 'polygamma=psi' makes \polygamma
   * give ψ.
   */
  var COMMAND_ALIASES = [
    'polygamma=psi',
    // Upright function names for special functions: \\special + Space, then the name.
    'special=mathrm',
    'op=mathrm'
  ];

  COMMAND_ALIASES.forEach(function (entry) {
    var parts = entry.split('=');
    MQ.registerCommandAlias(parts[0], parts[1]);
  });

  function substituteTextarea() {
    var ta = document.createElement('textarea');
    ta.setAttribute('autocapitalize', 'off');
    ta.setAttribute('autocomplete', 'off');
    ta.setAttribute('autocorrect', 'off');
    ta.setAttribute('spellcheck', 'false');
    ta.setAttribute('inputmode', 'none'); // suppress the virtual keyboard
    return ta;
  }

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */

  var listEl = document.getElementById('list');
  var menuEl = document.getElementById('menu');
  var hintEl = document.getElementById('hint');
  var emptyEl = document.getElementById('empty-state');
  var emptyCtaEl = document.getElementById('empty-cta');
  var ioOverlayEl = document.getElementById('io-overlay');
  var ioTitleEl = document.getElementById('io-title');
  var ioHelpEl = document.getElementById('io-help');
  var ioTextEl = document.getElementById('io-text');
  var ioActionsEl = document.getElementById('io-actions');
  var ioFileEl = document.getElementById('io-file');
  var ioCloseEl = document.getElementById('io-close');

  /** items: { id, type: 'expression'|'note'|'latex'|'folder', latex, text, title, collapsed, result, graph } */
  var state = {
    items: [],
    focusId: null,
    selectedId: null,
    reorder: null,
    menuFor: null
  };

  /** id -> { row, label, body, type, mf, note, title, suppress, ready } */
  var rows = new Map();

  var undoStack = [];
  var redoStack = [];
  var editBurst = null; // { id, t }
  var saveTimer = 0;

  function uid() {
    return 'i' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  function sanitizeResult(res) {
    if (!res || typeof res !== 'object') return null;
    if (res.ok) {
      return {
        ok: true,
        tex: typeof res.tex === 'string' ? res.tex : '',
        text: typeof res.text === 'string' ? res.text : '',
        approx: typeof res.approx === 'string' ? res.approx : null,
        approxOnly: !!res.approxOnly,
        approximate: !!res.approximate
      };
    }
    if (typeof res.message === 'string' && res.message) return { ok: false, message: res.message };
    return null;
  }

  function sanitizeGraph(g) {
    if (!g || typeof g !== 'object') return null;
    var v = {
      xMin: Number(g.xMin), xMax: Number(g.xMax),
      yMin: Number(g.yMin), yMax: Number(g.yMax)
    };
    if (!isFinite(v.xMin) || !isFinite(v.xMax) || !isFinite(v.yMin) || !isFinite(v.yMax)) return null;
    if (!(v.xMax > v.xMin) || !(v.yMax > v.yMin)) return null;
    return v;
  }

  function newItem(type) {
    return {
      id: uid(), type: type, latex: '', text: '', title: '', collapsed: false,
      result: null, graph: null
    };
  }

  function cloneItems(items) {
    return items.map(function (it) {
      return {
        id: it.id, type: it.type, latex: it.latex || '', text: it.text || '',
        title: it.title || '', collapsed: !!it.collapsed,
        result: it.result ? sanitizeResult(JSON.parse(JSON.stringify(it.result))) : null,
        graph: sanitizeGraph(it.graph)
      };
    });
  }

  function findItem(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }

  function findIndex(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return i;
    return -1;
  }

  /** Index of the folder that owns item at idx, or -1. */
  function ownerFolderIndex(idx) {
    for (var i = idx - 1; i >= 0; i--) if (state.items[i].type === 'folder') return i;
    return -1;
  }

  function isHidden(idx) {
    var f = ownerFolderIndex(idx);
    return f >= 0 && state.items[f].collapsed;
  }

  /** True when every line in the notepad has empty text. */
  function isBlankItem(item) {
    if (!item) return true;
    if (item.type === 'expression') return !item.latex;
    if (item.type === 'folder') return !item.title;
    return !item.text;
  }

  function isAllBlank() {
    for (var i = 0; i < state.items.length; i++) {
      if (!isBlankItem(state.items[i])) return false;
    }
    return true;
  }

  function syncEmptyState() {
    if (emptyEl) emptyEl.hidden = !isAllBlank();
  }

  /** [start, end) of the block an item moves or deletes as a whole. */
  function blockRange(idx) {
    var end = idx + 1;
    if (state.items[idx].type === 'folder') {
      while (end < state.items.length && state.items[end].type !== 'folder') end++;
    }
    return [idx, end];
  }

  /* ------------------------------------------------------------------ *
   * Saving
   * ------------------------------------------------------------------ */

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 300);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        items: cloneItems(state.items),
        focusId: state.focusId
      }));
    } catch (e) { /* storage full or blocked: the session still works */ }
  }

  function normalizeItems(list) {
    var seen = {};
    var items = [];
    list.forEach(function (it) {
      if (!it || ['expression', 'note', 'latex', 'folder'].indexOf(it.type) < 0) return;
      var id = typeof it.id === 'string' && it.id && !seen[it.id] ? it.id : uid();
      seen[id] = true;
      items.push({
        id: id, type: it.type,
        latex: typeof it.latex === 'string' ? it.latex : '',
        text: typeof it.text === 'string' ? it.text : '',
        title: typeof it.title === 'string' ? it.title : '',
        collapsed: !!it.collapsed,
        result: sanitizeResult(it.result),
        graph: sanitizeGraph(it.graph)
      });
    });
    return items;
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (!raw) return false;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return false; }
    if (!data || !Array.isArray(data.items) || data.items.length === 0) return false;
    var items = normalizeItems(data.items);
    if (items.length === 0) return false;
    state.items = items;
    state.focusId = typeof data.focusId === 'string' && items.some(function (i) { return i.id === data.focusId; })
      ? data.focusId : items[0].id;
    return true;
  }

  /* ------------------------------------------------------------------ *
   * Undo / redo
   * ------------------------------------------------------------------ */

  function snapshot() {
    return { items: cloneItems(state.items), focusId: focusedItemId() || state.focusId };
  }

  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 300) undoStack.shift();
    redoStack.length = 0;
    editBurst = null;
  }

  function noteEdit(itemId) {
    var now = Date.now();
    if (!editBurst || editBurst.id !== itemId || now - editBurst.t > 800) pushUndo();
    editBurst = { id: itemId, t: now };
  }

  function undo() {
    if (undoStack.length === 0) return;
    redoStack.push(snapshot());
    var snap = undoStack.pop();
    editBurst = null;
    restore(snap);
  }

  function redo() {
    if (redoStack.length === 0) return;
    undoStack.push(snapshot());
    var snap = redoStack.pop();
    editBurst = null;
    restore(snap);
  }

  function restore(snap) {
    state.items = cloneItems(snap.items);
    state.reorder = null;
    document.body.classList.remove('reordering');
    hintEl.textContent = '';
    // sync existing fields, create missing rows
    state.items.forEach(function (item) {
      var r = rows.get(item.id);
      if (r && r.type !== item.type) {
        r.row.remove();
        rows.delete(item.id);
        r = null;
      }
      if (!r) { createRow(item); return; }
      r.suppress = true;
      try {
        if (item.type === 'expression') {
          if (r.mf.latex() !== item.latex) r.mf.latex(item.latex);
        } else if (item.type === 'note' || item.type === 'latex') {
          if (r.note.value !== item.text) r.note.value = item.text;
          autoGrow(r.note);
        } else {
          if (r.title.value !== item.title) r.title.value = item.title;
        }
      } finally {
        r.suppress = false;
      }
    });
    render();
    var id = snap.focusId && findItem(snap.focusId) ? snap.focusId : state.items[0].id;
    focusItem(id, 'end');
    scheduleSave();
  }

  /* ------------------------------------------------------------------ *
   * Rows
   * ------------------------------------------------------------------ */

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }

  function makeConfig(itemId) {
    return {
      // Desmos calculator configuration (see CHECKLIST.md section 1)
      leftRightIntoCmdGoes: 'up',
      sumStartsWithNEquals: true,
      supSubsRequireOperand: true,
      // Desmos uses '+-=<>*'. Mathpad adds '(' and '[' so f^3(x) types in one go.
      charsThatBreakOutOfSupSub: '+-=<>*([',
      autoCommands: AUTO_COMMANDS,
      autoSubscriptNumerals: true,
      restrictMismatchedBrackets: 'none',
      typingPercentWritesPercentOf: true,
      autoOperatorNames: OPERATOR_NAMES,
      infixOperatorNames: INFIX_OPERATORS,
      prefixOperatorNames: PREFIX_OPERATORS,
      resetCursorOnBlur: true,
      enableDigitGrouping: true,
      substituteTextarea: substituteTextarea,
      handlers: {
        edit: function (api) { onMathEdit(itemId, api); },
        enter: function () { insertAfter(itemId, 'expression'); },
        moveOutOf: function () { /* Left/Right at the line ends stay in the line */ },
        deleteOutOf: function (dir) { onDeleteOutOf(itemId, dir); },
        upOutOf: function () { moveByArrow(itemId, -1); },
        downOutOf: function () { moveByArrow(itemId, 1); }
      },
      overrideCopy: function (evt) { return onCopyOrCut(evt, itemId, false); },
      overrideCut: function (evt) { return onCopyOrCut(evt, itemId, true); }
    };
  }

  function createRow(item) {
    var row = document.createElement('div');
    row.className = 'item';
    row.dataset.id = item.id;
    row.dataset.type = item.type;
    row.tabIndex = -1;

    var gutter = document.createElement('div');
    gutter.className = 'gutter';
    var label = document.createElement('span');
    label.className = 'gutter-label';
    gutter.appendChild(label);

    var body = document.createElement('div');
    body.className = 'item-body';

    row.appendChild(gutter);
    row.appendChild(body);

    var r = {
      row: row, gutter: gutter, label: label, body: body, type: item.type,
      mf: null, note: null, title: null, placeholder: null, suppress: false, ready: false,
      resultEl: null, resultKey: null, graphWrap: null, canvas: null,
      graphStatus: null, graphHint: null, graphFnKey: null, graphFnResult: null,
      graphTimer: 0, menuBtn: null
    };
    rows.set(item.id, r);

    if (item.type === 'expression') {
      var span = document.createElement('span');
      span.className = 'math-field';
      body.appendChild(span);
      r.el = span;
      var mf = MQ.MathField(span, makeConfig(item.id));
      r.mf = mf;
      r.suppress = true;
      try { mf.latex(item.latex || ''); } finally { r.suppress = false; }

      var resultEl = document.createElement('div');
      resultEl.className = 'result';
      resultEl.hidden = true;
      body.appendChild(resultEl);
      r.resultEl = resultEl;

      var graphWrap = document.createElement('div');
      graphWrap.className = 'graph-panel';
      graphWrap.hidden = true;
      var canvas = document.createElement('canvas');
      canvas.className = 'graph-canvas';
      canvas.setAttribute('aria-label', 'Graph of this line');
      var graphStatus = document.createElement('div');
      graphStatus.className = 'graph-status';
      graphStatus.hidden = true;
      var graphHint = document.createElement('div');
      graphHint.className = 'graph-hint';
      graphHint.textContent = GRAPH_HINT_BASE;
      graphWrap.appendChild(canvas);
      graphWrap.appendChild(graphStatus);
      graphWrap.appendChild(graphHint);
      body.appendChild(graphWrap);
      r.graphWrap = graphWrap;
      r.canvas = canvas;
      r.graphStatus = graphStatus;
      r.graphHint = graphHint;
      attachGraphEvents(item.id, canvas);
      r.ready = true;
    } else if (item.type === 'note' || item.type === 'latex') {
      var ta = document.createElement('textarea');
      var isLatex = item.type === 'latex';
      ta.className = isLatex ? 'note-input latex-input' : 'note-input';
      ta.rows = 1;
      ta.spellcheck = false;
      ta.placeholder = isLatex ? 'LaTeX source' : 'Note';
      ta.value = item.text || '';
      ta.setAttribute('aria-label', isLatex ? 'LaTeX line' : 'Note');
      body.appendChild(ta);
      r.note = ta;
      ta.addEventListener('input', function () {
        var it = findItem(item.id);
        if (!it || r.suppress || ta.value === it.text) return;
        noteEdit(item.id);
        it.text = ta.value;
        autoGrow(ta);
        syncEmptyState();
        scheduleSave();
      });
      ta.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && ta.value === '') {
          e.preventDefault();
          removeNote(item.id);
          return;
        }
        if (e.key === 'ArrowDown' && ta.selectionStart === ta.selectionEnd && ta.selectionEnd === ta.value.length) {
          if (moveFocus(item.id, 1, 'end')) e.preventDefault();
          return;
        }
        if (e.key === 'ArrowUp' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
          if (moveFocus(item.id, -1, 'end')) e.preventDefault();
        }
      });
      r.ready = true;
      autoGrow(ta);
    } else {
      // folder
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'folder-toggle';
      toggle.setAttribute('aria-label', 'Collapse or expand folder');
      toggle.tabIndex = -1;
      toggle.addEventListener('mousedown', function (e) { e.preventDefault(); });
      toggle.addEventListener('click', function () {
        var it = findItem(item.id);
        if (!it) return;
        pushUndo();
        it.collapsed = !it.collapsed;
        scheduleSave();
        render();
        if (it.collapsed && focusedItemId() !== item.id) focusItem(item.id, 'end');
      });
      var glyph = document.createElement('span');
      glyph.className = 'folder-glyph';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = '▸';
      toggle.appendChild(glyph);
      var title = document.createElement('input');
      title.type = 'text';
      title.className = 'folder-title';
      title.placeholder = 'Folder';
      title.spellcheck = false;
      title.value = item.title || '';
      title.setAttribute('aria-label', 'Folder title');
      body.appendChild(toggle);
      body.appendChild(title);
      r.title = title;
      r.glyph = glyph;
      r.toggle = toggle;
      title.addEventListener('input', function () {
        var it = findItem(item.id);
        if (!it || r.suppress || title.value === it.title) return;
        noteEdit(item.id);
        it.title = title.value;
        syncEmptyState();
        scheduleSave();
      });
      title.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          insertAfter(item.id, 'expression');
          return;
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(item.id, 1, 'end'); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(item.id, -1, 'end'); }
      });
      r.ready = true;
    }

    var menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'row-menu-btn';
    menuBtn.textContent = '⋯';
    menuBtn.title = 'Line options';
    menuBtn.setAttribute('aria-label', 'Line options');
    menuBtn.tabIndex = -1;
    menuBtn.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
    menuBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openMenuFor(item.id, menuBtn);
    });
    row.appendChild(menuBtn);
    r.menuBtn = menuBtn;

    gutter.addEventListener('mousedown', function (e) {
      if (e.target.closest('.folder-toggle')) return;
      e.preventDefault();
      state.selectedId = item.id;
      updateFocusClasses();
      var a = document.activeElement;
      if (a && a !== document.body && !row.contains(a)) a.blur();
    });

    // Clicking blank row or result space focuses the line.
    row.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || e.defaultPrevented) return;
      if (e.target.closest('.gutter, button, input, textarea, canvas, a, .graph-panel, .math-field')) return;
      e.preventDefault();
      focusItem(item.id, 'end');
    });

    r.ready = true;
    return r;
  }

  function refreshExtras(item) {
    var r = rows.get(item.id);
    if (!r || r.type !== 'expression') return;
    updateResultView(item, r);
    syncGraphView(item, r);
  }

  function updateResultView(item, r) {
    var el = r.resultEl;
    if (!el) return;
    var key = item.result ? JSON.stringify(item.result) : '';
    if (r.resultKey === key) { el.hidden = !item.result; return; }
    r.resultKey = key;
    el.textContent = '';
    if (!item.result) {
      el.hidden = true;
      el.classList.remove('error');
      return;
    }
    el.hidden = false;
    el.classList.toggle('error', !item.result.ok);
    if (item.result.ok) {
      if (item.result.approxOnly && item.result.approx) {
        var onlyAp = document.createElement('span');
        onlyAp.className = 'result-approx';
        onlyAp.textContent = '≈ ' + item.result.approx;
        el.appendChild(onlyAp);
      } else {
        var eq = document.createElement('span');
        eq.className = 'result-equals';
        eq.textContent = item.result.approximate ? '≈' : '=';
        el.appendChild(eq);
        var math = document.createElement('span');
        math.className = 'result-math';
        try {
          var sm = MQ.StaticMath(math);
          sm.latex(item.result.tex || item.result.text || '');
        } catch (e) {
          math.textContent = item.result.text || item.result.tex || '';
        }
        el.appendChild(math);
        if (item.result.approx !== null && item.result.approx !== undefined && item.result.approx !== '') {
          var ap = document.createElement('span');
          ap.className = 'result-approx';
          ap.textContent = '≈ ' + item.result.approx;
          el.appendChild(ap);
        }
      }
    } else {
      var msg = document.createElement('span');
      msg.className = 'result-message';
      msg.textContent = item.result.message;
      el.appendChild(msg);
    }
  }

  function evaluateItem(id) {
    var item = findItem(id);
    if (!item || item.type !== 'expression') return;
    var res;
    try { res = MathpadMath.evaluate(item.latex || ''); }
    catch (e) { res = { ok: false, message: 'Cannot evaluate this line' }; }
    item.result = res;
    scheduleSave();
    var r = rows.get(id);
    if (r) updateResultView(item, r);
  }

  function ensureGraphFn(item, r) {
    var key = item.latex || '';
    if (r.graphFnKey === key && r.graphFnResult) return r.graphFnResult;
    var res;
    try { res = MathpadMath.graphFunction(key); }
    catch (e) { res = { ok: false, message: 'Cannot graph this line' }; }
    r.graphFnKey = key;
    r.graphFnResult = res;
    return res;
  }

  function drawGraphNow(item, r) {
    if (!item.graph || !r || !r.canvas) return;
    var g = ensureGraphFn(item, r);
    if (!g.ok) {
      r.canvas.hidden = true;
      r.graphStatus.hidden = false;
      r.graphStatus.textContent = g.message;
      r.graphStatus.classList.add('error');
      if (r.graphHint) r.graphHint.textContent = GRAPH_HINT_BASE;
      return;
    }
    r.canvas.hidden = false;
    r.graphStatus.hidden = true;
    r.graphStatus.textContent = '';
    r.graphStatus.classList.remove('error');
    if (r.graphHint) r.graphHint.textContent = g.complex ? GRAPH_HINT_BASE + ' · Showing real part' : GRAPH_HINT_BASE;
    MathpadGraph.draw(r.canvas, g.fn, item.graph);
  }

  function syncGraphView(item, r) {
    if (!r || !r.graphWrap) return;
    if (!item.graph) {
      r.graphWrap.hidden = true;
      r.canvas.hidden = false;
      r.graphStatus.hidden = true;
      r.graphStatus.textContent = '';
      r.graphStatus.classList.remove('error');
      return;
    }
    if (!MathpadGraph.validView(item.graph)) {
      item.graph = MathpadGraph.defaultView(r.canvas.clientWidth || 700, r.canvas.clientHeight || 280);
    }
    r.graphWrap.hidden = false;
    if (r.row.classList.contains('hidden')) return;
    drawGraphNow(item, r);
  }

  function toggleGraph(id) {
    var item = findItem(id);
    var r = rows.get(id);
    if (!item || item.type !== 'expression' || !r) return;
    if (item.graph) {
      item.graph = null;
      syncGraphView(item, r);
    } else {
      item.graph = MathpadGraph.defaultView(r.canvas.clientWidth || 700, r.canvas.clientHeight || 280);
      syncGraphView(item, r);
    }
    scheduleSave();
  }

  function attachGraphEvents(itemId, canvas) {
    var dragging = null;
    canvas.addEventListener('wheel', function (e) {
      var item = findItem(itemId), r = rows.get(itemId);
      if (!item || !item.graph || !r) return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      var factor = e.deltaY > 0 ? 1.15 : 1 / 1.15;
      item.graph = MathpadGraph.zoomAt(item.graph, rect.width, rect.height,
        e.clientX - rect.left, e.clientY - rect.top, factor);
      drawGraphNow(item, r);
      scheduleSave();
    }, { passive: false });
    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      var item = findItem(itemId), r = rows.get(itemId);
      if (!item || !item.graph || !r) return;
      if (!ensureGraphFn(item, r).ok) return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      dragging = {
        x: e.clientX, y: e.clientY, width: rect.width, height: rect.height,
        view: {
          xMin: item.graph.xMin, xMax: item.graph.xMax,
          yMin: item.graph.yMin, yMax: item.graph.yMax
        }
      };
      canvas.classList.add('dragging');
      function onMove(ev) {
        if (!dragging) return;
        var it = findItem(itemId), rr = rows.get(itemId);
        if (!it || !it.graph || !rr) return;
        it.graph = MathpadGraph.panBy(dragging.view, dragging.width, dragging.height,
          ev.clientX - dragging.x, ev.clientY - dragging.y);
        drawGraphNow(it, rr);
      }
      function onUp() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        canvas.classList.remove('dragging');
        dragging = null;
        scheduleSave();
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    canvas.addEventListener('dblclick', function () {
      var item = findItem(itemId), r = rows.get(itemId);
      if (!item || !item.graph || !r) return;
      var rect = canvas.getBoundingClientRect();
      item.graph = MathpadGraph.defaultView(rect.width, rect.height);
      drawGraphNow(item, r);
      scheduleSave();
    });
  }

  function setItemContent(item) {
    var r = rows.get(item.id);
    if (!r) { createRow(item); return; }
    r.suppress = true;
    try {
      if (item.type === 'expression') {
        if (r.mf.latex() !== item.latex) r.mf.latex(item.latex);
      } else if (item.type === 'note' || item.type === 'latex') {
        if (r.note.value !== item.text) r.note.value = item.text;
        autoGrow(r.note);
      } else if (r.title.value !== item.title) {
        r.title.value = item.title;
      }
    } finally {
      r.suppress = false;
    }
  }

  var lastFocusedRowId = null;

  function render() {
    var active = document.activeElement;
    var activeRow = active && active.closest ? active.closest('.item') : null;
    var refocusRow = activeRow && activeRow === active ? activeRow.dataset.id : null;

    var seen = {};
    var frag = document.createDocumentFragment();
    var number = 0;

    state.items.forEach(function (item, idx) {
      seen[item.id] = true;
      var r = rows.get(item.id);
      if (r && r.type !== item.type) {
        r.row.remove();
        rows.delete(item.id);
        r = null;
      }
      if (!r) r = createRow(item);

      var ownerIdx = ownerFolderIndex(idx);
      var hidden = ownerIdx >= 0 && state.items[ownerIdx].collapsed;

      r.row.classList.toggle('in-folder', ownerIdx >= 0);
      r.row.classList.toggle('hidden', hidden);
      r.row.classList.remove('reordering');
      r.row.style.setProperty('--depth', ownerIdx >= 0 ? '1' : '0');

      if (item.type === 'expression') {
        number += 1;
        r.label.textContent = String(number);
        r.label.classList.remove('glyph');
      } else if (item.type === 'note') {
        r.label.textContent = '≡';
        r.label.classList.add('glyph');
      } else if (item.type === 'latex') {
        r.label.textContent = '{}';
        r.label.classList.add('glyph');
      } else {
        r.label.textContent = '';
        r.label.classList.add('glyph');
        r.glyph.textContent = item.collapsed ? '▸' : '▾';
        r.toggle.title = item.collapsed ? 'Expand folder' : 'Collapse folder';
        r.toggle.setAttribute('aria-expanded', item.collapsed ? 'false' : 'true');
        if (r.title.value !== item.title && document.activeElement !== r.title) r.title.value = item.title;
      }
      frag.appendChild(r.row);
    });

    Array.from(rows.keys()).forEach(function (id) {
      if (!seen[id]) {
        var r = rows.get(id);
        r.row.remove();
        rows.delete(id);
      }
    });

    listEl.appendChild(frag);

    state.items.forEach(function (item) {
      if (item.type === 'expression') refreshExtras(item);
    });

    if (state.reorder) {
      var rr = rows.get(state.reorder.id);
      if (rr) rr.row.classList.add('reordering');
    }

    if (refocusRow) {
      var back = rows.get(refocusRow);
      if (back) back.row.focus();
    }
    syncEmptyState();
    updateFocusClasses();
  }

  function updateFocusClasses() {
    var fid = state.focusId;
    rows.forEach(function (r, id) {
      r.row.classList.toggle('focused', id === fid);
      r.row.classList.toggle('selected', id === state.selectedId && id !== fid);
    });
  }

  /* ------------------------------------------------------------------ *
   * Focus and movement between items
   * ------------------------------------------------------------------ */

  function focusedItemId() {
    if (state.reorder) return state.reorder.id;
    var a = document.activeElement;
    var row = a && a.closest ? a.closest('.item') : null;
    if (row && listEl.contains(row)) return row.dataset.id;
    if (state.menuFor && !menuEl.hidden) return state.menuFor;
    if (state.focusId && findItem(state.focusId)) return state.focusId;
    if (state.selectedId && findItem(state.selectedId)) return state.selectedId;
    return null;
  }

  function cursorClientX(id) {
    var r = rows.get(id);
    if (!r || r.type !== 'expression') return null;
    var cur = r.el.querySelector('.mq-cursor');
    if (cur) {
      var cr = cur.getBoundingClientRect();
      if (cr.width || cr.left) return cr.left + cr.width / 2;
    }
    var er = r.el.getBoundingClientRect();
    return er.width ? er.right : null;
  }

  function focusItem(id, where, x) {
    var r = rows.get(id);
    var item = findItem(id);
    if (!r || !item) return false;
    if (r.row.classList.contains('hidden')) {
      var oi = ownerFolderIndex(findIndex(id));
      if (oi >= 0) { state.items[oi].collapsed = false; render(); }
    }
    state.focusId = id;
    state.selectedId = id;
    if (item.type === 'expression') {
      r.mf.focus();
      if (where === 'end') r.mf.moveToRightEnd();
      else if (where === 'start') r.mf.moveToLeftEnd();
      else if (typeof x === 'number') {
        var rect = r.el.getBoundingClientRect();
        r.mf.clickAt(x, rect.top + rect.height / 2, r.el.querySelector('.mq-root-block'));
      }
    } else if (item.type === 'note' || item.type === 'latex') {
      r.note.focus();
      if (where === 'end' || where === 'start') {
        var pos = where === 'end' ? r.note.value.length : 0;
        r.note.setSelectionRange(pos, pos);
      }
    } else {
      r.title.focus();
      var p = where === 'start' ? 0 : r.title.value.length;
      try { r.title.setSelectionRange(p, p); } catch (e) { /* ignore */ }
    }
    r.row.scrollIntoView({ block: 'nearest' });
    updateFocusClasses();
    return true;
  }

  function moveFocus(id, dir, where) {
    var idx = findIndex(id);
    if (idx < 0) return false;
    var j = idx + dir;
    while (j >= 0 && j < state.items.length && isHidden(j)) j += dir;
    if (j < 0 || j >= state.items.length) return false;
    var target = state.items[j];
    if (where === 'x' && target.type === 'expression') {
      var x = cursorClientX(id);
      if (x != null) return focusItem(target.id, 'x', x);
    }
    return focusItem(target.id, where === 'x' ? 'end' : where);
  }

  /** Up/Down that leaves the math line (MathQuill upOutOf / downOutOf). */
  function moveByArrow(id, dir) {
    var idx = findIndex(id);
    if (idx < 0) return;
    var j = idx + dir;
    while (j >= 0 && j < state.items.length && isHidden(j)) j += dir;
    if (j < 0 || j >= state.items.length) return;
    moveFocus(id, dir, 'x');
  }

  /* ------------------------------------------------------------------ *
   * Editing actions
   * ------------------------------------------------------------------ */

  function onMathEdit(itemId, api) {
    var r = rows.get(itemId);
    var item = findItem(itemId);
    if (!r || !item || r.suppress || !r.ready) return;
    var latex = api.latex();
    if (latex === item.latex) return;
    noteEdit(itemId);
    item.latex = latex;
    item.result = null;
    r.graphFnKey = null;
    r.graphFnResult = null;
    scheduleSave();
    syncEmptyState();
    updateResultView(item, r);
    if (item.graph) {
      clearTimeout(r.graphTimer);
      r.graphTimer = setTimeout(function () {
        var it = findItem(itemId), rr = rows.get(itemId);
        if (it && rr) syncGraphView(it, rr);
      }, 120);
    }
  }

  function insertAfter(id, type) {
    var idx = findIndex(id);
    if (idx < 0) return;
    pushUndo();
    var item = newItem(type);
    state.items.splice(idx + 1, 0, item);
    var ownerIdx = ownerFolderIndex(idx + 1);
    if (ownerIdx >= 0 && state.items[ownerIdx].collapsed) {
      state.items[ownerIdx].collapsed = false;
    }
    scheduleSave();
    render();
    if (type === 'folder') {
      var rr = rows.get(item.id);
      if (rr) { state.focusId = item.id; rr.title.focus(); rr.title.select(); updateFocusClasses(); }
    } else {
      focusItem(item.id, type === 'expression' ? 'end' : 'start');
    }
  }

  function appendItem(type) {
    pushUndo();
    var item = newItem(type);
    state.items.push(item);
    scheduleSave();
    render();
    if (type === 'folder') {
      var rr = rows.get(item.id);
      if (rr) { state.focusId = item.id; rr.title.focus(); updateFocusClasses(); }
    } else {
      focusItem(item.id, type === 'expression' ? 'end' : 'start');
    }
  }

  function onDeleteOutOf(itemId, dir) {
    var item = findItem(itemId);
    if (!item) return;
    var empty = item.type === 'expression' && !item.latex;
    if (!empty) return; // non-empty line: Backspace/Delete at its ends does nothing
    removeItem(itemId, dir === L ? 'end' : 'start');
  }

  function removeNote(itemId) {
    removeItem(itemId, 'end');
  }

  function latexToPlainText(s) {
    return String(s || '')
      .replace(/\\left|\\right/g, '')
      .replace(/\\,|\\;|\\:|\\!/g, ' ')
      .replace(/\\cdot/g, '·')
      .replace(/\\times/g, '×')
      .replace(/\\div/g, '÷')
      .replace(/\\pi/g, 'π')
      .replace(/\\theta/g, 'θ')
      .replace(/\\alpha/g, 'α')
      .replace(/\\beta/g, 'β')
      .replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\^\{([^{}]*)\}/g, '^$1')
      .replace(/_\{([^{}]*)\}/g, '_$1')
      .replace(/[{}]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Change a line between standard math, note and LaTeX source. */
  function convertItemType(id, newType) {
    var item = findItem(id);
    if (!item || item.type === 'folder') return;
    if (item.type === newType) { focusItem(id, 'end'); return; }
    pushUndo();
    if (item.type === 'expression') {
      item.text = newType === 'latex' ? (item.latex || '') : latexToPlainText(item.latex || '');
    } else if (newType === 'expression') {
      item.latex = item.text || '';
    }
    item.result = null;
    item.graph = null;
    item.type = newType;
    var r = rows.get(id);
    if (r) { r.row.remove(); rows.delete(id); }
    state.focusId = id;
    state.selectedId = id;
    closeMenu();
    scheduleSave();
    render();
    focusItem(id, 'end');
  }

  function convertFocused(newType) {
    var id = focusedItemId();
    if (id) convertItemType(id, newType);
  }

  function removeItem(id, focusWhere) {
    var idx = findIndex(id);
    if (idx < 0) return;
    pushUndo();
    state.items.splice(idx, 1);
    if (state.items.length === 0) state.items.push(newItem('expression'));
    var targetIdx = focusWhere === 'start' ? Math.min(idx, state.items.length - 1) : Math.max(idx - 1, 0);
    var target = state.items[targetIdx];
    state.focusId = target.id;
    scheduleSave();
    render();
    focusItem(target.id, focusWhere);
  }

  function moveBlock(id, dir) {
    var idx = findIndex(id);
    if (idx < 0) return false;
    var item = state.items[idx];

    if (item.type === 'folder') {
      var range = blockRange(idx);
      if (dir < 0) {
        if (idx === 0) return false;
        var prevIdx = idx - 1;
        if (state.items[prevIdx].type === 'folder') {
          var prevRange = blockRange(prevIdx);
          var before = state.items.slice(prevRange[0], idx);
          var block = state.items.slice(idx, range[1]);
          state.items.splice(prevRange[0], range[1] - prevRange[0], ...block, ...before);
        } else {
          // previous item is inside an earlier folder: step over it
          var blk = state.items.splice(idx, range[1] - idx);
          state.items.splice(prevIdx, 0, ...blk);
        }
      } else {
        if (range[1] >= state.items.length) return false;
        var nextIdx = range[1];
        var nextRange = blockRange(nextIdx);
        var a = state.items.slice(idx, range[1]);
        var b = state.items.slice(nextIdx, nextRange[1]);
        state.items.splice(idx, nextRange[1] - idx, ...b, ...a);
      }
    } else {
      var j = idx + dir;
      if (j < 0 || j >= state.items.length) return false;
      if (state.items[j].type === 'folder') return false; // not across a folder header
      var tmp = state.items[j];
      state.items[j] = state.items[idx];
      state.items[idx] = tmp;
    }
    state.reorder && (state.reorder.moved = true);
    scheduleSave();
    render();
    return true;
  }

  function copyItemDeep(item) {
    var c = cloneItems([item])[0];
    c.id = uid();
    return c;
  }

  function duplicateItem(id) {
    var idx = findIndex(id);
    if (idx < 0) return;
    pushUndo();
    var range = blockRange(idx);
    var copies = state.items.slice(idx, range[1]).map(copyItemDeep);
    state.items.splice(range[1], 0, ...copies);
    scheduleSave();
    render();
    focusItem(copies[0].id, 'end');
  }

  function duplicateFocused() {
    var id = focusedItemId();
    if (id) duplicateItem(id);
  }

  function deleteItem(id) {
    var idx = findIndex(id);
    if (idx < 0) return;
    var range = blockRange(idx);
    pushUndo();
    state.items.splice(idx, range[1] - idx);
    var targetIdx;
    if (state.items.length === 0) {
      var blank = newItem('expression');
      state.items.push(blank);
      targetIdx = 0;
    } else {
      targetIdx = Math.min(idx, state.items.length - 1);
      var guard = 0;
      while (targetIdx > 0 && isHidden(targetIdx) && guard++ < state.items.length) targetIdx--;
    }
    var target = state.items[targetIdx];
    state.focusId = target.id;
    scheduleSave();
    render();
    focusItem(target.id, 'end');
  }

  function deleteFocused() {
    var id = focusedItemId();
    if (id) deleteItem(id);
  }

  function clearAll() {
    if (state.items.length === 1 && state.items[0].type === 'expression' && !state.items[0].latex) return;
    pushUndo();
    var blank = newItem('expression');
    state.items = [blank];
    state.focusId = blank.id;
    scheduleSave();
    render();
    focusItem(blank.id, 'end');
  }

  function toggleFolder(expandAll, collapse) {
    var any = state.items.some(function (it) { return it.type === 'folder'; });
    if (!any) return;
    if (expandAll) {
      pushUndo();
      state.items.forEach(function (it) { if (it.type === 'folder') it.collapsed = collapse; });
    } else {
      var id = focusedItemId();
      var idx = id ? findIndex(id) : -1;
      if (idx < 0) return;
      var fIdx = state.items[idx].type === 'folder' ? idx : ownerFolderIndex(idx);
      if (fIdx < 0) return;
      pushUndo();
      state.items[fIdx].collapsed = collapse;
      id = state.items[fIdx].id;
    }
    scheduleSave();
    render();
    var fid = focusedItemId();
    if (fid) {
      var fi = findIndex(fid);
      if (fi >= 0 && isHidden(fi)) {
        var oi = ownerFolderIndex(fi);
        if (oi >= 0) focusItem(state.items[oi].id, 'end');
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Reorder mode (Alt+Shift+M, or Cmd+Shift+M on a Mac)
   * ------------------------------------------------------------------ */

  function startReorder() {
    var id = focusedItemId();
    if (!id) return;
    pushUndo();
    state.reorder = { id: id };
    document.body.classList.add('reordering');
    hintEl.textContent = 'Reorder: ↑ ↓ to move, Enter to place, Esc to cancel';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
    var r = rows.get(id);
    if (r) {
      r.row.classList.add('reordering');
      r.row.focus();
      r.row.scrollIntoView({ block: 'nearest' });
    }
  }

  function endReorder(commit) {
    var r = state.reorder;
    if (!r) return;
    state.reorder = null;
    document.body.classList.remove('reordering');
    hintEl.textContent = '';
    if (!commit) {
      var snap = undoStack.pop();
      if (snap) state.items = cloneItems(snap.items);
    }
    render();
    focusItem(r.id, 'end');
    scheduleSave();
  }

  function handleReorderKey(e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (moveBlock(state.reorder.id, e.key === 'ArrowUp' ? -1 : 1)) {
        var rr = rows.get(state.reorder.id);
        if (rr) rr.row.focus();
      }
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); endReorder(true); return; }
    if (e.key === 'Escape') { e.preventDefault(); endReorder(false); return; }
  }

  /* ------------------------------------------------------------------ *
   * Clipboard
   * ------------------------------------------------------------------ */

  /** Text a copy/cut on an expression line should put on the clipboard. */
  function latexForLineOrSelection(itemId, api) {
    var r = rows.get(itemId);
    if (!r) return '';
    var sel = null;
    try { sel = api.selection(); } catch (e) { sel = null; }
    if (sel && sel.startIndex !== sel.endIndex && sel.latex) {
      return { text: sel.latex.slice(sel.startIndex, sel.endIndex), partial: true };
    }
    return { text: api.latex(), partial: false };
  }

  function setClipboard(evt, text) {
    evt.clipboardData.setData('text/plain', text);
    evt.clipboardData.setData('application/x-latex', text);
  }

  function onCopyOrCut(evt, itemId, isCut) {
    if (!evt || !evt.clipboardData) return false;
    var r = rows.get(itemId);
    if (!r || !r.mf) return false;
    var got = latexForLineOrSelection(itemId, r.mf);
    if (!got.text) return false;
    // With a selection, MathQuill copies or cuts the selection itself.
    if (got.partial) return false;
    setClipboard(evt, got.text);
    evt.preventDefault();
    if (isCut) {
      // cut whole line: clear it
      var item = findItem(itemId);
      if (!item) return true;
      pushUndo();
      r.suppress = true;
      try { r.mf.latex(''); } finally { r.suppress = false; }
      item.latex = '';
      scheduleSave();
    }
    return true;
  }

  function copyPlainText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    } else {
      legacyCopy(text);
    }
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  /* ------------------------------------------------------------------ *
   * Options menu (Ctrl+Shift+O)
   * ------------------------------------------------------------------ */

  function closeMenu() {
    rows.forEach(function (r) { r.row.classList.remove('menu-open'); });
    state.menuFor = null;
    if (menuEl.hidden) return;
    menuEl.hidden = true;
    menuEl.textContent = '';
  }

  function openMenuFor(id, anchorEl) {
    var r = rows.get(id);
    var item = findItem(id);
    if (!r || !item) return;
    if (!menuEl.hidden) closeMenu();
    state.menuFor = id;
    r.row.classList.add('menu-open');
    menuEl.textContent = '';

    function add(label, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'menu-item';
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      b.addEventListener('click', function () { closeMenu(); fn(); });
      menuEl.appendChild(b);
    }

    if (item.type === 'expression') {
      add('Evaluate', function () { evaluateItem(id); });
      add(item.graph ? 'Hide graph' : 'Show graph', function () { toggleGraph(id); });
    }
    if (item.type !== 'folder') {
      if (item.type !== 'expression') add('Turn into standard line', function () { convertItemType(id, 'expression'); });
      if (item.type !== 'note') add('Turn into note', function () { convertItemType(id, 'note'); });
      if (item.type !== 'latex') add('Turn into LaTeX line', function () { convertItemType(id, 'latex'); });
    }
    if (item.type === 'folder') {
      add(item.collapsed ? 'Expand folder' : 'Collapse folder', function () {
        var it = findItem(id);
        if (!it) return;
        pushUndo();
        it.collapsed = !it.collapsed;
        scheduleSave();
        render();
        if (it.collapsed && focusedItemId() !== id) focusItem(id, 'end');
      });
    }
    add('Duplicate', function () { duplicateItem(id); });
    add('Delete', function () { deleteItem(id); });
    add('Add note below', function () { insertAfter(id, 'note'); });
    add('Add folder below', function () { insertAfter(id, 'folder'); });
    add('Move up', function () { if (moveBlock(id, -1)) focusItem(id, 'end'); });
    add('Move down', function () { if (moveBlock(id, 1)) focusItem(id, 'end'); });
    add('Copy LaTeX', function () {
      var it = findItem(id);
      if (!it) return;
      if (it.type === 'expression') { copyPlainText(it.latex || ''); focusItem(id, 'end'); }
      else if (it.type === 'note' || it.type === 'latex') { copyPlainText(it.text || ''); focusItem(id, 'end'); }
      else { copyPlainText(it.title || ''); }
    });

    var anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : r.row.getBoundingClientRect();
    menuEl.hidden = false;
    var mw = menuEl.offsetWidth || 190;
    var mh = menuEl.offsetHeight || 300;
    var left;
    if (anchorEl) {
      left = anchorRect.right + 4;
      if (left + mw > window.innerWidth - 8) left = anchorRect.left - mw - 4;
    } else {
      left = anchorRect.right + 8;
      if (left + mw > window.innerWidth - 8) left = window.innerWidth - mw - 8;
    }
    left = Math.max(8, left);
    var top = Math.min(window.innerHeight - mh - 8, Math.max(8, anchorRect.top));
    menuEl.style.left = left + 'px';
    menuEl.style.top = top + 'px';
  }

  function openMenu() {
    var id = focusedItemId();
    if (id) openMenuFor(id, null);
  }

  /* ------------------------------------------------------------------ *
   * Export / import
   * ------------------------------------------------------------------ */

  var ioMode = 'export';
  var ioFormat = 'latex';

  function exportItemsLatex() {
    return state.items.map(function (item) {
      if (item.type === 'expression') return (item.latex || '').trim();
      if (item.type === 'latex') return (item.text || '').trim();
      if (item.type === 'note') return '\\text{' + (item.text || '') + '}';
      return '\\text{\\textbf{' + (item.title || '') + '}}';
    }).filter(function (s) { return s; }).join('\\newline\n');
  }

  function exportItemsJson() {
    return JSON.stringify({
      format: 'mathpad', version: 1, items: cloneItems(state.items)
    }, null, 2);
  }

  function parseImportLatex(text) {
    var parts = String(text || '').split(/\\newline/g);
    var out = [];
    parts.forEach(function (part) {
      var s = part.trim();
      if (!s) return;
      var folder = s.match(/^\\text\{\\textbf\{([\s\S]*)\}\}$/);
      if (folder) { out.push({ type: 'folder', title: folder[1] }); return; }
      var note = s.match(/^\\text\{([\s\S]*)\}$/);
      if (note) { out.push({ type: 'note', text: note[1] }); return; }
      out.push({ type: 'expression', latex: s });
    });
    return out;
  }

  function importAnyText(text) {
    var trimmed = String(text || '').trim();
    if (!trimmed) return { ok: false, message: 'Paste LaTeX or JSON first, or choose a file.' };
    var raw;
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
      var data;
      try { data = JSON.parse(trimmed); } catch (e) { return { ok: false, message: 'This JSON is not valid.' }; }
      raw = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
      if (!raw) return { ok: false, message: 'JSON must be a list of lines or an object with an items list.' };
    } else {
      raw = parseImportLatex(trimmed);
    }
    if (!raw.length) return { ok: false, message: 'No lines found in this text.' };
    var items = normalizeItems(raw);
    if (!items.length) return { ok: false, message: 'No usable lines found in this text.' };
    pushUndo();
    closeMenu();
    state.items = items;
    state.reorder = null;
    document.body.classList.remove('reordering');
    hintEl.textContent = '';
    rows.forEach(function (r) { r.row.remove(); });
    rows.clear();
    state.focusId = items[0].id;
    state.selectedId = items[0].id;
    scheduleSave();
    render();
    focusItem(items[0].id, 'end');
    return { ok: true };
  }

  function downloadText(filename, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setIoHelp('Downloaded ' + filename + '.', false);
  }

  function setIoHelp(message, isError) {
    ioHelpEl.textContent = message;
    ioHelpEl.classList.toggle('io-error', !!isError);
  }

  function addIoBtn(label, cls, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'io-btn' + (cls ? ' ' + cls : '');
    b.textContent = label;
    b.addEventListener('click', fn);
    ioActionsEl.appendChild(b);
    return b;
  }

  function buildIo() {
    ioActionsEl.textContent = '';
    ioHelpEl.classList.remove('io-error');
    if (ioMode === 'export') {
      ioTitleEl.textContent = 'Export';
      ioTextEl.readOnly = true;
      ioTextEl.placeholder = '';
      ioTextEl.value = ioFormat === 'json' ? exportItemsJson() : exportItemsLatex();
      setIoHelp('Every line is separated by \\newline. LaTeX exports line source; JSON keeps line types, folders, results and graphs.', false);
      addIoBtn('LaTeX', ioFormat === 'latex' ? 'active' : '', function () { ioFormat = 'latex'; buildIo(); });
      addIoBtn('JSON', ioFormat === 'json' ? 'active' : '', function () { ioFormat = 'json'; buildIo(); });
      addIoBtn('Copy', '', function () {
        copyPlainText(ioTextEl.value);
        setIoHelp('Copied to the clipboard.', false);
      });
      addIoBtn('Download ' + (ioFormat === 'json' ? '.json' : '.tex'), 'primary', function () {
        downloadText(ioFormat === 'json' ? 'mathpad.json' : 'mathpad.tex', ioTextEl.value);
      });
    } else {
      ioTitleEl.textContent = 'Import';
      ioTextEl.readOnly = false;
      ioTextEl.placeholder = 'a^2+b^2=c^2 \\newline a^2=c^2-b^2';
      ioTextEl.value = '';
      setIoHelp('Paste LaTeX lines separated by \\newline, or paste a Mathpad JSON export. You can also choose a file.', false);
      addIoBtn('Choose file', '', function () { ioFileEl.click(); });
      var spacer = document.createElement('span');
      spacer.className = 'io-spacer';
      ioActionsEl.appendChild(spacer);
      addIoBtn('Import', 'primary', function () {
        var res = importAnyText(ioTextEl.value);
        if (!res.ok) { setIoHelp(res.message, true); return; }
        closeIo();
      });
      ioTextEl.focus();
    }
  }

  function openIo(mode) {
    ioMode = mode;
    ioFormat = 'latex';
    ioFileEl.value = '';
    ioOverlayEl.hidden = false;
    buildIo();
    if (mode === 'export') ioTextEl.focus();
  }

  function closeIo() {
    ioOverlayEl.hidden = true;
    ioActionsEl.textContent = '';
    ioFileEl.value = '';
  }

  /* ------------------------------------------------------------------ *
   * Key handling
   * ------------------------------------------------------------------ */

  function isMod(e) { return e.ctrlKey || e.metaKey; }

  function onGlobalKeydown(e) {
    if (state.reorder) { handleReorderKey(e); return; }
    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var mod = isMod(e);

    if (key === 'Escape' && !ioOverlayEl.hidden) { e.preventDefault(); closeIo(); return; }
    if (!ioOverlayEl.hidden) return;
    if (key === 'Escape' && !menuEl.hidden) { e.preventDefault(); closeMenu(); return; }

    if (mod && !e.altKey && key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      duplicateFocused();
      return;
    }
    if (mod && !e.altKey && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && !e.altKey && !e.shiftKey && key === 'y') { e.preventDefault(); redo(); return; }
    if (mod && !e.altKey && !e.shiftKey && key === 'l') { e.preventDefault(); convertFocused('latex'); return; }
    if (mod && !e.altKey && !e.shiftKey && (key === 'n' || key === 'm')) { e.preventDefault(); convertFocused('note'); return; }
    if (mod && !e.altKey && !e.shiftKey && key === 's') { e.preventDefault(); convertFocused('expression'); return; }
    if (mod && !e.altKey && !e.shiftKey && key === 'd') {
      e.preventDefault();
      e.stopPropagation();
      duplicateFocused();
      return;
    }
    if (mod && e.shiftKey && !e.altKey && key === 'c') { e.preventDefault(); duplicateFocused(); return; }
    if (mod && e.shiftKey && !e.altKey && key === 'd') { e.preventDefault(); deleteFocused(); return; }
    if (mod && e.shiftKey && !e.altKey && key === 'l') { e.preventDefault(); clearAll(); return; }
    if (mod && e.shiftKey && !e.altKey && key === 'o') { e.preventDefault(); openMenu(); return; }
    if (mod && e.altKey && !e.shiftKey && key === 'x') { e.preventDefault(); appendItem('expression'); return; }
    if (mod && e.altKey && !e.shiftKey && key === 'o') { e.preventDefault(); appendItem('note'); return; }
    if (mod && e.altKey && !e.shiftKey && key === 'f') { e.preventDefault(); appendItem('folder'); return; }
    if (mod && e.altKey && !e.shiftKey && key === 'e') {
      e.preventDefault();
      var fid = state.focusId && findItem(state.focusId) ? state.focusId : state.items[0].id;
      focusItem(fid, 'end');
      return;
    }
    if (e.shiftKey && key === 'm' && (e.altKey || e.metaKey)) { e.preventDefault(); startReorder(); return; }
    if (e.shiftKey && e.altKey && !mod && key === 'ArrowUp') { e.preventDefault(); toggleFolder(true, true); return; }
    if (e.shiftKey && e.altKey && !mod && key === 'ArrowDown') { e.preventDefault(); toggleFolder(true, false); return; }
    if (!e.shiftKey && e.altKey && !mod && key === 'ArrowUp') { e.preventDefault(); toggleFolder(false, true); return; }
    if (!e.shiftKey && e.altKey && !mod && key === 'ArrowDown') { e.preventDefault(); toggleFolder(false, false); return; }
    if (!mod && !e.altKey && key === 'PageUp') { e.preventDefault(); stepItem(-1); return; }
    if (!mod && !e.altKey && key === 'PageDown') { e.preventDefault(); stepItem(1); return; }
  }

  function stepItem(dir) {
    var id = focusedItemId();
    if (!id) {
      id = state.items[0].id;
      focusItem(id, dir > 0 ? 'start' : 'end');
      return;
    }
    moveFocus(id, dir, 'end');
  }

  function onListKeydown(e) {
    if (state.reorder) return;
    if (e.key === 'Tab' && !e.defaultPrevented) {
      var id = focusedItemId();
      if (!id) return;
      e.preventDefault();
      moveFocus(id, e.shiftKey ? -1 : 1, 'end');
    }
  }

  function onListFocusIn(e) {
    var row = e.target && e.target.closest ? e.target.closest('.item') : null;
    if (row && listEl.contains(row)) {
      state.focusId = row.dataset.id;
      state.selectedId = row.dataset.id;
      updateFocusClasses();
    }
  }

  /* ------------------------------------------------------------------ *
   * Wiring and start-up
   * ------------------------------------------------------------------ */

  listEl.addEventListener('keydown', onListKeydown);
  listEl.addEventListener('focusin', onListFocusIn);
  document.addEventListener('pointerdown', function () { document.body.classList.remove('keyboard-nav'); }, true);
  document.addEventListener('keydown', function () { document.body.classList.add('keyboard-nav'); }, true);
  document.addEventListener('keydown', onGlobalKeydown, true);

  document.getElementById('import-btn').addEventListener('click', function () { openIo('import'); });
  document.getElementById('export-btn').addEventListener('click', function () { openIo('export'); });
  document.getElementById('clear-btn').addEventListener('click', function () { clearAll(); });
  ioCloseEl.addEventListener('click', closeIo);
  ioOverlayEl.addEventListener('mousedown', function (e) { if (e.target === ioOverlayEl) closeIo(); });
  ioFileEl.addEventListener('change', function () {
    var file = ioFileEl.files && ioFileEl.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      ioTextEl.value = String(reader.result || '');
      setIoHelp('Loaded ' + file.name + '. Click Import to add these lines.', false);
    };
    reader.onerror = function () { setIoHelp('Cannot read this file.', true); };
    reader.readAsText(file);
  });
  document.addEventListener('mousedown', function (e) {
    if (!menuEl.hidden && !menuEl.contains(e.target)) closeMenu();
  });
  document.addEventListener('mousedown', function (e) {
    var row = e.target && e.target.closest ? e.target.closest('.item') : null;
    if (row && listEl.contains(row) && state.selectedId !== row.dataset.id) {
      state.selectedId = row.dataset.id;
      updateFocusClasses();
    }
  });
  window.addEventListener('beforeunload', function () { if (saveTimer) saveNow(); });
  window.addEventListener('blur', function () { if (saveTimer) saveNow(); });

  if (emptyCtaEl) {
    emptyCtaEl.addEventListener('click', function () {
      var target = null;
      for (var i = 0; i < state.items.length; i++) {
        if (state.items[i].type === 'expression') { target = state.items[i]; break; }
      }
      if (!target) {
        pushUndo();
        target = newItem('expression');
        state.items.unshift(target);
        scheduleSave();
        render();
      }
      focusItem(target.id, 'end');
    });
  }

  function start() {
    if (!load()) {
      state.items = [newItem('expression')];
      state.focusId = state.items[0].id;
    }
    render();
    var first = state.items[0];
    if (first && first.type === 'expression') focusItem(first.id, 'end');
  }

  start();
})();
