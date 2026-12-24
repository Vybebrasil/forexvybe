// Contas dos indicadores: funções puras. Devolvem uma lista do tamanho das barras, com null onde ainda não há valor.

// ---------------------------------------------------------------- contas
export const media = (v, n) => {
  const o = Array(v.length).fill(null); let s = 0, c = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] == null) { s = 0; c = 0; continue; }
    s += v[i]; c++;
    if (c > n) { s -= v[i - n]; c = n; }
    if (c === n) o[i] = s / n;
  }
  return o;
};
/** Média que começa na média simples dos n primeiros e segue com peso k (k = 2/(n+1) na EMA, 1/n na de Wilder). */
export const suave = (v, n, k) => {
  const o = Array(v.length).fill(null); let s = 0, c = 0, a = null;
  for (let i = 0; i < v.length; i++) {
    if (v[i] == null) continue;
    if (a == null) { s += v[i]; if (++c === n) o[i] = a = s / n; }
    else o[i] = a = v[i] * k + a * (1 - k);
  }
  return o;
};
export const mme = (v, n) => suave(v, n, 2 / (n + 1));
export const wilder = (v, n) => suave(v, n, 1 / n);
export const C = (b) => b.map((x) => x.close);
export const janela = (b, n, f) => b.map((_, i) => (i < n - 1 ? null : f(b.slice(i - n + 1, i + 1))));
export const topo = (s) => Math.max(...s.map((x) => x.high)), fundo = (s) => Math.min(...s.map((x) => x.low));

export function ifr(b, n) {
  const g = [null], p = [null];
  for (let i = 1; i < b.length; i++) { const d = b[i].close - b[i - 1].close; g.push(Math.max(d, 0)); p.push(Math.max(-d, 0)); }
  const G = wilder(g, n), P = wilder(p, n);
  return G.map((x, i) => (x == null ? null : P[i] === 0 ? (x === 0 ? 50 : 100) : 100 - 100 / (1 + x / P[i])));
}
export const tr = (b) => b.map((x, i) => (i ? Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)) : x.high - x.low));
export const atr = (b, n) => wilder(tr(b), n);
export function macd(b, r, l, s) {
  const R = mme(C(b), r), L = mme(C(b), l), m = R.map((x, i) => (x == null || L[i] == null ? null : x - L[i])), S = mme(m, s);
  return { linha: m, sinal: S, barra: m.map((x, i) => (x == null || S[i] == null ? null : x - S[i])) };
}
export function estocastico(b, n, k, d) {
  const bruto = janela(b, n, (s) => { const h = topo(s), l = fundo(s); return h === l ? 50 : (s[s.length - 1].close - l) / (h - l) * 100; });
  const K = media(bruto, k);
  return { k: K, d: media(K, d) };
}
export function adx(b, n) {
  const mais = [null], menos = [null], t = tr(b); t[0] = null;
  for (let i = 1; i < b.length; i++) {
    const a = b[i].high - b[i - 1].high, d = b[i - 1].low - b[i].low;
    mais.push(a > d && a > 0 ? a : 0); menos.push(d > a && d > 0 ? d : 0);
  }
  const T = wilder(t, n), A = wilder(mais, n), D = wilder(menos, n);
  const pm = A.map((x, i) => (x == null || !T[i] ? null : 100 * x / T[i])), pn = D.map((x, i) => (x == null || !T[i] ? null : 100 * x / T[i]));
  return { adx: wilder(pm.map((x, i) => (x == null ? null : x + pn[i] === 0 ? 0 : 100 * Math.abs(x - pn[i]) / (x + pn[i]))), n), mais: pm, menos: pn };
}
export function bollinger(b, n, m) {
  const v = C(b), M = media(v, n);
  const dp = M.map((x, i) => (x == null ? null : Math.sqrt(v.slice(i - n + 1, i + 1).reduce((s, y) => s + (y - x) ** 2, 0) / n)));
  return { meio: M, cima: M.map((x, i) => (x == null ? null : x + m * dp[i])), baixo: M.map((x, i) => (x == null ? null : x - m * dp[i])) };
}
export const donchian = (b, n) => { const c = janela(b, n, topo), d = janela(b, n, fundo); return { cima: c, baixo: d, meio: c.map((x, i) => (x == null ? null : (x + d[i]) / 2)) }; };
export function supertrend(b, n, m) {
  const A = atr(b, n), o = [], dir = []; let up = null, dn = null, d = 1;
  for (let i = 0; i < b.length; i++) {
    if (A[i] == null) { o.push(null); dir.push(0); continue; }
    const h = (b[i].high + b[i].low) / 2, c1 = i ? b[i - 1].close : b[i].close;
    let nu = h - m * A[i], nd = h + m * A[i];
    if (up != null && c1 > up) nu = Math.max(nu, up);
    if (dn != null && c1 < dn) nd = Math.min(nd, dn);
    if (up != null) d = d === -1 && b[i].close > dn ? 1 : d === 1 && b[i].close < up ? -1 : d;
    up = nu; dn = nd; o.push(d === 1 ? up : dn); dir.push(d);
  }
  return { linha: o, dir };
}
/** O dia do forex vira às 17h de Nova York (meia-noite no relógio da corretora). */
export const fNY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const diaCache = new Map();
export const diaForex = (t) => { const h = Math.floor(t / 3600); if (!diaCache.has(h)) diaCache.set(h, fNY.format(new Date((h * 3600 + 7 * 3600) * 1000))); return diaCache.get(h); };
export function vwap(b, dia = diaForex) {
  let pv = 0, vv = 0, d = null, primeiro = true;
  return b.map((x) => {
    const k = dia(x.time);
    if (k !== d) { if (d != null) primeiro = false; d = k; pv = vv = 0; }
    const v = x.volume || 1; pv += (x.high + x.low + x.close) / 3 * v; vv += v;
    return primeiro ? null : pv / vv;      // o primeiro dia carregado vem cortado: a conta sairia errada
  });
}

/** Ponderada: a barra mais nova pesa n, a mais velha pesa 1. */
export const mmp = (v, n) => v.map((_, i) => { if (i < n - 1) return null; let s = 0; for (let k = 0; k < n; k++) { const x = v[i - k]; if (x == null) return null; s += x * (n - k); } return s / (n * (n + 1) / 2); });
export function hull(v, n) { const a = mmp(v, Math.max(1, Math.round(n / 2))), b = mmp(v, n); return mmp(a.map((x, i) => (x == null || b[i] == null ? null : 2 * x - b[i])), Math.max(1, Math.round(Math.sqrt(n)))); }
export const V = (b) => b.map((x) => x.volume || 0), tip = (x) => (x.high + x.low + x.close) / 3;
export const mmv = (b, n) => janela(b, n, (s) => { let p = 0, q = 0; for (const x of s) { const v = x.volume || 1; p += x.close * v; q += v; } return p / q; });
/** SAR parabólico de Wilder: devolve o ponto e o lado (1 = abaixo do preço). */
export function sar(b, passo, max) {
  const o = [], dir = []; if (b.length < 2) return { linha: b.map(() => null), dir: b.map(() => 0) };
  let d = b[1].close >= b[0].close ? 1 : -1, ep = d === 1 ? b[0].high : b[0].low, s = d === 1 ? b[0].low : b[0].high, f = passo;
  o.push(null); dir.push(0);
  for (let i = 1; i < b.length; i++) {
    s += f * (ep - s);
    const a = b[i - 1], c = b[Math.max(0, i - 2)];
    s = d === 1 ? Math.min(s, a.low, c.low) : Math.max(s, a.high, c.high);
    if (d === 1 ? b[i].low < s : b[i].high > s) { s = ep; d = -d; ep = d === 1 ? b[i].high : b[i].low; f = passo; }
    else if (d === 1 ? b[i].high > ep : b[i].low < ep) { ep = d === 1 ? b[i].high : b[i].low; f = Math.min(max, f + passo); }
    o.push(s); dir.push(d);
  }
  return { linha: o, dir };
}
export function keltner(b, n, m) { const M = mme(C(b), n), A = atr(b, n), f = (k) => M.map((x, i) => (x == null || A[i] == null ? null : x + k * m * A[i])); return { meio: M, cima: f(1), baixo: f(-1) }; }
export const cci = (b, n) => janela(b, n, (s) => { const t = s.map(tip), m = t.reduce((a, x) => a + x, 0) / n, d = t.reduce((a, x) => a + Math.abs(x - m), 0) / n; return d ? (t[n - 1] - m) / (0.015 * d) : 0; });
export const williams = (b, n) => janela(b, n, (s) => { const h = topo(s), l = fundo(s); return h === l ? -50 : -100 * (h - s[n - 1].close) / (h - l); });
export const roc = (b, n) => b.map((x, i) => (i < n ? null : (x.close / b[i - n].close - 1) * 100));
export const obv = (b) => { let s = 0; return b.map((x, i) => (s += i ? Math.sign(x.close - b[i - 1].close) * (x.volume || 0) : 0)); };
export function mfi(b, n) {
  const f = b.map((x, i) => (i ? Math.sign(tip(x) - tip(b[i - 1])) * tip(x) * (x.volume || 0) : 0));
  return b.map((_, i) => { if (i < n) return null; let p = 0, q = 0; for (let k = i - n + 1; k <= i; k++) f[k] > 0 ? (p += f[k]) : (q -= f[k]); return p + q === 0 ? 50 : 100 * (p / (p + q)); });
}
export function aroon(b, n) {
  const f = (melhor) => b.map((_, i) => { if (i < n) return null; let k = i - n; for (let j = k + 1; j <= i; j++) if (melhor(b[j], b[k])) k = j; return 100 * (n - (i - k)) / n; });
  return { cima: f((x, y) => x.high >= y.high), baixo: f((x, y) => x.low <= y.low) };
}
/** Máxima, mínima e fechamento do dia anterior viram os níveis de hoje. O primeiro dia carregado fica de fora: vem cortado. */
export function pivos(b, dia = diaForex) {
  const o = { p: [], r1: [], s1: [], r2: [], s2: [] }; let d = null, at = null, ant = null, n = 0;
  for (const x of b) {
    const k = dia(x.time);
    if (k !== d) { ant = n > 1 ? at : null; d = k; n++; at = { h: x.high, l: x.low, c: x.close }; }
    else { at.h = Math.max(at.h, x.high); at.l = Math.min(at.l, x.low); at.c = x.close; }
    const P = ant && (ant.h + ant.l + ant.c) / 3, a = ant && ant.h - ant.l;
    o.p.push(P); o.r1.push(ant && 2 * P - ant.l); o.s1.push(ant && 2 * P - ant.h); o.r2.push(ant && P + a); o.s2.push(ant && P - a);
  }
  return o;
}
