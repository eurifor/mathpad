/*
 * Mathpad math engine.
 *
 * Turns MathQuill LaTeX into Nerdamer input, evaluates expressions on
 * request, and supplies numeric functions for the graph panel.
 *
 * Nerdamer (Apache 2.0) is inlined before this file by build.mjs.
 */
(function (root) {
  'use strict';

  var nerdamer = root.nerdamer;
  if (!nerdamer) throw new Error('Mathpad math engine: Nerdamer is missing');
  var NUM = root.MathpadNum;
  if (!NUM) throw new Error('Mathpad math engine: numeric layer is missing');

  try {
    nerdamer.setConsoleWarnings(false);
    nerdamer.setWarningHandler(function () {});
  } catch (e) { /* older builds */ }

  /* ------------------------------------------------------------------ *
   * Numeric helpers
   * ------------------------------------------------------------------ */

  function gammaReal(x) {
    if (x !== x || x === Infinity) return x === Infinity ? Infinity : NaN;
    if (x <= 0 && Math.abs(x - Math.round(x)) < 1e-14) return NaN;
    if (x < 0.5) {
      return Math.PI / (Math.sin(Math.PI * x) * gammaReal(1 - x));
    }
    var g = 7;
    var c = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    x -= 1;
    var a = c[0];
    for (var i = 1; i < c.length; i++) a += c[i] / (x + i);
    var t = x + g + 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
  }

  function digammaReal(x) {
    if (x !== x || x === Infinity) return x === Infinity ? Infinity : NaN;
    if (x <= 0 && Math.abs(x - Math.round(x)) < 1e-14) return NaN;
    var result = 0;
    if (x < 0) {
      return digammaReal(1 - x) - Math.PI / Math.tan(Math.PI * x);
    }
    while (x < 10) {
      result -= 1 / x;
      x += 1;
    }
    var inv = 1 / x;
    var inv2 = inv * inv;
    result += Math.log(x) - 0.5 * inv;
    result -= inv2 * (1 / 12 - inv2 * (1 / 120 - inv2 * (1 / 252 - inv2 * (1 / 240 - inv2 * (1 / 132 - inv2 * (691 / 32760 - inv2 * (1 / 12)))))));
    return result;
  }

  function polygammaReal(m, x) {
    if (m !== Math.round(m) || m < 0) return NaN;
    if (m === 0) return digammaReal(x);
    if (x <= 0) return NaN;
    var fact = 1;
    for (var i = 2; i <= m; i++) fact *= i;
    var sign = (m % 2 === 0) ? 1 : -1;
    var sum = 0;
    var y = x;
    while (y < 10) {
      sum += 1 / Math.pow(y, m + 1);
      y += 1;
    }
    // Tail: Sum_{k=0..inf} 1/(y+k)^(m+1) by Euler-Maclaurin.
    var tail = Math.pow(y, -m) / m + 0.5 * Math.pow(y, -(m + 1));
    var B = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510];
    var fact2 = 1;
    var rising = 1;
    for (var r = 1; r <= 8; r++) {
      // rising(m+1, 2r-1) = (m+1)(m+2)...(m+2r-1)
      if (r === 1) {
        rising = m + 1;
        fact2 = 2;
      } else {
        rising *= (m + 2 * r - 2) * (m + 2 * r - 1);
        fact2 *= (2 * r - 1) * (2 * r);
      }
      tail += (B[r - 1] / fact2) * rising * Math.pow(y, -(m + 2 * r));
    }
    // psi^(m)(y) = (-1)^(m+1) m! * tail
    var psiY = -sign * fact * tail; // (-1)^(m+1) = -(-1)^m = -sign
    // psi^(m)(x) = psi^(m)(x+N) - (-1)^m m! * sum
    return psiY - sign * fact * sum;
  }

  function zetaReal(s) {
    if (s !== s) return NaN;
    if (s === 1) return Infinity;
    if (s === 0) return -0.5;
    if (s < 0.5) {
      if (Number.isInteger(s) && s % 2 === 0) return 0;
      return Math.pow(2, s) * Math.pow(Math.PI, s - 1) *
        Math.sin(Math.PI * s / 2) * gammaReal(1 - s) * zetaReal(1 - s);
    }
    var N = 14;
    var sum = 0;
    for (var n = 1; n < N; n++) sum += Math.pow(n, -s);
    sum += Math.pow(N, 1 - s) / (s - 1) + 0.5 * Math.pow(N, -s);
    var B = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510];
    var fact = 1; // (2k)!
    var rising = 1; // s(s+1)...(s+2k-2)
    for (var k = 1; k <= 8; k++) {
      if (k === 1) {
        rising = s;
        fact = 2;
      } else {
        rising *= (s + 2 * k - 3) * (s + 2 * k - 2);
        fact *= (2 * k - 1) * (2 * k);
      }
      sum += (B[k - 1] / fact) * rising * Math.pow(N, -(s + 2 * k - 1));
    }
    return sum;
  }

  function log1m(z) {
    if (z < 1) return Math.log(1 - z);
    return NaN;
  }

  // Real Clausen Cl_2(theta) = -integral_0^theta ln|2 sin(t/2)| dt.
  function clausen2Real(theta) {
    if (theta !== theta) return NaN;
    var twoPi = 2 * Math.PI;
    theta = ((theta % twoPi) + twoPi) % twoPi;
    if (theta === 0 || theta === twoPi) return 0;
    if (theta > Math.PI) return -clausen2Real(twoPi - theta);
    return -tanhSinhFinite(function (t) {
      var v = 2 * Math.sin(t / 2);
      if (v === 0) return 0;
      return Math.log(Math.abs(v));
    }, 0, theta);
  }

  function clausenReal(s, theta) {
    s = Number(s);
    theta = Number(theta);
    if (s === 2) return clausen2Real(theta);
    if (s === 1) {
      var twoPi = 2 * Math.PI;
      theta = ((theta % twoPi) + twoPi) % twoPi;
      if (theta === 0) return 0;
      return (Math.PI - theta) / 2;
    }
    var sum = 0;
    for (var k = 1; k <= 2000; k++) {
      var term = Math.sin(k * theta) / Math.pow(k, s);
      sum += term;
      if (k > 20 && Math.abs(term) < 1e-14) break;
    }
    return sum;
  }

  function polylogReal(s, z) {
    s = Number(s);
    z = Number(z);
    if (s !== s || z !== z) return NaN;
    if (z === 0) return 0;
    if (s === 1) {
      if (z === 1) return Infinity;
      if (z < 1) return -Math.log(1 - z);
      return NaN;
    }
    if (z === 1) return s > 1 ? zetaReal(s) : Infinity;
    if (z === -1) {
      if (s === 1) return -Math.LN2;
      return -(1 - Math.pow(2, 1 - s)) * zetaReal(s);
    }
    if (z > 1) return NaN; // complex on the principal branch
    if (z < -1) {
      // Real identity for the dilogarithm: Li_2(-x) = -Li_2(-1/x) - pi^2/6 - (ln x)^2/2.
      if (s === 2) {
        var x = -z;
        return -polylogReal(2, -1 / x) - Math.PI * Math.PI / 6 - 0.5 * Math.log(x) * Math.log(x);
      }
      return NaN;
    }
    if (s === 0) return z / (1 - z);
    if (s > 0 && z > 0.9) {
      // Integral representation: Li_s(z) = z/Gamma(s) int_0^inf t^(s-1)/(e^t-z) dt
      var integral = tanhSinhInfinite(function (t) {
        var den = Math.exp(t) - z;
        if (den <= 0) return 0;
        return Math.pow(t, s - 1) / den;
      }, 0, Infinity);
      return z / gammaReal(s) * integral;
    }
    var sum = 0;
    var power = z;
    for (var k = 1; k <= 20000; k++) {
      var term = power / Math.pow(k, s);
      sum += term;
      if (Math.abs(term) < 1e-16 * (1 + Math.abs(sum))) break;
      power *= z;
    }
    return sum;
  }

  /* ------------------------------------------------------------------ *
   * Prime counting (Lehmer, exact for integers)
   * ------------------------------------------------------------------ */

  var PRIME_LIMIT = 1000000;
  var sievePrimes = null;
  var sievePi = null;

  function buildSieve() {
    if (sievePi) return;
    var limit = PRIME_LIMIT;
    var comp = new Uint8Array(limit + 1);
    var primes = [];
    var pi = new Int32Array(limit + 1);
    for (var i = 2; i <= limit; i++) {
      if (!comp[i]) {
        primes.push(i);
        if (i * i <= limit) {
          for (var j = i * i; j <= limit; j += i) comp[j] = 1;
        }
      }
      pi[i] = primes.length;
    }
    sievePrimes = primes;
    sievePi = pi;
  }

  var phiCache = {};
  function phi(x, s) {
    if (s === 0) return x;
    if (s === 1) return x - Math.floor(x / 2);
    if (s === 2) return x - Math.floor(x / 2) - Math.floor(x / 3) + Math.floor(x / 6);
    if (s < 100 && x < 100000) {
      var key = x * 100 + s;
      if (phiCache[key] !== undefined) return phiCache[key];
      var res = phi(x, s - 1) - phi(Math.floor(x / sievePrimes[s - 1]), s - 1);
      phiCache[key] = res;
      return res;
    }
    return phi(x, s - 1) - phi(Math.floor(x / sievePrimes[s - 1]), s - 1);
  }

  function lehmerPi(x) {
    if (x <= PRIME_LIMIT) return sievePi[x];
    var a = lehmerPi(Math.floor(Math.pow(x, 0.25)));
    var b = lehmerPi(Math.floor(Math.sqrt(x)));
    var c = lehmerPi(Math.floor(Math.cbrt(x)));
    var sum = phi(x, a) + ((b + a - 2) * (b - a + 1)) / 2;
    for (var i = a; i < b; i++) {
      var w = x / sievePrimes[i];
      sum -= lehmerPi(Math.floor(w));
      if (i < c) {
        var lim = lehmerPi(Math.floor(Math.sqrt(w)));
        for (var j = i; j < lim; j++) {
          sum -= lehmerPi(Math.floor(w / sievePrimes[j])) - j;
        }
      }
    }
    return sum;
  }

  function primePiReal(x) {
    if (x !== x) return NaN;
    if (x < 2) return 0;
    buildSieve();
    var n = Math.floor(x);
    if (n < PRIME_LIMIT) return sievePi[n];
    try { return lehmerPi(n); } catch (e) { return NaN; }
  }

  /* ------------------------------------------------------------------ *
   * Numeric integration (tanh-sinh quadrature)
   * ------------------------------------------------------------------ */

  function tanhSinhCore(g, a, b) {
    var mid = (a + b) / 2;
    var half = (b - a) / 2;
    var prev = null;
    for (var level = 0; level < 7; level++) {
      var h = 0.5 / Math.pow(2, level);
      var total = 0;
      var K = Math.ceil(3.3 / h);
      for (var k = -K; k <= K; k++) {
        var t = k * h;
        var u = (Math.PI / 2) * Math.sinh(t);
        if (u > 18 || u < -18) continue;
        var cu = Math.cosh(u);
        var denom = cu * cu;
        if (!isFinite(denom) || denom === 0) continue;
        var x = mid + half * Math.tanh(u);
        var w = half * ((Math.PI / 2) * Math.cosh(t)) / denom;
        var val;
        try { val = g(x); } catch (e) { val = NaN; }
        if (isFinite(val)) total += w * val;
      }
      total *= h;
      if (prev !== null) {
        if (Math.abs(total - prev) <= 1e-12 * Math.max(1, Math.abs(total))) return total;
      }
      prev = total;
    }
    return prev;
  }

  function tanhSinhFinite(f, a, b) {
    if (a === b) return 0;
    if (a > b) return -tanhSinhFinite(f, b, a);
    return tanhSinhCore(f, a, b);
  }

  function tanhSinhInfinite(f, a, b) {
    if (a === b) return 0;
    var res;
    if (a === -Infinity && b === Infinity) {
      res = tanhSinhFinite(function (u) {
        var d = 1 - u * u;
        if (d <= 0) return 0;
        var x = u / d;
        return f(x) * (1 + u * u) / (d * d);
      }, -0.999999999999, 0.999999999999);
      return res;
    }
    if (b === Infinity) {
      res = tanhSinhFinite(function (u) {
        if (u >= 1) return 0;
        var x = a + u / (1 - u);
        return f(x) / ((1 - u) * (1 - u));
      }, 0, 1);
      return res;
    }
    if (a === -Infinity) {
      res = tanhSinhFinite(function (u) {
        if (u >= 1) return 0;
        var x = b - u / (1 - u);
        return f(x) / ((1 - u) * (1 - u));
      }, 0, 1);
      return res;
    }
    return tanhSinhFinite(f, a, b);
  }

  /* ------------------------------------------------------------------ *
   * Nerdamer numeric functions
   * ------------------------------------------------------------------ */

  var numericFunctions = {
    zeta: function (s) { return zetaReal(Number(s)); },
    digamma: function (x) { return digammaReal(Number(x)); },
    polygamma: function (m, x) { return polygammaReal(Number(m), Number(x)); },
    Li: function (x) { return polylogReal(2, Number(x)); },
    polylog: function (s, z) { return polylogReal(Number(s), Number(z)); },
    Cl: function (x) { return clausen2Real(Number(x)); },
    clausen: function (s, x) { return clausenReal(Number(s), Number(x)); },
    primepi: function (x) { return primePiReal(Number(x)); }
  };

  try {
    nerdamer.connect(
      ['zeta', 'digamma', 'polygamma', 'Li', 'polylog', 'Cl', 'clausen', 'primepi'],
      numericFunctions
    );
  } catch (e) { /* connect exists in Nerdamer 2.x */ }

  /* ------------------------------------------------------------------ *
   * LaTeX -> Nerdamer conversion
   * ------------------------------------------------------------------ */

  function EngineError(message) {
    this.name = 'EngineError';
    this.message = message;
  }
  EngineError.prototype = Object.create(Error.prototype);

  function fail(msg) { throw new EngineError(msg); }

  var GREEK_LOWER = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε',
    varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
    pi: 'pi', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ',
    varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ',
    chi: 'χ', omega: 'ω'
  };

  var GREEK_UPPER = {
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ',
    Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
  };

  function functionCommand(name) {
    return Object.prototype.hasOwnProperty.call(FUNCTION_COMMANDS, name);
  }

  var FUNCTION_COMMANDS = {
    sin: 1, cos: 1, tan: 1, csc: 1, sec: 1, cot: 1,
    sinh: 1, cosh: 1, tanh: 1, csch: 1, sech: 1, coth: 1,
    arcsin: 1, arccos: 1, arctan: 1, arccsc: 1, arcsec: 1, arccot: 1,
    arcsinh: 1, arccosh: 1, arctanh: 1, arccsch: 1, arcsech: 1, arccoth: 1,
    arsinh: 1, arcosh: 1, artanh: 1, arcsch: 1, arsech: 1, arcoth: 1,
    asin: 1, acos: 1, atan: 1, acsc: 1, asec: 1, acot: 1,
    asinh: 1, acosh: 1, atanh: 1, acsch: 1, asech: 1, acoth: 1,
    ln: 1, log: 1, log10: 1, exp: 1, abs: 1, sign: 1, signum: 1,
    floor: 1, ceil: 1, round: 1, min: 1, max: 1, mod: 1,
    cbrt: 1, nthroot: 1, sqrt: 1,
    zeta: 1, Gamma: 1, Beta: 1, Pi: 1, digamma: 1, polygamma: 1, psi: 1,
    Li: 1, Cl: 1, primepi: 1, erf: 1, erfc: 1,
    arg: 1, conjugate: 1, conj: 1, realpart: 1, imagpart: 1, re: 1, im: 1,
    Re: 1, Im: 1
  };

  function normalizeFunctionName(name) {
    if (name === 'ln') return 'log';
    if (name === 'Re' || name === 're' || name === 'real' || name === 'realpart') return 'realpart';
    if (name === 'Im' || name === 'im' || name === 'imag' || name === 'imagpart') return 'imagpart';
    if (name === 'conj' || name === 'conjugate') return 'conjugate';
    if (name === 'arg') return 'arg';
    if (name === 'log') return 'log10';
    if (name === 'signum') return 'sign';
    if (name === 'arcsin' || name === 'asin') return 'asin';
    if (name === 'arccos' || name === 'acos') return 'acos';
    if (name === 'arctan' || name === 'atan') return 'atan';
    if (name === 'arccsc' || name === 'acsc') return 'acsc';
    if (name === 'arcsec' || name === 'asec') return 'asec';
    if (name === 'arccot' || name === 'acot') return 'acot';
    if (name === 'arcsinh' || name === 'arsinh' || name === 'asinh') return 'asinh';
    if (name === 'arccosh' || name === 'arcosh' || name === 'acosh') return 'acosh';
    if (name === 'arctanh' || name === 'artanh' || name === 'atanh') return 'atanh';
    if (name === 'arccsch' || name === 'arcsch' || name === 'acsch') return 'acsch';
    if (name === 'arcsech' || name === 'arsech' || name === 'asech') return 'asech';
    if (name === 'arccoth' || name === 'arcoth' || name === 'acoth') return 'acoth';
    return name;
  }

  function tokenize(latex) {
    var tokens = [];
    var i = 0;
    var n = latex.length;

    function skipSpace() {
      while (i < n && /\s/.test(latex[i])) i++;
    }

    while (i < n) {
      var c = latex[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '\\') {
        i++;
        if (i >= n) break;
        if (/[a-zA-Z]/.test(latex[i])) {
          var start = i;
          while (i < n && /[a-zA-Z]/.test(latex[i])) i++;
          var name = latex.slice(start, i);
          if (name === 'left' || name === 'right') {
            skipSpace();
            if (i < n) {
              var d = latex[i];
              if (d === '\\') {
                i++;
                d = latex[i];
                i++;
                if (d === '{' || d === '}') { tokens.push({ t: 'char', v: d === '{' ? '(' : ')' }); continue; }
                if (d === '|') { tokens.push({ t: 'char', v: '|' }); continue; }
              } else {
                i++;
                if (d === '.') continue;
                if (d === '(' || d === ')' || d === '[' || d === ']' || d === '|') {
                  tokens.push({ t: 'char', v: d });
                  continue;
                }
              }
            }
            continue;
          }
          if (name === 'operatorname') {
            skipSpace();
            if (latex[i] === '{') {
              var depth = 0, j = i, end = -1;
              while (j < n) {
                if (latex[j] === '{') depth++;
                else if (latex[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
                j++;
              }
              if (end > i) {
                var opname = latex.slice(i + 1, end).trim();
                i = end + 1;
                tokens.push({ t: 'func', v: opname });
                continue;
              }
            }
            continue;
          }
          if (name === 'text' || name === 'mathrm' || name === 'textbf' || name === 'textnormal') {
            // Treat simple text/roman words as omitted; mathrm{log} is a function name.
            skipSpace();
            if (latex[i] === '{') {
              var depth2 = 0, j2 = i, end2 = -1;
              while (j2 < n) {
                if (latex[j2] === '{') depth2++;
                else if (latex[j2] === '}') { depth2--; if (depth2 === 0) { end2 = j2; break; } }
                j2++;
              }
              if (end2 > i) {
                var word = latex.slice(i + 1, end2).trim();
                i = end2 + 1;
                if (name === 'mathrm' || name === 'textnormal') {
                  if (/^[a-zA-Z]+$/.test(word)) {
                    tokens.push({ t: 'func', v: word });
                  } else {
                    // MathQuill exports known names as \mathrm{\operatorname{erf}}.
                    var innerTokens = tokenize(word);
                    if (innerTokens.length === 1 && innerTokens[0].t === 'func') {
                      tokens.push(innerTokens[0]);
                    } else {
                      tokens.push({ t: 'num', v: '0' });
                    }
                  }
                } else {
                  tokens.push({ t: 'num', v: '0' });
                }
                continue;
              }
            }
            continue;
          }
          if (name === 'cdot' || name === 'times') { tokens.push({ t: 'op', v: '*' }); continue; }
          if (name === 'div') { tokens.push({ t: 'op', v: '/' }); continue; }
          if (name === 'le' || name === 'leq') { tokens.push({ t: 'op', v: '<=' }); continue; }
          if (name === 'ge' || name === 'geq') { tokens.push({ t: 'op', v: '>=' }); continue; }
          if (name === 'ne' || name === 'neq') { tokens.push({ t: 'op', v: '!=' }); continue; }
          if (name === 'lt') { tokens.push({ t: 'op', v: '<' }); continue; }
          if (name === 'gt') { tokens.push({ t: 'op', v: '>' }); continue; }
          if (name === 'left' || name === 'right') { continue; }
          tokens.push({ t: 'cmd', v: name });
          continue;
        }
        // single-character commands
        var sym = latex[i];
        i++;
        if (sym === '%') { tokens.push({ t: 'cmd', v: '%' }); continue; }
        if (sym === '{' || sym === '}' || sym === '|') { tokens.push({ t: 'char', v: sym }); continue; }
        if (sym === ',' || sym === ';' || sym === '!' || sym === ' ') continue;
        if (sym === '\\') { tokens.push({ t: 'char', v: '\\' }); continue; }
        tokens.push({ t: 'char', v: sym });
        continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && i + 1 < n && /[0-9]/.test(latex[i + 1]))) {
        var j = i;
        while (j < n && /[0-9]/.test(latex[j])) j++;
        if (latex[j] === '.') {
          j++;
          while (j < n && /[0-9]/.test(latex[j])) j++;
        }
        tokens.push({ t: 'num', v: latex.slice(i, j) });
        i = j;
        continue;
      }
      if (/[a-zA-Z]/.test(c)) { tokens.push({ t: 'letter', v: c }); i++; continue; }
      if (c === '*') { tokens.push({ t: 'op', v: '*' }); i++; continue; }
      if (c === '−') { tokens.push({ t: 'char', v: '-' }); i++; continue; }
      if (c === '·' || c === '×') { tokens.push({ t: 'op', v: '*' }); i++; continue; }
      if (c === '÷') { tokens.push({ t: 'op', v: '/' }); i++; continue; }
      if (c === '≤') { tokens.push({ t: 'op', v: '<=' }); i++; continue; }
      if (c === '≥') { tokens.push({ t: 'op', v: '>=' }); i++; continue; }
      if (c === '≠') { tokens.push({ t: 'op', v: '!=' }); i++; continue; }
      tokens.push({ t: 'char', v: c });
      i++;
    }
    return tokens;
  }

  function isChar(tok, v) { return tok && tok.t === 'char' && tok.v === v; }
  function isOp(tok, v) { return tok && tok.t === 'op' && tok.v === v; }

  var OPENERS = { '(': ')', '[': ']' };

  function startsPrimary(tok) {
    if (!tok) return false;
    if (tok.t === 'num' || tok.t === 'letter' || tok.t === 'func') return true;
    if (tok.t === 'cmd') return !/^(cdot|times|div|le|leq|ge|geq|ne|neq|lt|gt|in|notin)$/.test(tok.v);
    if (tok.t === 'char') return tok.v === '(' || tok.v === '[' || tok.v === '{' || tok.v === '|';
    return false;
  }

  function Parser(tokens, opts) {
    this.tokens = tokens;
    this.i = 0;
    this.opts = opts || {};
  }

  Parser.prototype.peek = function (offset) {
    return this.tokens[this.i + (offset || 0)];
  };
  Parser.prototype.next = function () {
    return this.tokens[this.i++];
  };
  Parser.prototype.isStop = function (tok, stops) {
    if (!tok) return true;
    if (!stops) return false;
    if (tok.t === 'char' && stops[tok.v]) return true;
    if (tok.t === 'op' && stops[tok.v]) return true;
    return false;
  };

  Parser.prototype.parseExpression = function (stops) {
    return this.parseAdd(stops || {});
  };

  Parser.prototype.parseAdd = function (stops) {
    var left = this.parseMul(stops);
    for (;;) {
      var tok = this.peek();
      if (this.isStop(tok, stops)) break;
      if ((tok.t === 'char' || tok.t === 'op') && (tok.v === '+' || tok.v === '-')) {
        this.next();
        var right = this.parseMul(stops);
        left = '(' + left + tok.v + right + ')';
        continue;
      }
      if (tok.t === 'op' && (tok.v === '=' || tok.v === '<=' || tok.v === '>=' || tok.v === '!=' || tok.v === '<' || tok.v === '>')) {
        break;
      }
      break;
    }
    return left;
  };

  Parser.prototype.parseMul = function (stops) {
    var left = this.parseUnary(stops);
    for (;;) {
      var tok = this.peek();
      if (!tok || this.isStop(tok, stops)) break;
      if (isOp(tok, '*')) { this.next(); left = '(' + left + ')*(' + this.parseUnary(stops) + ')'; continue; }
      if ((tok.t === 'char' || tok.t === 'op') && tok.v === '/') {
        this.next();
        left = '(' + left + ')/(' + this.parseUnary(stops) + ')';
        continue;
      }
      if (startsPrimary(tok)) {
        left = '(' + left + ')*(' + this.parseUnary(stops) + ')';
        continue;
      }
      break;
    }
    return left;
  };

  Parser.prototype.parseUnary = function (stops) {
    var tok = this.peek();
    if (tok && (tok.t === 'char' || tok.t === 'op') && (tok.v === '+' || tok.v === '-')) {
      this.next();
      var operand = this.parseUnary(stops);
      return tok.v === '-' ? '(-(' + operand + '))' : '(' + operand + ')';
    }
    return this.parsePower(stops);
  };

  Parser.prototype.parsePower = function (stops) {
    var base = this.parseAtom(stops);
    for (;;) {
      var tok = this.peek();
      if (!tok) break;
      if (isChar(tok, '_')) {
        this.next();
        var sub = this.parseScriptRaw();
        if (/^[A-Za-zα-ωΑ-Ω]+$/.test(base) && /^[A-Za-z0-9α-ωΑ-Ω]+$/.test(sub)) {
          base = base + '_' + sub;
        } else {
          // Subscripts on other expressions are not used as values.
          base = base;
        }
        continue;
      }
      if (isChar(tok, '^')) {
        this.next();
        var exp = this.parseScriptExpr();
        base = '(' + base + ')^(' + exp + ')';
        continue;
      }
      if (isChar(tok, '!')) {
        this.next();
        base = 'factorial(' + base + ')';
        continue;
      }
      break;
    }
    return base;
  };

  Parser.prototype.parseScriptRaw = function () {
    // Return a plain identifier for subscripts (used for x_1 and function order).
    this.skipSpaces();
    var tok = this.peek();
    if (!tok) return '';
    if (isChar(tok, '{')) {
      this.next();
      var start = this.i, depth = 1;
      while (this.i < this.tokens.length) {
        var t = this.tokens[this.i];
        if (isChar(t, '{')) depth++;
        else if (isChar(t, '}')) { depth--; if (depth === 0) break; }
        this.i++;
      }
      var slice = this.tokens.slice(start, this.i);
      if (this.peek() && isChar(this.peek(), '}')) this.next();
      var p = new Parser(slice, this.opts);
      var raw = p.parseExpression({});
      return raw.replace(/[()]/g, '').replace(/\s+/g, '');
    }
    this.next();
    if (tok.t === 'letter' || tok.t === 'num') return String(tok.v);
    if (tok.t === 'cmd') return commandSymbol(tok.v) || tok.v;
    return String(tok.v || '');
  };

  Parser.prototype.parseScriptExpr = function () {
    this.skipSpaces();
    var tok = this.peek();
    if (!tok) return '';
    if (isChar(tok, '{')) {
      this.next();
      var val = this.parseExpression({ '}': true });
      if (this.peek() && isChar(this.peek(), '}')) this.next();
      return val;
    }
    return this.parseUnary({});
  };

  Parser.prototype.skipSpaces = function () {
    // The tokenizer already drops spaces; this is a hook for token streams.
  };

  Parser.prototype.parseGroup = function (open, close) {
    this.next(); // opening
    if (!this.peek()) fail('Missing ' + close);
    var val = this.parseExpression(close ? (function () { var o = {}; o[close] = true; return o; })() : {});
    if (this.peek() && isChar(this.peek(), close)) this.next();
    return val;
  };

  Parser.prototype.parseRequiredArg = function () {
    var tok = this.peek();
    if (!tok) fail('Missing argument');
    if (isChar(tok, '{')) {
      this.next();
      var val = this.parseExpression({ '}': true });
      if (this.peek() && isChar(this.peek(), '}')) this.next();
      return val;
    }
    if (isChar(tok, '(')) {
      this.next();
      var v2 = this.parseExpression({ ')': true });
      if (this.peek() && isChar(this.peek(), ')')) this.next();
      return v2;
    }
    return this.parseUnary({});
  };

  Parser.prototype.captureScriptTokens = function () {
    // Called when current token is ^ or _. Returns token array for the script.
    this.next(); // ^ or _
    var tok = this.peek();
    if (!tok) return [];
    if (isChar(tok, '{')) {
      this.next();
      var start = this.i, depth = 1;
      while (this.i < this.tokens.length) {
        var t = this.tokens[this.i];
        if (isChar(t, '{')) depth++;
        else if (isChar(t, '}')) { depth--; if (depth === 0) break; }
        this.i++;
      }
      var slice = this.tokens.slice(start, this.i);
      if (this.peek() && isChar(this.peek(), '}')) this.next();
      return slice;
    }
    this.next();
    return [tok];
  };

  function parseTokens(tokens, opts, stops, allowTrailing) {
    var p = new Parser(tokens, opts);
    var s = p.parseExpression(stops || {});
    if (!allowTrailing && p.i < p.tokens.length) {
      var rest = p.tokens[p.i];
      if (rest && rest.t === 'cmd' && (rest.v === 'in' || rest.v === 'notin')) {
        fail('Set notation is not an expression');
      }
      fail('Unsupported notation near "' + (rest && rest.v !== undefined ? rest.v : '') + '"');
    }
    return s;
  }

  Parser.prototype.parseFunction = function (name) {
    var subTokens = null;
    var prePower = null;
    for (var pass = 0; pass < 2; pass++) {
      var tok = this.peek();
      if (!tok) break;
      if (isChar(tok, '_') && subTokens === null) { subTokens = this.captureScriptTokens(); continue; }
      if (isChar(tok, '^') && prePower === null) { prePower = parseTokens(this.captureScriptTokens(), this.opts, {}); continue; }
      break;
    }
    var sub = subTokens ? parseTokens(subTokens, this.opts, {}) : null;
    // Strip outer parentheses that parseTokens might add around a simple script.
    if (sub) sub = sub.replace(/^\(+/, '').replace(/\)+$/, '');

    var args = [];
    var next = this.peek();
    var hasArg = false;
    if (next && (isChar(next, '(') || isChar(next, '['))) {
      var close = isChar(next, '(') ? ')' : ']';
      this.next();
      for (;;) {
        var stop = { ',': true };
        stop[close] = true;
        var one = this.parseExpression(stop);
        if (one && one.trim()) args.push(one);
        if (this.peek() && isChar(this.peek(), ',')) { this.next(); continue; }
        break;
      }
      if (this.peek() && isChar(this.peek(), close)) this.next();
      hasArg = args.length > 0;
    } else if (startsPrimary(next)) {
      // A function written without brackets, like \sin x.
      args.push(this.parsePower({}));
      hasArg = true;
    }

    if (!hasArg) {
      var sym = commandSymbol(name);
      return sym || name;
    }

    var built;
    if (name === 'Beta') {
      if (args.length < 2) fail('\\Beta needs two arguments');
      built = '(gamma(' + args[0] + ')*gamma(' + args[1] + ')/gamma((' + args[0] + ')+(' + args[1] + ')))';
    } else if (name === 'Gamma') {
      built = 'gamma(' + args[0] + ')';
    } else if (name === 'Pi') {
      built = 'gamma((' + args[0] + ')+1)';
    } else if (name === 'psi') {
      if (sub) built = 'polygamma(' + sub + ',' + args[0] + ')';
      else built = 'digamma(' + args[0] + ')';
    } else if (name === 'polygamma') {
      if (args.length >= 2) built = 'polygamma(' + args[0] + ',' + args[1] + ')';
      else if (sub) built = 'polygamma(' + sub + ',' + args[0] + ')';
      else built = 'digamma(' + args[0] + ')';
    } else if (name === 'digamma') {
      built = 'digamma(' + args[0] + ')';
    } else if (name === 'Li') {
      built = sub ? 'polylog(' + sub + ',' + args[0] + ')' : 'Li(' + args[0] + ')';
    } else if (name === 'Cl') {
      built = sub ? 'clausen(' + sub + ',' + args[0] + ')' : 'Cl(' + args[0] + ')';
    } else if (name === 'primepi') {
      built = 'primepi(' + args[0] + ')';
    } else if (name === 'zeta') {
      built = 'zeta(' + args[0] + ')';
    } else if (name === 'log' || name === 'ln') {
      if (sub) built = '(log(' + args[0] + ')/log(' + sub + '))';
      else built = normalizeFunctionName(name) + '(' + args[0] + ')';
    } else if (name === 'log10') {
      built = 'log10(' + args[0] + ')';
    } else {
      built = normalizeFunctionName(name) + '(' + args.join(',') + ')';
    }
    if (prePower !== null) built = '(' + built + ')^(' + prePower + ')';
    return built;
  };

  function commandSymbol(name) {
    if (Object.prototype.hasOwnProperty.call(GREEK_LOWER, name)) return GREEK_LOWER[name];
    if (Object.prototype.hasOwnProperty.call(GREEK_UPPER, name)) return GREEK_UPPER[name];
    if (name === 'infty' || name === 'infinity') return 'Infinity';
    if (name === 'pi') return 'pi';
    if (name === 'zeta') return 'ζ';
    if (name === 'Gamma') return 'gamma';
    if (name === 'Beta') return 'B';
    if (name === 'digamma') return 'ϝ';
    if (name === 'psi' || name === 'polygamma') return 'ψ';
    if (name === 'Li') return 'Li';
    if (name === 'Cl') return 'Cl';
    if (name === 'primepi') return 'primepi';
    if (name === 'Pi') return 'Π';
    return null;
  }

  function parseSumLimit(tokens, defaultIndex) {
    // Returns { index, valueTokens, value } for a lower limit like n=1.
    var depth = 0, eq = -1;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (isChar(t, '(') || isChar(t, '[') || isChar(t, '{')) depth++;
      else if (isChar(t, ')') || isChar(t, ']') || isChar(t, '}')) depth--;
      else if (depth === 0 && isChar(t, '=')) { eq = i; break; }
      else if (depth === 0 && isOp(t, '=')) { eq = i; break; }
    }
    if (eq >= 0) {
      var lhs = tokens.slice(0, eq);
      var rhs = tokens.slice(eq + 1);
      var p = new Parser(lhs, {});
      var idx = p.parseExpression({}).replace(/[()]/g, '');
      if (!idx) idx = defaultIndex;
      return { index: idx, valueTokens: rhs };
    }
    return { index: defaultIndex, valueTokens: tokens };
  }

  Parser.prototype.parseAtom = function (stops) {
    var tok = this.next();
    if (!tok) fail('Missing expression');

    if (tok.t === 'num') return tok.v;
    if (tok.t === 'letter') return tok.v;
    if (tok.t === 'func') {
      // Function name from \operatorname{...}.
      return this.parseFunction(tok.v);
    }
    if (tok.t === 'char') {
      if (tok.v === '(' || tok.v === '[') {
        var close = OPENERS[tok.v];
        var stop = {}; stop[close] = true;
        var inner = this.parseExpression(stop);
        if (this.peek() && isChar(this.peek(), close)) this.next();
        return '(' + inner + ')';
      }
      if (tok.v === '{') {
        var inner2 = this.parseExpression({ '}': true });
        if (this.peek() && isChar(this.peek(), '}')) this.next();
        return '(' + inner2 + ')';
      }
      if (tok.v === '|') {
        var innerAbs = this.parseExpression({ '|': true });
        if (this.peek() && isChar(this.peek(), '|')) this.next();
        return 'abs(' + innerAbs + ')';
      }
      if (tok.v === '=' || tok.v === '+' || tok.v === '-' || tok.v === '/' || tok.v === ',' || tok.v === ')') {
        fail('Unexpected "' + tok.v + '"');
      }
      return tok.v;
    }
    if (tok.t === 'op') {
      if (tok.v === '-') return '(-' + this.parseUnary(stops) + ')';
      if (tok.v === '+') return this.parseUnary(stops);
      fail('Unexpected operator');
    }
    if (tok.t !== 'cmd') fail('Unexpected input');

    var name = tok.v;

    // Text-ish commands that have no numeric value.
    if (name === 'text' || name === 'mathrm' || name === 'textbf' || name === 'textnormal') {
      // Tokenizer should have consumed these; tolerate a leftover.
      return this.parseRequiredArg();
    }
    if (name === 'left' || name === 'right') return this.parseAtom(stops);
    if (name === '%' ) return '(1/100)';
    if (name === 'degree' || name === 'degrees') return '(pi/180)';
    if (name === 'quad' || name === 'qquad') return '';
    if (name === 'in' || name === 'notin' || name === 'mathbb') {
      fail('Set notation is not an expression');
    }
    if (name === 'operatorname') {
      var t2 = this.peek();
      if (t2 && t2.t === 'func') { this.next(); return this.parseFunction(t2.v); }
      return '';
    }
    if (name === 'frac') {
      var a = this.parseRequiredArg();
      var b = this.parseRequiredArg();
      return '((' + a + ')/((' + b + ')))';
    }
    if (name === 'sqrt') {
      var index = null;
      if (this.peek() && isChar(this.peek(), '[')) {
        this.next();
        index = this.parseExpression({ ']': true });
        if (this.peek() && isChar(this.peek(), ']')) this.next();
      }
      var rad = this.parseRequiredArg();
      if (index !== null) return '((' + rad + ')^(1/(' + index + ')))';
      return 'sqrt(' + rad + ')';
    }
    if (name === 'sum' || name === 'prod' || name === 'int' || name === 'integral') {
      return this.parseBigOperator(name, stops);
    }
    if (functionCommand(name)) {
      return this.parseFunction(name);
    }
    if (Object.prototype.hasOwnProperty.call(GREEK_LOWER, name)) return GREEK_LOWER[name];
    if (Object.prototype.hasOwnProperty.call(GREEK_UPPER, name)) return GREEK_UPPER[name];
    if (name === 'infty' || name === 'infinity') return 'Infinity';
    if (name === 'pi') return 'pi';
    if (name === 'prime') return "'";
    if (name === 'dots' || name === 'ldots' || name === 'cdots') return '';
    if (name === 'backslash') return '';
    fail('Unsupported command \\' + name);
  };

  Parser.prototype.parseBigOperator = function (name, stops) {
    var lowerTokens = null;
    var upperTokens = null;
    for (var pass = 0; pass < 4; pass++) {
      var tok = this.peek();
      if (!tok) break;
      if (isChar(tok, '_') && lowerTokens === null) { lowerTokens = this.captureScriptTokens(); continue; }
      if (isChar(tok, '^') && upperTokens === null) { upperTokens = this.captureScriptTokens(); continue; }
      break;
    }
    var body = this.parseExpression(stops || {});
    if (!body) fail('Missing expression after \\' + name);

    var lower = null, upper = null;
    if (upperTokens && upperTokens.length) {
      upper = parseTokens(upperTokens, this.opts, {});
    }
    if (lowerTokens && lowerTokens.length) {
      var low = parseSumLimit(lowerTokens, 'n');
      lower = low.valueTokens.length ? parseTokens(low.valueTokens, this.opts, {}) : null;
      if (name === 'int' || name === 'integral') {
        return this.opts.onIntegral({ body: body, variable: 'x', lower: lower, upper: upper });
      }
      return this.opts.onSum(name === 'prod' ? 'product' : 'sum', body, low.index, lower, upper);
    }
    if (name === 'int' || name === 'integral') {
      return this.opts.onIntegral({ body: body, variable: 'x', lower: null, upper: upper });
    }
    // Sum or product without a lower limit: use n default.
    return this.opts.onSum(name === 'prod' ? 'product' : 'sum', body, 'n', lower, upper);
  };

  function findTopLevelEquals(tokens) {
    var depth = 0;
    var eq = -1;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (isChar(t, '(') || isChar(t, '[') || isChar(t, '{')) depth++;
      else if (isChar(t, ')') || isChar(t, ']') || isChar(t, '}')) depth--;
      else if (depth === 0 && (isChar(t, '=') || isOp(t, '='))) {
        if (eq >= 0) fail('More than one "=" in the line');
        eq = i;
      }
    }
    return eq;
  }

  function tokenListIsSingleY(tokens) {
    if (tokens.length !== 1) return false;
    var t = tokens[0];
    return t && t.t === 'letter' && t.v === 'y';
  }

  function convertLatex(latex, opts) {
    var tokens = tokenize(latex || '');
    if (!tokens.length) return { equation: false, engine: '', tokens: tokens };
    var eq = findTopLevelEquals(tokens);
    if (eq >= 0) {
      var lhsTokens = tokens.slice(0, eq);
      var rhsTokens = tokens.slice(eq + 1);
      return {
        equation: true,
        lhsTokens: lhsTokens,
        rhsTokens: rhsTokens,
        lhs: parseTokens(lhsTokens, opts, {}),
        rhs: parseTokens(rhsTokens, opts, {}),
        isY: tokenListIsSingleY(lhsTokens)
      };
    }
    return { equation: false, engine: parseTokens(tokens, opts, {}) };
  }

  /* ------------------------------------------------------------------ *
   * Exact / numeric evaluation of integrals and sums
   * ------------------------------------------------------------------ */

  function exprVariables(expr) {
    try { return expr.variables() || []; } catch (e) { return []; }
  }

  function simplifyExpr(expr) {
    try {
      if (expr && typeof expr.simplify === 'function') return expr.simplify();
    } catch (e) { /* keep unsimplified */ }
    return expr;
  }

  function makeFunction(engine, variables) {
    var expr = nerdamer(engine);
    var fn = expr.buildFunction(variables);
    return function () {
      try {
        var val = fn.apply(null, arguments);
        if (typeof val === 'boolean') return NaN;
        val = Number(val);
        return val;
      } catch (e) { return NaN; }
    };
  }

  function evalIntegralExact(body, variable, lower, upper, opts) {
    // Definite: try F(b) - F(a). Indefinite: return antiderivative.
    var integ;
    try {
      integ = nerdamer('integrate((' + body + '),' + variable + ')');
    } catch (e) {
      return null;
    }
    var s = integ ? integ.toString() : '';
    if (!s || /(^|[^a-zA-Z])integrate\s*\(/.test(s)) return null;
    if (lower === null || upper === null) {
      var F = simplifyExpr(integ);
      return F; // expression string or Expression
    }
    function evalAt(expr, bound) {
      var boundStr = String(bound);
      if (/\bInf(inity)?\b/.test(boundStr)) {
        try {
          return nerdamer('limit((' + expr.toString() + '),' + variable + ',' + boundStr + ')');
        } catch (e) { return null; }
      }
      try {
        var v = expr.subst(variable, boundStr);
        if (v && v.toString && !/limit\(|subst\(/.test(v.toString())) return v;
      } catch (e) { /* try limit */ }
      try {
        return nerdamer('limit((' + expr.toString() + '),' + variable + ',' + boundStr + ')');
      } catch (e) { return null; }
    }
    var fu = evalAt(integ, upper);
    var fl = evalAt(integ, lower);
    if (!fu || !fl) return null;
    try {
      var diff = simplifyExpr(nerdamer('(' + fu.toString() + ')-(' + fl.toString() + ')'));
      var ds = diff.toString();
      if (/limit\(|subst\(|integrate\(/.test(ds)) return null;
      return diff;
    } catch (e) { return null; }
  }

  function numericIntegral(body, variable, lower, upper) {
    var lo = lower === Infinity ? Infinity : (lower === -Infinity ? -Infinity : Number(lower));
    var hi = upper === Infinity ? Infinity : (upper === -Infinity ? -Infinity : Number(upper));
    if (lower === null || upper === null) return null;
    if (!isFinite(lo) && !isFinite(hi) && lo === hi) return null;
    if (lo !== lo || hi !== hi) return null;
    var fn;
    try { fn = makeFunction(body, [variable]); } catch (e) { return null; }
    var val = tanhSinhInfinite(function (x) { return fn(x); }, lo, hi);
    return isFinite(val) ? val : null;
  }

  function makeIntegralCallback(approxLog) {
    return function (o) {
      var hasLower = o.lower !== null && o.lower !== '';
      var hasUpper = o.upper !== null && o.upper !== '';
      if (hasLower !== hasUpper) fail('Integral needs both limits');
      if (!hasLower) {
        var exactIndef = evalIntegralExact(o.body, o.variable, null, null, o);
        if (exactIndef && exactIndef.toString) return '(' + exactIndef.toString() + ')';
        fail('Cannot integrate this expression');
      }
      // 1. Exact antiderivative with exact bounds.
      var exact = evalIntegralExact(o.body, o.variable, o.lower, o.upper, o);
      if (exact && exact.toString) {
        var es = exact.toString();
        if (!/integrate\(|limit\(|subst\(/.test(es)) return '(' + es + ')';
      }
      // 2. Numeric integration when bounds are numbers.
      var lo = numericBound(o.lower);
      var hi = numericBound(o.upper);
      if (lo !== null && hi !== null) {
        var num = numericIntegral(o.body, o.variable, lo, hi);
        if (num !== null) {
          if (approxLog) approxLog.push(num);
          return '(' + (formatNumber(num) || String(num)) + ')';
        }
        var cnum = numericIntegralComplex(o.body, o.variable, lo, hi);
        if (cnum !== null) {
          var ceng = NUM.complexToEngine(cnum);
          if (ceng !== null) {
            if (approxLog) approxLog.push(cnum);
            return '(' + ceng + ')';
          }
        }
      }
      fail('Cannot evaluate this integral');
    };
  }

  function numericBound(s) {
    if (s === null || s === '') return null;
    var t = String(s).trim();
    if (/^\(+Inf(inity)?\)+$/.test(t) || /^Inf(inity)?$/.test(t)) return Infinity;
    if (/^\(*-Inf(inity)?\)*$/.test(t)) return -Infinity;
    var n = Number(t);
    if (Number.isFinite(n)) return n;
    var cv = tryComplexEvaluate(t, {});
    if (cv && NUM.cIsFinite(cv) && Math.abs(cv.im) < 1e-12) return cv.re;
    return null;
  }

  function makeSumCallback(approxLog) {
    return function (kind, body, index, lower, upper) {
      if (lower === null || upper === null) fail((kind === 'sum' ? 'Sum' : 'Product') + ' needs both limits');
      var fn = kind === 'sum' ? 'sum' : 'product';
      var args = '(' + body + '),' + index + ',' + '(' + lower + '),(' + upper + ')';
      var expr;
      try {
        expr = nerdamer(fn + '(' + args + ')');
      } catch (e) {
        expr = null;
      }
      if (expr) {
        var s = expr.toString();
        var unevaluated = new RegExp('(^|[^a-zA-Z])' + fn + '\\s*\\(').test(s);
        if (!unevaluated) return '(' + s + ')';
        // Try numeric fallback for infinite or finite numeric ranges.
        var lo = numericBound(lower);
        var hi = numericBound(upper);
        if (lo !== null && hi !== null) {
          var numeric = null;
          try { numeric = numericSeries(kind, body, index, lo, hi); } catch (e) { numeric = null; }
          if (numeric === null) numeric = numericSeriesComplex(kind, body, index, lo, hi);
          if (numeric !== null) {
            if (approxLog) approxLog.push(numeric);
            if (NUM.isC(numeric)) {
              var ceng = NUM.complexToEngine(numeric);
              if (ceng !== null) return '(' + ceng + ')';
            }
            return '(' + (formatNumber(numeric) || String(numeric)) + ')';
          }
        }
        // Keep the symbolic form if Nerdamer left it unevaluated.
        return '(' + s + ')';
      }
      fail('Cannot evaluate this ' + kind);
    };
  }

  function numericSeries(kind, body, index, lo, hi) {
    if (hi === Infinity) {
      if (!isFinite(lo)) return null;
      var fn = makeFunction(body, [index]);
      var sum = 0;
      var N = 5000;
      var terms = [];
      for (var k = 0; k < N; k++) {
        var i = lo + k;
        var v = fn(i);
        if (!isFinite(v)) return null;
        terms.push(v);
        sum += v;
      }
      if (kind === 'product') {
        var prod = 1;
        for (var p = 0; p < terms.length; p++) prod *= terms[p];
        return isFinite(prod) ? prod : null;
      }
      // For sums, require a small last term, then Richardson-extrapolate
      // partial sums so slowly decaying series still give a good value.
      if (Math.abs(terms[terms.length - 1]) > 1e-6) return null;
      function partial(count) {
        var s = 0;
        for (var j = 0; j < count; j++) s += terms[j];
        return s;
      }
      var s1 = partial(5000), s2 = partial(Math.min(10000, terms.length));
      var s3 = partial(Math.min(20000, terms.length));
      // Re-evaluate more terms if the series is very close to 1.
      if (terms.length < 20000) {
        var k2;
        for (k2 = 5000; k2 < 20000; k2++) {
          var v2 = fn(lo + k2);
          if (!isFinite(v2)) return null;
          terms.push(v2);
        }
        s1 = partial(5000); s2 = partial(10000); s3 = partial(20000);
      }
      var r1 = 2 * s2 - s1;
      var r2 = 2 * s3 - s2;
      var est = (4 * r2 - r1) / 3;
      return isFinite(est) ? est : null;
    }
    if (!isFinite(lo) || lo !== Math.round(lo)) return null;
    var hiInt = Math.round(hi);
    var start = Math.round(lo);
    if (hiInt - start > 20000) return null;
    var fn2 = makeFunction(body, [index]);
    if (kind === 'sum') {
      var total = 0;
      for (var n = start; n <= hiInt; n++) {
        var val = fn2(n);
        if (!isFinite(val)) return null;
        total += val;
      }
      return total;
    }
    var product = 1;
    for (var m = start; m <= hiInt; m++) {
      var pv = fn2(m);
      if (!isFinite(pv)) return null;
      product *= pv;
    }
    return isFinite(product) ? product : null;
  }

  function numericSeriesComplex(kind, body, index, lo, hi) {
    var compiled;
    try { compiled = NUM.compile(body); } catch (e) { return null; }
    function termAt(n) {
      try {
        var env = {};
        env[index] = NUM.cFromReal(n);
        var v = compiled(env);
        if (NUM.isDual(v) || !NUM.isC(v) || !NUM.cIsFinite(v)) return null;
        return v;
      } catch (e) { return null; }
    }
    if (hi === Infinity) {
      if (!isFinite(lo)) return null;
      var nMax = 20000;
      var terms = [];
      for (var k = 0; k < nMax; k++) {
        var v = termAt(lo + k);
        if (!v) return null;
        terms.push(v);
      }
      if (kind === 'product') {
        var prod = NUM.c(1, 0);
        for (var p = 0; p < terms.length; p++) prod = NUM.cMul(prod, terms[p]);
        return NUM.cIsFinite(prod) ? prod : null;
      }
      if (NUM.cAbs(terms[terms.length - 1]) > 1e-6) return null;
      function partial(count) {
        var sum = NUM.c(0, 0);
        for (var j = 0; j < count; j++) sum = NUM.cAdd(sum, terms[j]);
        return sum;
      }
      var s1 = partial(5000), s2 = partial(10000), s3 = partial(20000);
      var r1 = NUM.cSub(NUM.cScale(s2, 2), s1);
      var r2 = NUM.cSub(NUM.cScale(s3, 2), s2);
      var est = NUM.cScale(NUM.cSub(NUM.cScale(r2, 4), r1), 1 / 3);
      return NUM.cIsFinite(est) ? est : null;
    }
    if (!isFinite(lo) || lo !== Math.round(lo)) return null;
    var hiInt = Math.round(hi);
    var start = Math.round(lo);
    if (hiInt - start > 20000) return null;
    if (kind === 'sum') {
      var total = NUM.c(0, 0);
      for (var n = start; n <= hiInt; n++) {
        var val = termAt(n);
        if (!val) return null;
        total = NUM.cAdd(total, val);
      }
      return total;
    }
    var product = NUM.c(1, 0);
    for (var m = start; m <= hiInt; m++) {
      var pv = termAt(m);
      if (!pv) return null;
      product = NUM.cMul(product, pv);
    }
    return NUM.cIsFinite(product) ? product : null;
  }

  /* ------------------------------------------------------------------ *
   * Complex and dual-number numeric helpers
   * ------------------------------------------------------------------ */

  function engineContainsDual(engine) {
    return typeof engine === 'string' && engine.indexOf('\u03b5') >= 0;
  }

  function engineHasSpecial(engine) {
    return /\b(gamma|zeta|digamma|polygamma|Li|polylog|Cl|clausen|primepi|erf|erfc|abs|conjugate|conj|arg|realpart|imagpart|re|im|Re|Im)\s*\(/.test(engine || '');
  }

  function tryComplexEvaluate(engine, env) {
    try {
      var v = NUM.evaluate(engine, env || {});
      if (NUM.isDual(v)) return null;
      return NUM.isC(v) ? v : null;
    } catch (e) {
      return null;
    }
  }

  function approxMatchesText(approx, text) {
    function norm(s) {
      return String(s).replace(/\s+/g, '').replace(/\*/g, '').replace(/\u2212/g, '-');
    }
    return norm(approx) === norm(text);
  }

  function numericIntegralComplex(body, variable, lower, upper) {
    if (lower === null || upper === null) return null;
    var lo = lower === Infinity ? Infinity : (lower === -Infinity ? -Infinity : Number(lower));
    var hi = upper === Infinity ? Infinity : (upper === -Infinity ? -Infinity : Number(upper));
    if (lo !== lo || hi !== hi) return null;
    if (!isFinite(lo) && !isFinite(hi) && lo === hi) return null;
    var compiled;
    try { compiled = NUM.compile(body); } catch (e) { return null; }
    var fn = function (x) {
      try {
        var env = {};
        env[variable] = NUM.cFromReal(x);
        var v = compiled(env);
        if (NUM.isDual(v)) return NUM.c(NaN, NaN);
        return v;
      } catch (e) { return NUM.c(NaN, NaN); }
    };
    var val = NUM.tanhSinhInfiniteC(fn, lo, hi);
    return NUM.cIsFinite(val) ? val : null;
  }

  function complexCoeffToTex(z) {
    var t = NUM.complexToTex(z);
    if (t === null) return null;
    if (t.indexOf('+') >= 0 || t.indexOf('-') > 0) return '\\left(' + t + '\\right)';
    return t;
  }

  function makeNumericDualResult(val) {
    if (!val || !NUM.isDual(val) || !NUM.cIsFinite(val.a) || !NUM.cIsFinite(val.b)) {
      return { ok: false, message: 'This dual expression is not finite at \u03b5 = 0' };
    }
    var text = NUM.dualToText(val);
    if (text === null) return { ok: false, message: 'This dual expression is not finite at \u03b5 = 0' };
    var aZero = NUM.isZeroC(val.a);
    var bZero = NUM.isZeroC(val.b);
    var aTex = NUM.complexToTex(val.a);
    var bTex = NUM.complexToTex(val.b);
    var tex;
    if (bZero) {
      tex = aTex;
    } else {
      var bNeg = bTex.charAt(0) === '-';
      var bAbs = bNeg ? bTex.slice(1) : bTex;
      var bWrap = (bAbs.indexOf('+') >= 0 || bAbs.indexOf('-') > 0) ? '\\left(' + bAbs + '\\right)' : bAbs;
      var bCore = (bWrap === '1' ? '' : bWrap) + '\\varepsilon';
      if (aZero) {
        tex = (bNeg ? '-' : '') + bCore;
      } else {
        var aPart = complexCoeffToTex(val.a);
        tex = aPart + (bNeg ? '-' : '+') + bCore;
      }
    }
    return { ok: true, tex: tex, text: text, approx: null, approxOnly: false, approximate: true };
  }

  function makeDualResultFromEngines(valueEngine, derivEngine, approximate) {
    var v = String(valueEngine).trim();
    var d = String(derivEngine).trim();
    var vZero = /^\(?0\)?$/.test(v);
    var dZero = /^\(?0\)?$/.test(d);
    var lin;
    if (dZero) lin = v;
    else if (vZero) lin = '(' + d + ')*\u03b5';
    else lin = '(' + v + ')+(' + d + ')*\u03b5';
    var expr;
    try {
      expr = nerdamer(lin);
      if (expr && typeof expr.expand === 'function') expr = expr.expand();
      else expr = simplifyExpr(expr);
    } catch (e) { return null; }
    var text = expr.toString();
    var tex = '';
    try { tex = expr.toTeX(); } catch (e) { tex = ''; }
    if (!tex) tex = text;
    tex = prettifyResultTex(tex);
    return { ok: true, tex: tex, text: text, approx: null, approxOnly: false, approximate: !!approximate };
  }

  function symbolicDual(engine) {
    var expr;
    try { expr = nerdamer(engine); } catch (e) { return { fail: true }; }
    var eps = '\u03b5';
    var value, deriv;
    try {
      value = simplifyExpr(expr.subst(eps, '0'));
      var de = nerdamer('diff((' + expr.toString() + '),' + eps + ')');
      deriv = simplifyExpr(de.subst(eps, '0'));
    } catch (e) { return { fail: true }; }
    var vs = value ? value.toString() : '';
    var ds = deriv ? deriv.toString() : '';
    if (/diff\s*\(|integrate\s*\(|subst\s*\(|limit\s*\(/.test(ds)) return { fail: true };
    if (vs.indexOf(eps) >= 0 || ds.indexOf(eps) >= 0) return { fail: true };
    if (/\b(Infinity|NaN|undefined|zoo)\b/i.test(vs + ' ' + ds)) return { fail: true };
    if (exprVariables(value).length === 0) {
      var vc = tryComplexEvaluate(vs, {});
      if (!vc || !NUM.cIsFinite(vc)) return { fail: true };
    }
    if (exprVariables(deriv).length === 0) {
      var dc = tryComplexEvaluate(ds, {});
      if (!dc || !NUM.cIsFinite(dc)) return { fail: true };
    }
    return { value: vs, deriv: ds };
  }

  function evaluateDualLine(engine) {
    var special = engineHasSpecial(engine);
    if (!special) {
      var sym = symbolicDual(engine);
      if (sym && !sym.fail) {
        var r = makeDualResultFromEngines(sym.value, sym.deriv, false);
        if (r) return r;
      }
    }
    var dval = null;
    var evalErr = null;
    try {
      dval = NUM.evaluate(engine, {});
    } catch (e) { evalErr = e; }
    if (dval && NUM.isDual(dval)) {
      var nr = makeNumericDualResult(dval);
      if (nr.ok) return nr;
      if (special) {
        // A special function with free variables may still have a usable symbolic derivative.
        var sym2 = symbolicDual(engine);
        if (sym2 && !sym2.fail) {
          var r2 = makeDualResultFromEngines(sym2.value, sym2.deriv, false);
          if (r2) return r2;
        }
      }
      return nr;
    }
    if (special) {
      var sym3 = symbolicDual(engine);
      if (sym3 && !sym3.fail) {
        var r3 = makeDualResultFromEngines(sym3.value, sym3.deriv, false);
        if (r3) return r3;
      }
    }
    if (evalErr && /Unknown variable/.test(evalErr.message || '')) {
      return { ok: false, message: 'Cannot evaluate this dual expression with free variables' };
    }
    return { ok: false, message: 'Cannot evaluate this dual expression' };
  }

  /* ------------------------------------------------------------------ *
   * Public evaluate and graphFunction
   * ------------------------------------------------------------------ */

  function formatNumber(x) {
    if (!isFinite(x)) return null;
    if (Math.abs(x) < 1e-12) return '0';
    var abs = Math.abs(x);
    if (abs >= 1e12 || abs < 1e-6) {
      return Number(x.toPrecision(12)).toExponential();
    }
    return String(Number(x.toPrecision(12)));
  }

  function friendlyError(err) {
    var msg = err && err.message ? err.message : String(err || 'Cannot evaluate');
    msg = msg.replace(/^Error:\s*/, '');
    if (/Undefined function/i.test(msg)) return 'Unsupported function';
    if (/maximum call|stack|timeout/i.test(msg)) return 'This expression is too complex to evaluate';
    if (msg.length > 120) msg = msg.slice(0, 117) + '...';
    return msg;
  }

  function prettifyResultTex(tex) {
    if (!tex) return '';
    var map = {
      '\\operatorname{zeta}': '\\zeta',
      '\\operatorname{primepi}': '\\primepi',
      '\\operatorname{Li}': '\\Li',
      '\\operatorname{Cl}': '\\Cl',
      '\\operatorname{digamma}': '\\digamma'
    };
    Object.keys(map).forEach(function (k) { tex = tex.split(k).join(map[k]); });
    tex = tex.replace(/\u03b5/g, '\\varepsilon');
    return tex;
  }

  function evaluate(latex) {
    try {
      var approxLog = [];
      var opts = {
        onIntegral: makeIntegralCallback(approxLog),
        onSum: makeSumCallback(approxLog)
      };
      var conv = convertLatex(latex, opts);
      var engine;
      if (conv.equation) {
        if (conv.isY) {
          engine = conv.rhs;
        } else {
          return { ok: false, message: 'Only expressions and y = f(x) lines can be evaluated' };
        }
      } else {
        engine = conv.engine;
      }
      if (!engine || !engine.trim()) return { ok: false, message: 'Nothing to evaluate' };
      if (engineContainsDual(engine)) return evaluateDualLine(engine);
      var expr = nerdamer(engine);
      if (/\b(conjugate|conj)\s*\(/.test(engine)) {
        try { expr = expr.expand(); } catch (e) { expr = simplifyExpr(expr); }
      } else {
        expr = simplifyExpr(expr);
      }
      var text = expr.toString();
      var tex = '';
      try { tex = expr.toTeX(); } catch (e) { tex = ''; }
      if (!tex) tex = text;
      tex = prettifyResultTex(tex);

      var approx = null;
      var approxOnly = false;
      var vars = exprVariables(expr);
      if (vars.length === 0 && approxLog.length) {
        // Sum, product or integral numeric fallback: the value is approximate.
        var lastApprox = approxLog[approxLog.length - 1];
        if (NUM.isC(lastApprox)) approx = NUM.formatComplex(lastApprox);
        else approx = formatNumber(lastApprox) || String(lastApprox);
        if (approx !== null) approxOnly = true;
      }
      if (!approxOnly && vars.length === 0 && /^[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(text)) {
        tex = text;
      }
      if (!approxOnly && vars.length === 0) {
        try {
          var fn = expr.buildFunction([]);
          var val = fn();
          if (typeof val === 'number' && isFinite(val)) approx = formatNumber(val);
        } catch (e) { /* no real decimal approximation */ }
        if (approx === null) {
          var cv = tryComplexEvaluate(engine, {});
          if (cv) {
            var cs = NUM.formatComplex(cv);
            if (cs !== null) approx = cs;
          }
        }
      }
      if (!approxOnly && approx !== null && (approx === text || approx === String(Number(text)) || approxMatchesText(approx, text))) approx = null;
      if (!approxOnly && approx !== null && vars.length === 0 && text.length > 220 && /i/.test(approx)) {
        // Very large complex expansions are clearer as a decimal approximation.
        approxOnly = true;
      }
      return { ok: true, tex: tex, text: text, approx: approx, approxOnly: approxOnly };
    } catch (err) {
      return { ok: false, message: friendlyError(err) };
    }
  }

  function graphFunction(latex) {
    try {
      var opts = {
        onIntegral: function (o) {
          // Numeric definite integrals work inside graphs when bounds are numbers.
          if (o.lower === null || o.upper === null) fail('Graphs need a definite integral');
          var lo = numericBound(o.lower), hi = numericBound(o.upper);
          if (lo === null || hi === null) fail('Graph integrals need numeric limits');
          var val = numericIntegral(o.body, o.variable, lo, hi);
          if (val !== null) return '(' + String(val) + ')';
          var cval = numericIntegralComplex(o.body, o.variable, lo, hi);
          if (cval !== null) return '(' + NUM.complexToEngine(cval) + ')';
          fail('Cannot graph this integral');
        },
        onSum: makeSumCallback(null)
      };
      var conv = convertLatex(latex, opts);
      var engine;
      if (conv.equation) {
        if (!conv.isY) return { ok: false, message: 'Graphs support y = f(x) only' };
        engine = conv.rhs;
      } else {
        engine = conv.engine;
      }
      if (!engine || !engine.trim()) return { ok: false, message: 'Type a function of x to graph' };
      if (engineContainsDual(engine)) return { ok: false, message: 'Graphs need real values, not dual numbers' };
      var expr = nerdamer(engine);
      expr = simplifyExpr(expr);
      var vars = exprVariables(expr);
      for (var i = 0; i < vars.length; i++) {
        if (vars[i] !== 'x') return { ok: false, message: 'Graphs use x as the variable' };
      }
      var fastFn = null;
      try { fastFn = expr.buildFunction(['x']); } catch (e) { fastFn = null; }
      if (fastFn) {
        return {
          ok: true,
          complex: false,
          fn: function (x) {
            try {
              var v = fastFn(x);
              return typeof v === 'number' ? v : Number(v);
            } catch (e) { return NaN; }
          }
        };
      }
      var compiled;
      try { compiled = NUM.compile(engine); } catch (e) { compiled = null; }
      if (!compiled) return { ok: false, message: 'Cannot graph this line' };
      return {
        ok: true,
        complex: true,
        fn: function (x) {
          try {
            var v = compiled({ x: NUM.cFromReal(x) });
            if (!NUM.isC(v) || !isFinite(v.re)) return NaN;
            return v.re;
          } catch (e) { return NaN; }
        }
      };
    } catch (err) {
      return { ok: false, message: friendlyError(err) };
    }
  }

  if (NUM) NUM._primePi = primePiReal;

  root.MathpadMath = {
    evaluate: evaluate,
    graphFunction: graphFunction,
    // Exposed for focused tests and future stages.
    _numeric: {
      gammaReal: gammaReal,
      digammaReal: digammaReal,
      polygammaReal: polygammaReal,
      zetaReal: zetaReal,
      polylogReal: polylogReal,
      clausen2Real: clausen2Real,
      clausenReal: clausenReal,
      primePiReal: primePiReal,
      tanhSinhFinite: tanhSinhFinite,
      tanhSinhInfinite: tanhSinhInfinite
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
