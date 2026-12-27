/*
 * Mathpad graph panel: a small canvas plot for one y = f(x) line.
 *
 * Draws a grid, axes, tick labels and the curve. The app owns the view
 * (xMin, xMax, yMin, yMax) and saves it with the item.
 */
(function (root) {
  'use strict';

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function validView(v) {
    return !!v && isFiniteNumber(v.xMin) && isFiniteNumber(v.xMax) &&
      isFiniteNumber(v.yMin) && isFiniteNumber(v.yMax) &&
      v.xMax > v.xMin && v.yMax > v.yMin;
  }

  function defaultView(width, height) {
    var w = width > 0 ? width : 700;
    var h = height > 0 ? height : 280;
    var halfY = 10 * h / w;
    return { xMin: -10, xMax: 10, yMin: -halfY, yMax: halfY };
  }

  function niceStep(range, pixels, targetPx) {
    var raw = range * targetPx / Math.max(1, pixels);
    var pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var f = raw / pow;
    var nice = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
    return nice * pow;
  }

  function tickText(v, step) {
    if (Math.abs(v) < step * 1e-9) return '0';
    var abs = Math.abs(v);
    if (abs >= 1e6 || abs < 1e-4) {
      return v.toExponential(1).replace('e+', 'e');
    }
    var decimals = Math.max(0, Math.min(8, Math.ceil(-Math.log(step) / Math.LN10)));
    if (step >= 1) decimals = 0;
    var s = v.toFixed(decimals);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  function zoomAt(view, width, height, px, py, factor) {
    if (!validView(view) || !(width > 0) || !(height > 0)) return view;
    var x = view.xMin + (px / width) * (view.xMax - view.xMin);
    var y = view.yMax - (py / height) * (view.yMax - view.yMin);
    return {
      xMin: x + (view.xMin - x) * factor,
      xMax: x + (view.xMax - x) * factor,
      yMin: y + (view.yMin - y) * factor,
      yMax: y + (view.yMax - y) * factor
    };
  }

  function panBy(view, width, height, dx, dy) {
    if (!validView(view) || !(width > 0) || !(height > 0)) return view;
    var dxw = dx / width * (view.xMax - view.xMin);
    var dyw = dy / height * (view.yMax - view.yMin);
    return {
      xMin: view.xMin - dxw,
      xMax: view.xMax - dxw,
      yMin: view.yMin + dyw,
      yMax: view.yMax + dyw
    };
  }

  function draw(canvas, fn, view) {
    if (!canvas) return;
    var cssW = canvas.clientWidth;
    var cssH = canvas.clientHeight;
    if (!cssW || !cssH) return;
    var dpr = root.devicePixelRatio || 1;
    var fullW = Math.max(1, Math.round(cssW * dpr));
    var fullH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== fullW) canvas.width = fullW;
    if (canvas.height !== fullH) canvas.height = fullH;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#fcf9f2';
    ctx.fillRect(0, 0, cssW, cssH);

    if (!validView(view)) view = defaultView(cssW, cssH);
    var xMin = view.xMin, xMax = view.xMax, yMin = view.yMin, yMax = view.yMax;
    var xRange = xMax - xMin, yRange = yMax - yMin;
    function sx(x) { return (x - xMin) / xRange * cssW; }
    function sy(y) { return cssH - (y - yMin) / yRange * cssH; }

    var stepX = niceStep(xRange, cssW, 72);
    var stepY = niceStep(yRange, cssH, 52);

    // Grid lines.
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#e9e1d3';
    ctx.beginPath();
    var i, x, y;
    for (i = Math.ceil(xMin / stepX); i * stepX <= xMax + stepX * 1e-9; i++) {
      x = i * stepX;
      if (Math.abs(x) < stepX * 1e-9) continue;
      var px = Math.round(sx(x)) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, cssH);
    }
    for (i = Math.ceil(yMin / stepY); i * stepY <= yMax + stepY * 1e-9; i++) {
      y = i * stepY;
      if (Math.abs(y) < stepY * 1e-9) continue;
      var py = Math.round(sy(y)) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(cssW, py);
    }
    ctx.stroke();

    // Axes.
    ctx.strokeStyle = '#b9ad9c';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    if (yMin <= 0 && yMax >= 0) {
      var ay = Math.round(sy(0)) + 0.5;
      ctx.moveTo(0, ay);
      ctx.lineTo(cssW, ay);
    }
    if (xMin <= 0 && xMax >= 0) {
      var ax = Math.round(sx(0)) + 0.5;
      ctx.moveTo(ax, 0);
      ctx.lineTo(ax, cssH);
    }
    ctx.stroke();

    // Tick labels.
    ctx.fillStyle = '#7c7163';
    ctx.font = '11px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var labelY = (yMin <= 0 && yMax >= 0) ? Math.min(cssH - 14, sy(0) + 4) : cssH - 14;
    for (i = Math.ceil(xMin / stepX); i * stepX <= xMax + stepX * 1e-9; i++) {
      x = i * stepX;
      if (Math.abs(x) < stepX * 1e-9) continue;
      var lx = sx(x);
      if (lx < 12 || lx > cssW - 12) continue;
      ctx.fillText(tickText(x, stepX), lx, labelY);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var labelX = (xMin <= 0 && xMax >= 0) ? Math.max(26, sx(0) - 4) : cssW - 4;
    for (i = Math.ceil(yMin / stepY); i * stepY <= yMax + stepY * 1e-9; i++) {
      y = i * stepY;
      if (Math.abs(y) < stepY * 1e-9) continue;
      var ly = sy(y);
      if (ly < 8 || ly > cssH - 8) continue;
      ctx.fillText(tickText(y, stepY), labelX, ly);
    }

    // Curve.
    if (typeof fn === 'function') {
      var samples = Math.max(320, Math.min(1400, Math.floor(cssW * 2)));
      var pad = yRange * 4;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, cssW, cssH);
      ctx.clip();
      ctx.strokeStyle = '#2f6fde';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      var started = false;
      var prevY = null;
      for (var s = 0; s <= samples; s++) {
        var cx = xMin + xRange * s / samples;
        var cy;
        try { cy = fn(cx); } catch (e) { cy = NaN; }
        if (!isFiniteNumber(cy) || cy < yMin - pad || cy > yMax + pad) {
          started = false;
          prevY = null;
          continue;
        }
        if (prevY !== null && Math.abs(cy - prevY) > yRange * 3) {
          started = false;
        }
        var cpx = sx(cx);
        var cpy = sy(cy);
        if (!started) {
          ctx.moveTo(cpx, cpy);
          started = true;
        } else {
          ctx.lineTo(cpx, cpy);
        }
        prevY = cy;
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  root.MathpadGraph = {
    draw: draw,
    defaultView: defaultView,
    zoomAt: zoomAt,
    panBy: panBy,
    validView: validView
  };
})(typeof window !== 'undefined' ? window : globalThis);
