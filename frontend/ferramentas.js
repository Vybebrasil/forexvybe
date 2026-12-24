// Ferramentas de planejar e medir no gráfico: caixa de posição, Fibonacci, VWAP ancorada e perfil de volume. Só desenham: nenhuma manda ordem.
export const NOVAS = ["compra", "venda", "fib", "vwap", "perfil"];
const VERDE = "#17795a", VERM = "#b3382f", AZUL = "#3b74b8", NIVEIS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618];

/** Caixa nova no ponto clicado: stop pelo tamanho médio das velas e alvo de duas vezes o stop. */
export function novaPosicao(d, dir, p) {
  const u = d.bars.slice(-15), atr = u.reduce((s, b) => s + b.high - b.low, 0) / u.length, r = Math.max(atr * 1.5, 10 ** -d.digits * 50);
  const v = (x) => +x.toFixed(d.digits), l = d._timeToLogical(p.time);
  return { type: "pos", dir, color: AZUL, p1: p, p2: { time: d._logicalToTime(l + 30), price: v(p.price + dir * 2 * r) }, stop: v(p.price - dir * r) };
}
/** O que aconteceria com essa ordem, dentro do tempo da caixa. A vela que toca stop e alvo conta como stop. */
export function resultadoPos(it, bars) {
  let dentro = false;
  for (const b of bars) {
    if (b.time < it.p1.time) continue;
    if (b.time > it.p2.time) return dentro ? "tempo" : "sem_entrada";
    if (!dentro && b.low <= it.p1.price && b.high >= it.p1.price) dentro = true;
    if (!dentro) continue;
    if (it.dir === 1 ? b.low <= it.stop : b.high >= it.stop) return "stop";
    if (it.dir === 1 ? b.high >= it.p2.price : b.low <= it.p2.price) return "alvo";
  }
  return dentro ? "aberta" : "espera";
}
/** Preço médio negociado desde a vela marcada, pesado pelo volume do MT5 (número de mudanças de preço). */
export function vwap(bars, t) {
  if (!bars.length || t < bars[0].time) return [];
  let pv = 0, v = 0; const out = [];
  for (const b of bars) { if (b.time < t) continue; const q = b.volume || 1; pv += (b.high + b.low + b.close) / 3 * q; v += q; out.push([b.time, pv / v]); }
  return out;
}
/** Volume de cada vela espalhado entre a mínima e a máxima dela, em 28 faixas. */
export function perfil(bars, t0, t1) {
  if (!bars.length || t0 < bars[0].time) return null;
  const u = bars.filter((b) => b.time >= t0 && b.time <= t1); if (u.length < 2) return null;
  const lo = Math.min(...u.map((b) => b.low)), hi = Math.max(...u.map((b) => b.high)), N = 28, h = (hi - lo) / N; if (!(h > 0)) return null;
  const v = Array(N).fill(0);
  for (const b of u) {
    const a = Math.max(0, Math.min(N - 1, Math.floor((b.low - lo) / h))), z = Math.max(a, Math.min(N - 1, Math.floor((b.high - lo) / h)));
    for (let i = a; i <= z; i++) v[i] += (b.volume || 1) / (z - a + 1);
  }
  const m = Math.max(...v), poc = v.indexOf(m);
  return { lo, h, v, m, poc: lo + (poc + 0.5) * h };
}
const guarda = new WeakMap();
function memo(d, it, chave, fn) {
  const u = d.bars.at(-1), k = `${chave}|${d.sec}|${d.bars.length}|${d.bars[0].time}|${u.time}|${u.close}|${u.volume}`, g = guarda.get(it);
  if (g?.k === k) return g.v;
  const v = fn(); guarda.set(it, { k, v }); return v;
}
const linhaVwap = (d, it) => memo(d, it, it.p1.time, () => vwap(d.bars, it.p1.time));
const X = (d, t) => d.chart.timeScale().logicalToCoordinate(d._timeToLogical(t)), Y = (d, p) => d.series.priceToCoordinate(p);
const caixa = (d, it) => { const a = X(d, it.p1.time), b = X(d, it.p2.time); return { x0: Math.min(a, b), x1: Math.max(a, b), ye: Y(d, it.p1.price), ya: Y(d, it.p2.price), ys: Y(d, it.stop) }; };

/** Parte do desenho debaixo do mouse, ou null. */
export function pega(d, it, x, y, sel) {
  const T = 6;
  if (it.type === "pos") {
    const g = caixa(d, it); if ([g.ye, g.ya, g.ys].some((v) => v == null)) return null;
    if (sel && it._levar && x >= it._levar[0] && x <= it._levar[2] && y >= it._levar[1] && y <= it._levar[3]) return "levar";
    if (x < g.x0 - T || x > g.x1 + T) return null;
    if (Math.abs(y - g.ya) < T) return "alvo"; if (Math.abs(y - g.ys) < T) return "stop";
    if (Math.abs(x - g.x1) < T && y > Math.min(g.ya, g.ys) && y < Math.max(g.ya, g.ys)) return "largura";
    if (Math.abs(y - g.ye) < T) return "entrada";
    return y > Math.min(g.ya, g.ys) && y < Math.max(g.ya, g.ys) ? "body" : null;
  }
  if (it.type === "vwap") {
    const l = linhaVwap(d, it); if (!l.length) return null;
    if (Math.hypot(x - X(d, l[0][0]), y - Y(d, l[0][1])) < 9) return "p1";
    const t = d._logicalToTime(d.chart.timeScale().coordinateToLogical(x)), q = l.find((v) => v[0] >= t);
    return q && x >= X(d, l[0][0]) && Math.abs(Y(d, q[1]) - y) < T ? "p1" : null;
  }
  const a = d._xy(it.p1), b = d._xy(it.p2); if (!a || !b) return null;
  if (it.type === "fib") {
    for (const [k, p] of [["p1", a], ["p2", b]]) if (Math.hypot(x - p.x, y - p.y) < 9) return k;
    return x >= Math.min(a.x, b.x) && NIVEIS.some((n) => Math.abs(y - (b.y + (a.y - b.y) * n)) < 4) ? "body" : null;
  }
  const p = memo(d, it, `${it.p1.time}|${it.p2.time}`, () => perfil(d.bars, Math.min(it.p1.time, it.p2.time), Math.max(it.p1.time, it.p2.time))); if (!p) return null;
  const y0 = Y(d, p.lo + p.h * p.v.length), y1 = Y(d, p.lo);
  if (y < y0 - T || y > y1 + T) return null;
  if (Math.abs(x - a.x) < T) return "p1"; if (Math.abs(x - b.x) < T) return "p2";
  return Math.abs(y - Y(d, p.poc)) < T && x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x) ? "body" : null;
}
/** Puxa uma parte da caixa de posição. O alvo e o stop nunca passam para o lado errado da entrada. */
export function puxaPos(d, it, h, o, ini, p) {
  const dif = p.price - ini.price, min = 10 ** -d.digits * 10, v = (x) => +x.toFixed(d.digits), lado = (x, s) => v(s > 0 ? Math.max(x, it.p1.price + min) : Math.min(x, it.p1.price - min));
  if (h === "alvo") it.p2 = { ...it.p2, price: lado(o.p2.price + dif, it.dir) };
  else if (h === "stop") it.stop = lado(o.stop + dif, -it.dir);
  else if (h === "largura") it.p2 = { ...it.p2, time: Math.max(o.p2.time + p.time - ini.time, it.p1.time + d.sec * 3) };
  else if (h === "entrada") { const a = Math.min(it.p2.price, it.stop) + min, b = Math.max(it.p2.price, it.stop) - min; it.p1 = { ...it.p1, price: v(Math.max(a, Math.min(b, o.p1.price + dif))) }; }
  else { const dt = p.time - ini.time, dp = p.price - ini.price; it.p1 = { time: o.p1.time + dt, price: v(o.p1.price + dp) }; it.p2 = { time: o.p2.time + dt, price: v(o.p2.price + dp) }; it.stop = v(o.stop + dp); }
}

export function desenha(d, it, pane, sel) {
  const css = getComputedStyle(document.documentElement), tom = (n, p) => css.getPropertyValue(n).trim() || p, fundo = tom("--surface", "#fff");
  const c = d.ctx, ponto = (x, y, cor) => { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fillStyle = "#fff"; c.fill(); c.strokeStyle = cor; c.lineWidth = 1.5; c.stroke(); };
  const pilula = (txt, xc, y, cor, letra = "#fff") => { d._fonte(600, 12); const w = c.measureText(txt).width + 16, x = Math.max(4, Math.min(pane.w - w - 4, xc - w / 2)), q = Math.max(2, Math.min(pane.h - 22, y)); c.fillStyle = cor; c.beginPath(); c.roundRect(x, q, w, 20, 4); c.fill(); c.fillStyle = letra; c.fillText(txt, x + 8, q + 14); return [x, q, x + w, q + 20]; };
  if (it.type === "pos") {
    const g = caixa(d, it); if ([g.ye, g.ya, g.ys, g.x0].some((v) => v == null)) return;
    const w = g.x1 - g.x0, xc = (g.x0 + g.x1) / 2, t = d.textoPos?.(it) || {}, cima = g.ya < g.ye;
    c.globalAlpha = 0.16; c.fillStyle = VERDE; c.fillRect(g.x0, Math.min(g.ya, g.ye), w, Math.abs(g.ya - g.ye)); c.fillStyle = VERM; c.fillRect(g.x0, Math.min(g.ys, g.ye), w, Math.abs(g.ys - g.ye)); c.globalAlpha = 1;
    for (const [y, cor] of [[g.ya, VERDE], [g.ys, VERM], [g.ye, AZUL]]) { c.strokeStyle = cor; c.lineWidth = 1.5; c.beginPath(); c.moveTo(g.x0, y); c.lineTo(g.x1, y); c.stroke(); }
    if (sel) for (const [x, y, cor] of [[g.x0, g.ya, VERDE], [g.x0, g.ys, VERM], [g.x0, g.ye, AZUL], [g.x1, g.ye, AZUL]]) ponto(x, y, cor);
    pilula(t.alvo || "Alvo", xc, cima ? g.ya - 23 : g.ya + 3, VERDE); pilula(t.stop || "Stop", xc, cima ? g.ys + 3 : g.ys - 23, VERM);
    pilula(t.meio || "", xc, g.ye - 10, AZUL);
    if (t.res) { const [tx, cor] = t.res; d._fonte(600, 12); c.textAlign = "center"; c.fillStyle = cor === 1 ? tom("--green", VERDE) : cor === -1 ? tom("--red", VERM) : tom("--text-2", "#777"); if (Math.abs(g.ya - g.ye) > 46) { c.lineWidth = 4; c.strokeStyle = fundo; c.strokeText(tx, xc, (g.ya + g.ye) / 2 + 4); c.fillText(tx, xc, (g.ya + g.ye) / 2 + 4); } c.textAlign = "left"; }
    if (it._levar) it._levar = null;
    if (sel) {
      Object.defineProperty(it, "_levar", { value: pilula("Levar para a boleta", xc, cima ? g.ys + 27 : g.ys - 47, tom("--text", "#1d2025"), fundo), enumerable: false, configurable: true, writable: true });
    }
    return;
  }
  if (it.type === "vwap") {
    const l = linhaVwap(d, it); if (!l.length) return;
    c.strokeStyle = it.color; c.lineWidth = sel ? 2.5 : 1.8; c.beginPath(); let ult = null;
    l.forEach(([t, p], i) => { const x = X(d, t), y = Y(d, p); if (x == null || y == null) return; ult = [x, y]; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
    ponto(X(d, l[0][0]), Y(d, l[0][1]), it.color);
    if (ult) { d._fonte(500, 11.5); c.fillStyle = it.color; c.fillText(`VWAP ${l.at(-1)[1].toFixed(d.digits)}`, Math.min(ult[0] + 6, pane.w - 100), ult[1] + 14); }
    return;
  }
  const a = d._xy(it.p1), b = d._xy(it.p2); if (!a || !b) return;
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
  if (it.type === "fib") {
    c.strokeStyle = it.color; c.globalAlpha = 0.5; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]);
    d._fonte(500, 11.5);
    for (const n of NIVEIS) {
      const p = it.p2.price + (it.p1.price - it.p2.price) * n, y = Y(d, p); if (y == null) continue;
      c.globalAlpha = [0, 0.5, 0.618, 1].includes(n) ? 0.95 : 0.5; c.lineWidth = n === 0.618 || n === 0.5 ? 1.5 : 1; c.strokeStyle = c.fillStyle = it.color;
      c.beginPath(); c.moveTo(x0, y); c.lineTo(pane.w, y); c.stroke(); c.fillText(`${(n * 100).toFixed(1).replace(".0", "").replace(".", ",")}%  ${p.toFixed(d.digits)}`, Math.max(x0, 0) + 4, y - 4);
    }
    c.globalAlpha = 1;
  } else {
    const p = memo(d, it, `${it.p1.time}|${it.p2.time}`, () => perfil(d.bars, Math.min(it.p1.time, it.p2.time), Math.max(it.p1.time, it.p2.time)));
    if (!p) { if (sel) { c.globalAlpha = 0.12; c.fillStyle = it.color; c.fillRect(x0, 0, x1 - x0, pane.h); c.globalAlpha = 1; } return; }
    const topo = Y(d, p.lo + p.h * p.v.length), base = Y(d, p.lo); if (topo == null || base == null) return;
    c.fillStyle = it.color;
    p.v.forEach((v, i) => { const y = Y(d, p.lo + p.h * (i + 1)), h = Y(d, p.lo + p.h * i) - y; c.globalAlpha = v === p.m ? 0.6 : 0.26; c.fillRect(x0, y + 0.5, (x1 - x0) * 0.6 * v / p.m, Math.max(1, h - 1)); });
    c.globalAlpha = 0.5; c.strokeStyle = it.color; c.lineWidth = 1; c.strokeRect(x0, topo, x1 - x0, base - topo);
    const y = Y(d, p.poc); c.globalAlpha = 1; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
    d._fonte(500, 11.5); c.fillText(`mais negociado ${p.poc.toFixed(d.digits)}`, x1 + 6, y + 4);
  }
  if (sel) for (const p of [a, b]) ponto(p.x, p.y, it.color);
}
