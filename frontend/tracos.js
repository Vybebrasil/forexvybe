// Traços livres do gráfico: reta, linha vertical, seta, canal, elipse, pincel e projeção de Fibonacci. Só desenham.
export const TRACOS = new Set(["reta", "vline", "seta", "canal", "elipse", "pincel", "fibext"]);
/** Estes pedem três cliques. */
export const TRES = new Set(["canal", "fibext"]);
const PROJ = [0, 0.618, 1, 1.272, 1.618, 2];

const X = (d, t) => d.chart.timeScale().logicalToCoordinate(d._timeToLogical(t)), Y = (d, p) => d.series.priceToCoordinate(p);
/** Os dois pontos onde a reta que passa por a e b sai da tela. */
export function ate(a, b, w, h) {
  if (Math.abs(b.x - a.x) < 1e-6) return [{ x: a.x, y: 0 }, { x: a.x, y: h }];
  const m = (b.y - a.y) / (b.x - a.x); return [{ x: 0, y: a.y - m * a.x }, { x: w, y: a.y + m * (w - a.x) }];
}
export function dist(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L)) : 0;
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}
/** Preços da projeção: o tamanho do movimento 1→2 medido a partir do ponto 3. */
export const projecoes = (it) => PROJ.map((n) => [n, it.p3.price + (it.p2.price - it.p1.price) * n]);
const pts = (d, it) => ["p1", "p2", "p3"].map((k) => it[k] && d._xy(it[k]));
/** A segunda linha do canal: paralela à primeira, passando pela altura do ponto 3. */
function paralela(a, b, c) {
  const m = Math.abs(b.x - a.x) < 1e-6 ? 0 : (b.y - a.y) / (b.x - a.x), q = c.y - (a.y + m * (c.x - a.x));
  return [{ x: a.x, y: a.y + q }, { x: b.x, y: b.y + q }];
}

export function pegaTraco(d, it, x, y) {
  const T = 6, pane = d._pane();
  if (it.type === "pincel") {
    const p = it.pts.map(([t, v]) => ({ x: X(d, t), y: Y(d, v) }));
    for (let i = 1; i < p.length; i++) if (dist(x, y, p[i - 1], p[i]) < T) return "body";
    return null;
  }
  const [a, b, c] = pts(d, it); if (!a) return null;
  if (it.type === "vline") return Math.abs(x - a.x) < T ? "body" : null;
  for (const [k, p] of [["p1", a], ["p2", b], ["p3", c]]) if (p && Math.hypot(x - p.x, y - p.y) < 9) return k;
  if (!b) return null;
  if (it.type === "reta") return dist(x, y, ...ate(a, b, pane.w, pane.h)) < T ? "body" : null;
  if (it.type === "seta") return dist(x, y, a, b) < T ? "body" : null;
  if (it.type === "canal") return dist(x, y, a, b) < T || (c && dist(x, y, ...paralela(a, b, c)) < T) ? "body" : null;
  if (it.type === "elipse") {
    const rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2; if (rx < 2 || ry < 2) return dist(x, y, a, b) < T ? "body" : null;
    const r = Math.hypot((x - (a.x + b.x) / 2) / rx, (y - (a.y + b.y) / 2) / ry); return Math.abs(r - 1) * Math.min(rx, ry) < T ? "body" : null;
  }
  if (!c) return null;
  return dist(x, y, a, b) < T || dist(x, y, b, c) < T || (x >= c.x && projecoes(it).some(([, p]) => Math.abs(y - Y(d, p)) < 4)) ? "body" : null;
}

export function desenhaTraco(d, it, pane, sel) {
  const c = d.ctx, linha = (a, b) => { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); };
  const ponto = (p) => { c.beginPath(); c.arc(p.x, p.y, 4, 0, 7); c.fillStyle = "#fff"; c.fill(); c.lineWidth = 1.5; c.stroke(); };
  c.strokeStyle = c.fillStyle = it.color; c.lineWidth = (it.esp || 1.5) + (sel ? 0.5 : 0); c.setLineDash(it.trac ? [6, 4] : []);
  if (it.type === "pincel") {
    c.lineJoin = c.lineCap = "round"; c.beginPath();
    it.pts.forEach(([t, v], i) => { const x = X(d, t), y = Y(d, v); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke(); c.setLineDash([]); c.lineJoin = "miter"; c.lineCap = "butt"; return;
  }
  const [a, b, p3] = pts(d, it);
  if (!a || (!b && it.type !== "vline")) { c.setLineDash([]); return; }
  if (it.type === "vline") {
    linha({ x: a.x, y: 0 }, { x: a.x, y: pane.h }); c.setLineDash([]);
    if (d.textoHora) { d._fonte(500, 11.5); c.fillText(d.textoHora(it.p1.time), Math.min(a.x + 5, pane.w - 80), pane.h - 40); }
    return;
  }
  if (it.type === "reta") linha(...ate(a, b, pane.w, pane.h));
  else if (it.type === "seta") {
    linha(a, b); c.setLineDash([]); const g = Math.atan2(b.y - a.y, b.x - a.x), n = 9 + (it.esp || 1.5) * 2;
    if (Math.hypot(b.x - a.x, b.y - a.y) > 4) { c.beginPath(); c.moveTo(b.x, b.y); for (const q of [0.42, -0.42]) c.lineTo(b.x - n * Math.cos(g + q), b.y - n * Math.sin(g + q)); c.closePath(); c.fill(); }
  } else if (it.type === "elipse") {
    c.beginPath(); c.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
    c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 1; c.stroke();
  } else if (it.type === "canal") {
    linha(a, b);
    if (p3) {
      const [e, f] = paralela(a, b, p3); linha(e, f);
      c.globalAlpha = 0.1; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(f.x, f.y); c.lineTo(e.x, e.y); c.closePath(); c.fill();
      c.globalAlpha = 0.6; c.lineWidth = 1; c.setLineDash([4, 4]); linha({ x: a.x, y: (a.y + e.y) / 2 }, { x: b.x, y: (b.y + f.y) / 2 }); c.globalAlpha = 1;
    }
  } else {
    c.globalAlpha = 0.5; c.lineWidth = 1; c.setLineDash([4, 4]); linha(a, b);
    if (p3) {
      linha(b, p3); c.setLineDash([]); d._fonte(500, 11.5);
      for (const [n, v] of projecoes(it)) {
        const y = Y(d, v); if (y == null) continue;
        c.globalAlpha = n === 1 || n === 1.618 ? 0.95 : 0.55; c.lineWidth = it.esp || (n === 1 ? 1.5 : 1); linha({ x: p3.x, y }, { x: pane.w, y });
        c.fillText(`${(n * 100).toFixed(1).replace(".0", "").replace(".", ",")}%  ${v.toFixed(d.digits)}`, Math.max(p3.x, 0) + 6, y - 4);
      }
    }
    c.globalAlpha = 1;
  }
  c.setLineDash([]);
  if (sel) for (const p of [a, b, p3]) if (p) ponto(p);
}
