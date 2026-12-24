// Mede Smart Money, Elliott e divergência com as MESMAS contas do gráfico (frontend/estudos.js). Chamado por mede_estudos.py.
// Regra fixada antes de rodar, igual à de mede_marcas.py: entra na abertura seguinte à barra em que a marca já dava para ver;
// stop no extremo + 0,1 ATR; alvo igual ao risco; no máximo 100 barras; uma posição por vez em cada tipo; stop menor que 0,3 ATR: sem trade.
// Barra que toca os dois conta como stop. É medida de leitura, não seleção de estratégia.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const [entrada, saida, contas, estudos] = process.argv.slice(2);
const { atr } = await import(pathToFileURL(contas)), { smartMoney, elliott, divergencias } = await import(pathToFileURL(estudos));
const sair = (b, k, d, ent, stop, alvo) => {
  const R = Math.abs(ent - stop);
  for (let i = k; i < Math.min(b.length, k + 101); i++) {
    const x = b[i];
    if (d === 1 ? x.low <= stop : x.high >= stop) return [i, ((i > k ? (d === 1 ? Math.min(stop, x.open) : Math.max(stop, x.open)) : stop) - ent) * d / R];
    if (d === 1 ? x.high >= alvo : x.low <= alvo) return [i, 1];
  }
  return k + 100 < b.length ? [k + 100, (b[k + 100].close - ent) * d / R] : null;
};
/** [tipo, barra em que já se vê, direção, extremo] */
export function sinais(b) {
  const s = smartMoney(b, 10), e = elliott(b, 3), o = [];
  for (const q of s.quebras) o.push([q.tipo, q.i, q.dir, q.stop]);
  for (const [t, l] of [["bloco", s.blocos], ["vazio", s.vazios]]) for (const z of l) if (z.toque != null && z.fim !== z.toque) o.push([t, z.toque, z.dir, z.dir === 1 ? Math.min(z.de, b[z.toque].low) : Math.max(z.ate, b[z.toque].high)]);
  for (const g of s.iguais) if (g.varrida != null) o.push(["varrida", g.varrida, g.topo ? -1 : 1, g.topo ? b[g.varrida].high : b[g.varrida].low]);
  for (const q of e.quatro) o.push(["onda4", q.conf, q.dir, q.p[4].preco]);
  for (const q of e.cinco) o.push(["onda5", q.conf, -q.dir, q.p[5].preco]);
  for (const q of divergencias(b, 14)) o.push(["diverg", q.conf, q.dir, q.b.preco]);
  return o.sort((x, y) => x[1] - y[1]);
}
const dados = JSON.parse(readFileSync(entrada, "utf8")), res = {}, porPar = {};
for (const [tf, pares] of Object.entries(dados)) {
  const rs = {}, pp = (porPar[tf] = {});
  for (const [par, { custo, barras }] of Object.entries(pares)) {
    const b = barras.map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume })), A = atr(b, 14), livre = {};
    for (const [tipo, j, d, ext] of sinais(b)) {
      if (j < 200 || j + 1 >= b.length || j + 1 <= (livre[tipo] || 0)) continue;
      const ent = b[j + 1].open, stop = ext - d * 0.1 * A[j], R = (ent - stop) * d;
      if (R < 0.3 * A[j]) continue;
      const s = sair(b, j + 1, d, ent, stop, ent + d * R); if (!s) continue;
      livre[tipo] = s[0]; (rs[tipo] ||= []).push([s[1], s[1] - custo / R]); ((pp[tipo] ||= {})[par] ||= []).push(s[1] - custo / R);
    }
  }
  const r3 = (x) => Math.round(x * 1000) / 1000, md = (v) => v.reduce((a, x) => a + x, 0) / v.length;
  res[tf] = Object.fromEntries(Object.entries(rs).map(([t, v]) => [t, { exp: r3(md(v.map((x) => x[1]))), n: v.length, acerto: r3(v.filter((x) => x[0] > 0).length / v.length) }]));
  console.log(tf, JSON.stringify(res[tf]), "\n   por par:", JSON.stringify(Object.fromEntries(Object.entries(pp).map(([t, v]) => [t, Object.values(v).map((l) => r3(md(l)))]))));
}
writeFileSync(saida, JSON.stringify(res, null, 1));
