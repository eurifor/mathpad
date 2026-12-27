/*
 * Mathpad numeric layer for complex numbers and dual numbers.
 *
 * Complex values are {re, im}. Dual values are {dual: true, a, b} and mean
 * a + b*eps with eps^2 = 0; a and b can be complex.
 *
 * This module parses the small numeric expression strings produced by the
 * LaTeX converter in math.js. It is used for complex decimal approximations,
 * complex graphs and dual-number evaluation.
 */
(function (root) {
  'use strict';

  function NumError(message) {
    this.name = 'NumError';
    this.message = message;
  }
  NumError.prototype = Object.create(Error.prototype);
  function nfail(msg) { throw new NumError(msg); }

  /* ------------------------------------------------------------------ *
   * Complex arithmetic
   * ------------------------------------------------------------------ */

  var I = { re: 0, im: 1 };

  function c(re, im) { return { re: re, im: im || 0 }; }
  function cFromReal(x) { return c(Number(x), 0); }
  function cNaN() { return c(NaN, NaN); }
  function cOne() { return c(1, 0); }
  function cZero() { return c(0, 0); }

  function isC(v) {
    return !!v && !v.dual && typeof v.re === 'number' && typeof v.im === 'number';
  }
  function isDual(v) { return !!(v && v.dual); }
  function cIsFinite(z) { return isC(z) && isFinite(z.re) && isFinite(z.im); }

  function cAdd(a, b) { return c(a.re + b.re, a.im + b.im); }
  function cSub(a, b) { return c(a.re - b.re, a.im - b.im); }
  function cNeg(a) { return c(-a.re, -a.im); }
  function cScale(a, k) { return c(a.re * k, a.im * k); }
  function cConj(a) { return c(a.re, -a.im); }

  function cMul(a, b) {
    return c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  }
  function cDiv(a, b) {
    var d = b.re * b.re + b.im * b.im;
    if (d === 0) return cNaN();
    return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  function cInv(a) { return cDiv(cOne(), a); }
  function cAbs(a) { return Math.hypot(a.re, a.im); }
  function cArg(a) { return Math.atan2(a.im, a.re); }

  function cExp(a) {
    if (a.re === -Infinity) return c(0, 0);
    if (a.re === Infinity) return c(isFinite(a.im) ? NaN : NaN, NaN);
    var e = Math.exp(a.re);
    return c(e * Math.cos(a.im), e * Math.sin(a.im));
  }
  function cLog(a) {
    if (a.re === 0 && a.im === 0) return c(-Infinity, 0);
    return c(Math.log(cAbs(a)), cArg(a));
  }
  function cPow(a, b) {
    if (b.im === 0 && isFinite(b.re) && Math.abs(b.re - Math.round(b.re)) < 1e-12 && Math.abs(b.re) < 1e6) {
      var n = Math.round(b.re);
      if (n === 0) return cOne();
      var neg = n < 0;
      n = Math.abs(n);
      var res = cOne();
      var base = a;
      while (n > 0) {
        if (n & 1) res = cMul(res, base);
        n = Math.floor(n / 2);
        if (n) base = cMul(base, base);
      }
      return neg ? cInv(res) : res;
    }
    if (a.re === 0 && a.im === 0) return c(0, 0);
    return cExp(cMul(b, cLog(a)));
  }
  function cSqrt(a) {
    if (a.im === 0) {
      if (a.re >= 0) return c(Math.sqrt(a.re), 0);
      return c(0, Math.sqrt(-a.re));
    }
    var r = Math.hypot(a.re, a.im);
    var re = Math.sqrt((r + a.re) / 2);
    var im = Math.sqrt((r - a.re) / 2);
    if (a.im < 0) im = -im;
    return c(re, im);
  }

  function cSin(a) {
    return c(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im));
  }
  function cCos(a) {
    return c(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im));
  }
  function cTan(a) { return cDiv(cSin(a), cCos(a)); }
  function cSinh(a) {
    return c(Math.sinh(a.re) * Math.cos(a.im), Math.cosh(a.re) * Math.sin(a.im));
  }
  function cCosh(a) {
    return c(Math.cosh(a.re) * Math.cos(a.im), Math.sinh(a.re) * Math.sin(a.im));
  }
  function cTanh(a) { return cDiv(cSinh(a), cCosh(a));}

  function cAsin(a) {
    // -i * log(i*z + sqrt(1 - z^2))
    var iz = cMul(I, a);
    var root = cSqrt(cSub(cOne(), cMul(a, a)));
    return cMul(c(0, -1), cLog(cAdd(iz, root)));
  }
  function cAcos(a) { return cSub(c(Math.PI / 2, 0), cAsin(a)); }
  function cAtan(a) {
    // (i/2) * (log(1 - i z) - log(1 + i z))
    var iz = cMul(I, a);
    return cMul(c(0, 0.5), cSub(cLog(cSub(cOne(), iz)), cLog(cAdd(cOne(), iz))));
  }
  function cAsinh(a) { return cLog(cAdd(a, cSqrt(cAdd(cMul(a, a), cOne())))); }
  function cAcosh(a) { return cLog(cAdd(a, cMul(cSqrt(cSub(a, cOne())), cSqrt(cAdd(a, cOne()))))); }
  function cAtanh(a) { return cScale(cSub(cLog(cAdd(cOne(), a)), cLog(cSub(cOne(), a))), 0.5); }

  function cSgn(a) {
    var r = cAbs(a);
    return r === 0 ? cZero() : c(a.re / r, a.im / r);
  }

  function cErf(a) {
    // Power series for moderate |z|; enough for normal complex inputs.
    var z2 = cMul(a, a);
    var power = a;
    var nfact = 1;
    var sum = cZero();
    for (var n = 0; n < 250; n++) {
      if (n > 0) { power = cMul(power, z2); nfact *= n; }
      var term = cDiv(power, c(nfact * (2 * n + 1), 0));
      if (n % 2) term = cNeg(term);
      sum = cAdd(sum, term);
      if (n > 8 && cAbs(term) < 1e-16 * (1 + cAbs(sum))) break;
    }
    return cScale(sum, 2 / Math.sqrt(Math.PI));
  }

  /* ------------------------------------------------------------------ *
   * Complex special functions
   * ------------------------------------------------------------------ */

  function gammaC(z) {
    if (!cIsFinite(z)) return cNaN();
    if (z.re <= 0 && z.im === 0 && Math.abs(z.re - Math.round(z.re)) < 1e-14) return cNaN();
    if (z.re < 0.5) {
      var s = cSin(cScale(z, Math.PI));
      var g = gammaC(cSub(cOne(), z));
      return cDiv(c(Math.PI, 0), cMul(s, g));
    }
    var coeffs = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    var g7 = 7;
    var p = cSub(z, cOne());
    var a = cFromReal(coeffs[0]);
    for (var i = 1; i < coeffs.length; i++) {
      a = cAdd(a, cDiv(cFromReal(coeffs[i]), cAdd(p, cFromReal(i))));
    }
    var t = cAdd(p, cFromReal(g7 + 0.5));
    return cMul(cFromReal(Math.sqrt(2 * Math.PI)),
      cMul(cPow(t, cAdd(p, c(0.5, 0))), cMul(cExp(cNeg(t)), a)));
  }

  function digammaC(z) {
    if (!cIsFinite(z)) return cNaN();
    if (z.re <= 0 && z.im === 0 && Math.abs(z.re - Math.round(z.re)) < 1e-14) return cNaN();
    if (z.re < 0) {
      // psi(z) = psi(1 - z) - pi * cot(pi z)
      var pz = cScale(z, Math.PI);
      var cot = cDiv(cCos(pz), cSin(pz));
      return cSub(digammaC(cSub(cOne(), z)), cMul(c(Math.PI, 0), cot));
    }
    var res = cZero();
    var w = z;
    while (w.re < 10) {
      res = cSub(res, cInv(w));
      w = cAdd(w, cOne());
    }
    var inv = cInv(w);
    var inv2 = cMul(inv, inv);
    res = cAdd(res, cSub(cLog(w), cScale(inv, 0.5)));
    var coeffs = [1 / 12, 1 / 120, 1 / 252, 1 / 240, 1 / 132, 691 / 32760, 1 / 12];
    var poly = cFromReal(coeffs[6]);
    for (var i = 5; i >= 0; i--) {
      poly = cSub(cFromReal(coeffs[i]), cMul(inv2, poly));
    }
    res = cSub(res, cMul(inv2, poly));
    return res;
  }

  function polygammaC(m, z) {
    m = Math.round(Number(m));
    if (!isFinite(m) || m < 0) return cNaN();
    if (m === 0) return digammaC(z);
    if (!cIsFinite(z)) return cNaN();
    if (z.re <= 0 && z.im === 0) return cNaN();
    var fact = 1;
    for (var i = 2; i <= m; i++) fact *= i;
    var sign = (m % 2 === 0) ? 1 : -1;
    var sum = cZero();
    var w = z;
    while (w.re < 10) {
      sum = cAdd(sum, cInv(cPow(w, cFromReal(m + 1))));
      w = cAdd(w, cOne());
    }
    var tail = cAdd(cScale(cPow(w, cFromReal(-m)), 1 / m),
      cScale(cPow(w, cFromReal(-(m + 1))), 0.5));
    var B = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510];
    var fact2 = 1;
    var rising = 1;
    for (var r = 1; r <= 8; r++) {
      if (r === 1) {
        rising = m + 1;
        fact2 = 2;
      } else {
        rising *= (m + 2 * r - 2) * (m + 2 * r - 1);
        fact2 *= (2 * r - 1) * (2 * r);
      }
      var power = cPow(w, cFromReal(-(m + 2 * r)));
      tail = cAdd(tail, cMul(cFromReal(B[r - 1] / fact2 * rising), power));
    }
    var psiY = cScale(tail, -sign * fact);
    return cSub(psiY, cScale(sum, sign * fact));
  }

  function zetaC(s) {
    if (!cIsFinite(s)) return cNaN();
    if (s.im === 0) {
      if (s.re === 1) return c(Infinity, 0);
      if (s.re === 0) return c(-0.5, 0);
      if (s.re < 0.5 && s.re === Math.round(s.re) && Math.round(s.re) % 2 === 0) return cZero();
    } else if (s.re === 1 && s.im === 0) {
      return c(Infinity, 0);
    }
    if (s.re < 0.5) {
      var twoS = cPow(c(2, 0), s);
      var piS = cPow(c(Math.PI, 0), cSub(s, cOne()));
      var sinS = cSin(cScale(s, Math.PI / 2));
      var g = gammaC(cSub(cOne(), s));
      return cMul(cMul(twoS, piS), cMul(sinS, cMul(g, zetaC(cSub(cOne(), s)))));
    }
    var N = Math.max(14, Math.min(140, Math.ceil(12 + Math.abs(s.im) * 1.5)));
    var sum = cZero();
    for (var n = 1; n < N; n++) {
      sum = cAdd(sum, cPow(cFromReal(n), cNeg(s)));
    }
    sum = cAdd(sum, cDiv(cPow(cFromReal(N), cSub(cOne(), s)), cSub(s, cOne())));
    sum = cAdd(sum, cScale(cPow(cFromReal(N), cNeg(s)), 0.5));
    var B = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510];
    var fact = 1;
    for (var k = 1; k <= 8; k++) {
      if (k === 1) fact = 2;
      else fact *= (2 * k - 1) * (2 * k);
      var rise = cOne();
      for (var j = 0; j < 2 * k - 1; j++) rise = cMul(rise, cAdd(s, cFromReal(j)));
      sum = cAdd(sum, cMul(cFromReal(B[k - 1] / fact), cMul(rise, cPow(cFromReal(N), cNeg(cAdd(s, cFromReal(2 * k - 1)))))));
    }
    return sum;
  }

  /* Complex tanh-sinh quadrature (real integration variable, complex values). */
  function tanhSinhCoreC(g, a, b) {
    var mid = (a + b) / 2;
    var half = (b - a) / 2;
    var prev = null;
    for (var level = 0; level < 7; level++) {
      var h = 0.5 / Math.pow(2, level);
      var total = cZero();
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
        try { val = g(x); } catch (e) { val = cNaN(); }
        if (cIsFinite(val)) total = cAdd(total, cScale(val, w));
      }
      total = cScale(total, h);
      if (prev !== null) {
        if (cAbs(cSub(total, prev)) <= 1e-12 * Math.max(1, cAbs(total))) return total;
      }
      prev = total;
    }
    return prev;
  }
  function tanhSinhFiniteC(g, a, b) {
    if (a === b) return cZero();
    if (a > b) return cNeg(tanhSinhFiniteC(g, b, a));
    return tanhSinhCoreC(g, a, b);
  }
  function tanhSinhInfiniteC(g, a, b) {
    if (a === b) return cZero();
    if (a === -Infinity && b === Infinity) {
      return tanhSinhFiniteC(function (u) {
        var d = 1 - u * u;
        if (d <= 0) return cZero();
        var x = u / d;
        return cScale(g(x), (1 + u * u) / (d * d));
      }, -0.999999999999, 0.999999999999);
    }
    if (b === Infinity) {
      return tanhSinhFiniteC(function (u) {
        if (u >= 1) return cZero();
        var x = a + u / (1 - u);
        return cScale(g(x), 1 / ((1 - u) * (1 - u)));
      }, 0, 1);
    }
    if (a === -Infinity) {
      return tanhSinhFiniteC(function (u) {
        if (u >= 1) return cZero();
        var x = b - u / (1 - u);
        return cScale(g(x), 1 / ((1 - u) * (1 - u)));
      }, 0, 1);
    }
    return tanhSinhFiniteC(g, a, b);
  }

  function polylogC(s, z) {
    if (!cIsFinite(s) || !cIsFinite(z)) return cNaN();
    if (cAbs(z) < 1e-15) return cZero();
    if (s.im === 0 && Math.abs(s.re - 1) < 1e-14) {
      if (z.re === 1 && z.im === 0) return c(Infinity, 0);
      return cNeg(cLog(cSub(cOne(), z)));
    }
    if (cAbs(cSub(z, cOne())) < 1e-14) {
      return zetaC(s);
    }
    if (Math.abs(z.im) < 1e-14 && Math.abs(z.re + 1) < 1e-14) {
      var factor = cSub(cOne(), cPow(c(2, 0), cSub(cOne(), s)));
      return cNeg(cMul(factor, zetaC(s)));
    }
    var az = cAbs(z);
    if (az < 0.92) {
      var sum = cZero();
      var zp = cOne();
      for (var k = 1; k <= 20000; k++) {
        zp = cMul(zp, z);
        var ks = cExp(cMul(s, cLog(cFromReal(k))));
        var term = cDiv(zp, ks);
        sum = cAdd(sum, term);
        if (k > 10 && cAbs(term) < 1e-16 * (1 + cAbs(sum))) break;
      }
      return sum;
    }
    // Branch cut [1, inf) on the real axis.
    if (Math.abs(z.im) < 1e-14 && z.re >= 1) {
      if (s.im === 0 && Math.abs(s.re - 2) < 1e-14) {
        // Li_2(x) = pi^2/3 - (ln x)^2/2 - i*pi*ln x - Li_2(1/x), x > 1
        var lx = Math.log(z.re);
        var rePart = Math.PI * Math.PI / 3 - 0.5 * lx * lx - polylogC(c(2, 0), c(1 / z.re, 0)).re;
        var pol = c(rePart, -Math.PI * lx);
        return pol;
      }
      return cNaN();
    }
    if (s.re > 0) {
      // Integral representation: Li_s(z) = z/Gamma(s) int_0^inf t^(s-1)/(e^t - z) dt
      var integral = tanhSinhInfiniteC(function (t) {
        var tc = cFromReal(t);
        return cDiv(cPow(tc, cSub(s, cOne())), cSub(cExp(tc), z));
      }, 0, Infinity);
      var gs = gammaC(s);
      return cMul(cDiv(z, gs), integral);
    }
    return cNaN();
  }

  function clausenC(s, z) {
    if (!cIsFinite(s) || !cIsFinite(z)) return cNaN();
    if (s.im === 0 && Math.abs(s.re - 2) < 1e-14 && z.im === 0) {
      // Real Cl_2 via its integral definition is not directly available here;
      // use the analytic Clausen expression below.
    }
    var iz = cMul(I, z);
    var lp = polylogC(s, cExp(iz));
    var lm = polylogC(s, cExp(cNeg(iz)));
    return cDiv(cSub(lp, lm), c(0, 2));
  }

  function primePiC(z) {
    if (!cIsFinite(z) || Math.abs(z.im) > 1e-12) return cNaN();
    if (root.MathpadNum && root.MathpadNum._primePi) {
      return cFromReal(root.MathpadNum._primePi(z.re));
    }
    return cNaN();
  }

  function zetaDerivC(s) {
    var h = 1e-5;
    var a = zetaC(cAdd(s, c(h, 0)));
    var b = zetaC(cSub(s, c(h, 0)));
    return cScale(cSub(a, b), 1 / (2 * h));
  }

  /* ------------------------------------------------------------------ *
   * Dual numbers (a + b eps, eps^2 = 0)
   * ------------------------------------------------------------------ */

  function d(a, b) { return { dual: true, a: a, b: b }; }
  function toD(v) {
    if (isDual(v)) return v;
    if (typeof v === 'number') v = cFromReal(v);
    if (!isC(v)) v = cNaN();
    return d(v, cZero());
  }
  function vAdd(x, y) {
    if (isDual(x) || isDual(y)) { x = toD(x); y = toD(y); return d(cAdd(x.a, y.a), cAdd(x.b, y.b)); }
    return cAdd(x, y);
  }
  function vSub(x, y) {
    if (isDual(x) || isDual(y)) { x = toD(x); y = toD(y); return d(cSub(x.a, y.a), cSub(x.b, y.b)); }
    return cSub(x, y);
  }
  function vNeg(x) {
    if (isDual(x)) return d(cNeg(x.a), cNeg(x.b));
    return cNeg(x);
  }
  function vMul(x, y) {
    if (isDual(x) || isDual(y)) {
      x = toD(x); y = toD(y);
      return d(cMul(x.a, y.a), cAdd(cMul(x.b, y.a), cMul(x.a, y.b)));
    }
    return cMul(x, y);
  }
  function vDiv(x, y) {
    if (isDual(x) || isDual(y)) {
      x = toD(x); y = toD(y);
      var a = cDiv(x.a, y.a);
      if (cAbs(y.a) === 0) return d(cNaN(), cNaN());
      var b = cDiv(cSub(cMul(x.b, y.a), cMul(x.a, y.b)), cMul(y.a, y.a));
      return d(a, b);
    }
    return cDiv(x, y);
  }
  function vPow(x, y) {
    if (!isDual(x) && !isDual(y)) return cPow(x, y);
    if (isDual(x) && !isDual(y) && y.im === 0 && Math.abs(y.re - Math.round(y.re)) < 1e-12) {
      var n = Math.round(y.re);
      if (n === 0) return d(cOne(), cZero());
      var neg = n < 0;
      n = Math.abs(n);
      var res = d(cOne(), cZero());
      var base = x;
      while (n > 0) {
        if (n & 1) res = vMul(res, base);
        n = Math.floor(n / 2);
        if (n) base = vMul(base, base);
      }
      return neg ? vDiv(d(cOne(), cZero()), res) : res;
    }
    return vExp(vMul(y, vLog(x)));
  }

  function lift1(v, fc, dfc) {
    if (isDual(v)) {
      var fa = fc(v.a);
      var df = dfc(v.a);
      return d(fa, cMul(df, v.b));
    }
    return fc(v);
  }
  function vExp(v) { return lift1(v, cExp, cExp); }
  function vLog(v) { return lift1(v, cLog, function (z) { return cInv(z); }); }
  function vSqrt(v) {
    return lift1(v, cSqrt, function (z) { return cDiv(c(0.5, 0), cSqrt(z)); });
  }
  function vSin(v) { return lift1(v, cSin, cCos); }
  function vCos(v) { return lift1(v, cCos, function (z) { return cNeg(cSin(z)); }); }
  function vTan(v) { return lift1(v, cTan, function (z) { return cInv(cMul(cCos(z), cCos(z))); }); }
  function vSinh(v) { return lift1(v, cSinh, cCosh); }
  function vCosh(v) { return lift1(v, cCosh, cSinh); }
  function vTanh(v) { return lift1(v, cTanh, function (z) { var ch = cCosh(z); return cInv(cMul(ch, ch)); }); }
  function vAsin(v) {
    return lift1(v, cAsin, function (z) { return cInv(cSqrt(cSub(cOne(), cMul(z, z)))); });
  }
  function vAcos(v) {
    return lift1(v, cAcos, function (z) { return cNeg(cInv(cSqrt(cSub(cOne(), cMul(z, z))))); });
  }
  function vAtan(v) {
    return lift1(v, cAtan, function (z) { return cInv(cAdd(cOne(), cMul(z, z))); });
  }
  function vAsinh(v) {
    return lift1(v, cAsinh, function (z) { return cInv(cSqrt(cAdd(cOne(), cMul(z, z)))); });
  }
  function vAcosh(v) {
    return lift1(v, cAcosh, function (z) { return cInv(cSqrt(cSub(cMul(z, z), cOne()))); });
  }
  function vAtanh(v) {
    return lift1(v, cAtanh, function (z) { return cInv(cSub(cOne(), cMul(z, z))); });
  }
  function vErf(v) {
    var invSqrtPi = 2 / Math.sqrt(Math.PI);
    return lift1(v, cErf, function (z) { return cScale(cExp(cNeg(cMul(z, z))), invSqrtPi); });
  }
  function vGamma(v) {
    return lift1(v, gammaC, function (z) { return cMul(gammaC(z), digammaC(z)); });
  }
  function vDigamma(v) {
    return lift1(v, digammaC, function (z) { return polygammaC(1, z); });
  }
  function vZeta(v) {
    return lift1(v, zetaC, zetaDerivC);
  }
  function vErfc(v) {
    return lift1(v, function (z) { return cSub(cOne(), cErf(z)); },
      function (z) { return cNeg(cScale(cExp(cNeg(cMul(z, z))), 2 / Math.sqrt(Math.PI))); });
  }

  function polygammaArg(m, z) {
    if (isDual(m)) nfail('polygamma order cannot be a dual number');
    var mm = m.re;
    if (Math.abs(m.im) > 1e-12 || Math.abs(mm - Math.round(mm)) > 1e-12) nfail('polygamma order must be an integer');
    mm = Math.round(mm);
    return lift1(z, function (z2) { return polygammaC(mm, z2); },
      function (z2) { return polygammaC(mm + 1, z2); });
  }

  function polylogArg(s, z) {
    if (!isDual(s) && !isDual(z)) return polylogC(s, z);
    var sd = toD(s), zd = toD(z);
    var val = polylogC(sd.a, zd.a);
    var ds = cZero(), dz = cZero();
    if (cAbs(sd.b) > 0) {
      var h = 1e-5;
      ds = cScale(cSub(polylogC(cAdd(sd.a, c(h, 0)), zd.a), polylogC(cSub(sd.a, c(h, 0)), zd.a)), 1 / (2 * h));
    }
    if (cAbs(zd.b) > 0) {
      dz = cAbs(zd.a) < 1e-14 ? cOne() : cDiv(polylogC(cSub(sd.a, cOne()), zd.a), zd.a);
    }
    return d(val, cAdd(cMul(ds, sd.b), cMul(dz, zd.b)));
  }
  function clausenArg(s, z) {
    if (!isDual(s) && !isDual(z)) return clausenC(s, z);
    var sd = toD(s), zd = toD(z);
    var val = clausenC(sd.a, zd.a);
    var ds = cZero(), dz = cZero();
    if (cAbs(sd.b) > 0) {
      var h = 1e-5;
      ds = cScale(cSub(clausenC(cAdd(sd.a, c(h, 0)), zd.a), clausenC(cSub(sd.a, c(h, 0)), zd.a)), 1 / (2 * h));
    }
    if (cAbs(zd.b) > 0) {
      var iz = cMul(I, zd.a);
      var lp = polylogC(cSub(sd.a, cOne()), cExp(iz));
      var lm = polylogC(cSub(sd.a, cOne()), cExp(cNeg(iz)));
      dz = cScale(cAdd(lp, lm), 0.5);
    }
    return d(val, cAdd(cMul(ds, sd.b), cMul(dz, zd.b)));
  }

  function vAbs(x) {
    if (isDual(x)) {
      if (Math.abs(x.a.im) > 1e-12 || x.a.re === 0) nfail('abs is not differentiable at this dual number');
      return d(c(Math.abs(x.a.re), 0), c(x.b.re * Math.sign(x.a.re), 0));
    }
    return c(cAbs(x), 0);
  }
  function vArg(x) {
    if (isDual(x)) {
      var w = cDiv(x.b, x.a);
      return d(c(cArg(x.a), 0), c(w.im, 0));
    }
    return c(cArg(x), 0);
  }
  function vConj(x) {
    if (isDual(x)) return d(cConj(x.a), cConj(x.b));
    return cConj(x);
  }
  function vRealPart(x) {
    if (isDual(x)) return d(c(x.a.re, 0), c(x.b.re, 0));
    return c(x.re, 0);
  }
  function vImagPart(x) {
    if (isDual(x)) return d(c(x.a.im, 0), c(x.b.im, 0));
    return c(x.im, 0);
  }
  function vSign(x) {
    if (isDual(x)) {
      if (cAbs(x.a) === 0) nfail('sign is not defined for this dual number');
      if (Math.abs(x.a.im) > 1e-12) nfail('sign is not differentiable at this complex dual number');
      return d(cSgn(x.a), cZero());
    }
    return cSgn(x);
  }

  function vRealOnly(fn) {
    return function (x) {
      if (isDual(x)) {
        if (Math.abs(x.a.im) > 1e-12) nfail('This function needs a real number');
        return d(c(fn(x.a.re), 0), cZero());
      }
      if (Math.abs(x.im) > 1e-12) nfail('This function needs a real number');
      return c(fn(x.re), 0);
    };
  }

  /* ------------------------------------------------------------------ *
   * Engine string parser
   * ------------------------------------------------------------------ */

  function tokenizeEngine(src) {
    var tokens = [];
    var i = 0;
    var n = src.length;
    while (i < n) {
      var ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        var m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));
        if (!m) nfail('Bad number near "' + src.slice(i, i + 12) + '"');
        tokens.push({ t: 'num', v: Number(m[0]) });
        i += m[0].length;
        continue;
      }
      if (/[A-Za-z_\u0370-\u03FF]/.test(ch)) {
        var j = i + 1;
        while (j < n && /[A-Za-z0-9_\u0370-\u03FF]/.test(src[j])) j++;
        tokens.push({ t: 'id', v: src.slice(i, j) });
        i = j;
        continue;
      }
      if ('+-*/^(),'.indexOf(ch) >= 0) {
        tokens.push({ t: ch });
        i++;
        continue;
      }
      nfail('Unsupported symbol "' + ch + '"');
    }
    tokens.push({ t: 'eof' });
    return tokens;
  }

  function parseEngine(src) {
    var toks = tokenizeEngine(src || '');
    var p = 0;
    function peek() { return toks[p]; }
    function next() { return toks[p++]; }
    function expect(t) {
      if (!peek() || peek().t !== t) nfail('Expected "' + t + '"');
      return next();
    }
    function parseExpression() { return parseAdd(); }
    function parseAdd() {
      var node = parseMul();
      while (peek() && (peek().t === '+' || peek().t === '-')) {
        var op = next().t;
        node = { type: op === '+' ? 'add' : 'sub', left: node, right: parseMul() };
      }
      return node;
    }
    function parseMul() {
      var node = parseUnary();
      while (peek() && (peek().t === '*' || peek().t === '/')) {
        var op = next().t;
        node = { type: op === '*' ? 'mul' : 'div', left: node, right: parseUnary() };
      }
      return node;
    }
    function parseUnary() {
      if (peek() && (peek().t === '+' || peek().t === '-')) {
        var op = next().t;
        var arg = parseUnary();
        return op === '-' ? { type: 'neg', arg: arg } : arg;
      }
      return parsePower();
    }
    function parsePower() {
      var base = parsePrimary();
      if (peek() && peek().t === '^') {
        next();
        return { type: 'pow', base: base, exp: parseUnary() };
      }
      return base;
    }
    function parsePrimary() {
      var tok = peek();
      if (!tok) nfail('Unexpected end of expression');
      if (tok.t === 'num') { next(); return { type: 'num', value: tok.v }; }
      if (tok.t === 'id') {
        next();
        if (peek() && peek().t === '(') {
          next();
          var args = [];
          if (peek() && peek().t !== ')') {
            for (;;) {
              args.push(parseExpression());
              if (peek() && peek().t === ',') { next(); continue; }
              break;
            }
          }
          expect(')');
          return { type: 'call', name: tok.v, args: args };
        }
        return { type: 'var', name: tok.v };
      }
      if (tok.t === '(') {
        next();
        var inner = parseExpression();
        expect(')');
        return inner;
      }
      nfail('Unexpected token in expression');
    }
    var ast = parseExpression();
    if (peek() && peek().t !== 'eof') nfail('Unsupported notation in expression');
    return ast;
  }

  /* ------------------------------------------------------------------ *
   * Evaluate AST
   * ------------------------------------------------------------------ */

  function lookupVar(name, env) {
    if (env && Object.prototype.hasOwnProperty.call(env, name)) {
      var v = env[name];
      return typeof v === 'number' ? cFromReal(v) : v;
    }
    if (name === 'pi' || name === 'π') return c(Math.PI, 0);
    if (name === 'e') return c(Math.E, 0);
    if (name === 'i') return c(0, 1);
    if (name === 'Infinity' || name === 'inf' || name === 'infinity') return c(Infinity, 0);
    if (name === 'ε' || name === 'epsilon') return d(cZero(), cOne());
    if (name === 'true') return c(1, 0);
    if (name === 'false') return c(0, 0);
    nfail('Unknown variable "' + name + '"');
  }

  function applyFunction(name, args) {
    if (!args.length) nfail('Missing argument for ' + name);
    var a = args[0], b = args[1];
    switch (name) {
      case 'sin': return vSin(a);
      case 'cos': return vCos(a);
      case 'tan': return vTan(a);
      case 'csc': return vDiv(c(1, 0), vSin(a));
      case 'sec': return vDiv(c(1, 0), vCos(a));
      case 'cot': return vDiv(vCos(a), vSin(a));
      case 'sinh': return vSinh(a);
      case 'cosh': return vCosh(a);
      case 'tanh': return vTanh(a);
      case 'csch': return vDiv(c(1, 0), vSinh(a));
      case 'sech': return vDiv(c(1, 0), vCosh(a));
      case 'coth': return vDiv(vCosh(a), vSinh(a));
      case 'asin': case 'arcsin': return vAsin(a);
      case 'acos': case 'arccos': return vAcos(a);
      case 'atan': case 'arctan': return vAtan(a);
      case 'acsc': case 'arccsc': return vAsin(vDiv(c(1, 0), a));
      case 'asec': case 'arcsec': return vAcos(vDiv(c(1, 0), a));
      case 'acot': case 'arccot': return vAtan(vDiv(c(1, 0), a));
      case 'asinh': case 'arsinh': case 'arcsinh': return vAsinh(a);
      case 'acosh': case 'arcosh': case 'arccosh': return vAcosh(a);
      case 'atanh': case 'artanh': case 'arctanh': return vAtanh(a);
      case 'acsch': case 'arcsch': case 'arccsch': return vAsinh(vDiv(c(1, 0), a));
      case 'asech': case 'arsech': case 'arcsech': return vAcosh(vDiv(c(1, 0), a));
      case 'acoth': case 'arcoth': case 'arccoth': return vAtanh(vDiv(c(1, 0), a));
      case 'exp': return vExp(a);
      case 'log': case 'ln': return vLog(a);
      case 'log10': return vDiv(vLog(a), c(Math.LN10, 0));
      case 'sqrt': return vSqrt(a);
      case 'cbrt': return vPow(a, c(1 / 3, 0));
      case 'nthroot': return vPow(a, vDiv(cOne(), b || c(2, 0)));
      case 'abs': return vAbs(a);
      case 'sign': case 'signum': case 'sgn': return vSign(a);
      case 'arg': return vArg(a);
      case 'conjugate': case 'conj': return vConj(a);
      case 'realpart': case 're': case 'Re': return vRealPart(a);
      case 'imagpart': case 'im': case 'Im': return vImagPart(a);
      case 'gamma': return vGamma(a);
      case 'digamma': return vDigamma(a);
      case 'zeta': return vZeta(a);
      case 'erf': return vErf(a);
      case 'erfc': return vErfc(a);
      case 'factorial': return vGamma(vAdd(a, cOne()));
      case 'polygamma': return polygammaArg(a, b || cZero());
      case 'Li': return polylogArg(c(2, 0), a);
      case 'polylog': return polylogArg(a, b || cZero());
      case 'Cl': return clausenArg(c(2, 0), a);
      case 'clausen': return clausenArg(a, b || cZero());
      case 'primepi': return primePiC(a);
      case 'floor': return vRealOnly(Math.floor)(a);
      case 'ceil': return vRealOnly(Math.ceil)(a);
      case 'round': return vRealOnly(Math.round)(a);
      case 'min': return vRealOnly(function (x) { return Math.min(x, b.re); })(a);
      case 'max': return vRealOnly(function (x) { return Math.max(x, b.re); })(a);
      case 'mod': return vRealOnly(function (x) { return ((x % b.re) + b.re) % b.re; })(a);
      default:
        nfail('Unsupported function "' + name + '"');
    }
  }

  function evalAst(node, env) {
    switch (node.type) {
      case 'num': return cFromReal(node.value);
      case 'var': return lookupVar(node.name, env);
      case 'neg': return vNeg(evalAst(node.arg, env));
      case 'add': return vAdd(evalAst(node.left, env), evalAst(node.right, env));
      case 'sub': return vSub(evalAst(node.left, env), evalAst(node.right, env));
      case 'mul': return vMul(evalAst(node.left, env), evalAst(node.right, env));
      case 'div': return vDiv(evalAst(node.left, env), evalAst(node.right, env));
      case 'pow': return vPow(evalAst(node.base, env), evalAst(node.exp, env));
      case 'call': {
        var args = node.args.map(function (x) { return evalAst(x, env); });
        var out = applyFunction(node.name, args);
        if (node.name === 'primepi' && isDual(out)) return out;
        return out;
      }
      default: nfail('Bad expression node');
    }
  }

  function compile(engine) {
    var ast = parseEngine(engine);
    return function (env) { return evalAst(ast, env || {}); };
  }
  function evaluate(engine, env) {
    return evalAst(parseEngine(engine), env || {});
  }

  /* ------------------------------------------------------------------ *
   * Formatting
   * ------------------------------------------------------------------ */

  function fmtNum(x) {
    if (!isFinite(x)) return x > 0 ? 'Infinity' : (x < 0 ? '-Infinity' : 'NaN');
    if (Math.abs(x) < 1e-13) return '0';
    var abs = Math.abs(x);
    if (abs >= 1e12 || abs < 1e-6) {
      return Number(x.toPrecision(12)).toExponential().replace('e+', 'e');
    }
    return String(Number(x.toPrecision(12)));
  }

  function complexToText(z, threshold) {
    if (!z || !isFinite(z.re) || !isFinite(z.im)) return null;
    var eps = threshold === undefined ? 1e-11 : threshold;
    var scale = Math.max(1, Math.abs(z.re), Math.abs(z.im));
    var re = Math.abs(z.re) < eps * scale ? 0 : z.re;
    var im = Math.abs(z.im) < eps * scale ? 0 : z.im;
    if (re === 0 && im === 0) return '0';
    if (im === 0) return fmtNum(re);
    var imAbs = fmtNum(Math.abs(im));
    var imPart;
    if (imAbs === '1') imPart = 'i';
    else imPart = imAbs + 'i';
    if (re === 0) return (im < 0 ? '-' : '') + imPart;
    return fmtNum(re) + (im < 0 ? ' - ' : ' + ') + imPart;
  }

  function complexToEngine(z) {
    if (!z || !isFinite(z.re) || !isFinite(z.im)) return null;
    var scale = Math.max(1, Math.abs(z.re), Math.abs(z.im));
    var re = Math.abs(z.re) < 1e-12 * scale ? 0 : z.re;
    var im = Math.abs(z.im) < 1e-12 * scale ? 0 : z.im;
    if (re === 0 && im === 0) return '0';
    if (im === 0) return fmtNum(re);
    var imAbs = fmtNum(Math.abs(im));
    var imPart = (imAbs === '1' ? '' : imAbs + '*') + 'i';
    if (re === 0) return (im < 0 ? '-' : '') + imPart;
    return fmtNum(re) + (im < 0 ? '-' : '+') + imPart;
  }

  function complexToTex(z) {
    if (!z || !isFinite(z.re) || !isFinite(z.im)) return null;
    var scale = Math.max(1, Math.abs(z.re), Math.abs(z.im));
    var re = Math.abs(z.re) < 1e-11 * scale ? 0 : z.re;
    var im = Math.abs(z.im) < 1e-11 * scale ? 0 : z.im;
    if (re === 0 && im === 0) return '0';
    if (im === 0) return fmtNum(re);
    var imAbs = fmtNum(Math.abs(im));
    var imPart = (imAbs === '1' ? '' : imAbs) + 'i';
    if (re === 0) return (im < 0 ? '-' : '') + imPart;
    return fmtNum(re) + (im < 0 ? '-' : '+') + imPart;
  }

  function isZeroC(z) {
    var scale = Math.max(1, Math.abs(z.re), Math.abs(z.im));
    return Math.abs(z.re) < 1e-12 * scale && Math.abs(z.im) < 1e-12 * scale;
  }

  function dualToText(val) {
    var a = complexToText(val.a);
    var b = complexToText(val.b);
    if (a === null || b === null) return null;
    if (b === '0') return a;
    var neg = b.charAt(0) === '-';
    var bRest = neg ? b.slice(1) : b;
    if (bRest.indexOf(' + ') >= 0 || bRest.indexOf(' - ') >= 0) bRest = '(' + bRest + ')';
    var bPart = (bRest === '1' ? '' : (bRest === '-1' ? '-' : bRest)) + 'ε';
    if (a === '0') return (neg ? '-' : '') + bPart;
    return a + (neg ? ' - ' : ' + ') + bPart;
  }

  root.MathpadNum = {
    c: c,
    cFromReal: cFromReal,
    isC: isC,
    isDual: isDual,
    cIsFinite: cIsFinite,
    cAdd: cAdd,
    cSub: cSub,
    cMul: cMul,
    cDiv: cDiv,
    cNeg: cNeg,
    cScale: cScale,
    cAbs: cAbs,
    cArg: cArg,
    cConj: cConj,
    cExp: cExp,
    cLog: cLog,
    cPow: cPow,
    cSqrt: cSqrt,
    cSin: cSin,
    cCos: cCos,
    cTan: cTan,
    cSinh: cSinh,
    cCosh: cCosh,
    cTanh: cTanh,
    cAsin: cAsin,
    cAcos: cAcos,
    cAtan: cAtan,
    cAsinh: cAsinh,
    cAcosh: cAcosh,
    cAtanh: cAtanh,
    cErf: cErf,
    gammaC: gammaC,
    digammaC: digammaC,
    polygammaC: polygammaC,
    zetaC: zetaC,
    zetaDerivC: zetaDerivC,
    polylogC: polylogC,
    clausenC: clausenC,
    primePiC: primePiC,
    tanhSinhFiniteC: tanhSinhFiniteC,
    tanhSinhInfiniteC: tanhSinhInfiniteC,
    d: d,
    toD: toD,
    vAdd: vAdd,
    vSub: vSub,
    vNeg: vNeg,
    vMul: vMul,
    vDiv: vDiv,
    vPow: vPow,
    vExp: vExp,
    vLog: vLog,
    parseEngine: parseEngine,
    compile: compile,
    evaluate: evaluate,
    formatComplex: complexToText,
    complexToEngine: complexToEngine,
    complexToTex: complexToTex,
    dualToText: dualToText,
    isZeroC: isZeroC,
    fmtNum: fmtNum,
    _primePi: null
  };
})(typeof window !== 'undefined' ? window : globalThis);
