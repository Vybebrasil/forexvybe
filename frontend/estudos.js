// Estudos que marcam o gráfico: Smart Money, ondas de Elliott, divergência, Ichimoku e outros.
// As contas só olham barras fechadas e guardam em que barra cada coisa já dava para ver (conf): é o que
// permite medir no histórico sem espiar o futuro (scripts/mede_estudos.mjs usa este mesmo arquivo).
import { atr, ifr, media, mme, wilder, C, diaForex } from "./contas.js";

// ---------------------------------------------------------------- contas
/** Topos e fundos com `lado` barras menores de cada lado. */
export function viradas(b, lado) {
  const o = [];
  for (let i = lado; i + lado < b.length; i++) {
    let t = true, f = true;
    for (let k = i - lado; k <= i + lado && (t || f); k++) {
      if (k === i) continue;
      if (b[k].high > b[i].high || (k < i && b[k].high === b[i].high)) t = false;
      if (b[k].low < b[i].low || (k < i && b[k].low === b[i].low)) f = false;
    }
    if (t) o.push({ i, preco: b[i].high, topo: true, conf: i + lado });
    if (f) o.push({ i, preco: b[i].low, topo: false, conf: i + lado });
  }
  return o;
}

/**
 * Smart Money em regras objetivas. `b`: só barras fechadas.
 * quebras: fechou além do último topo/fundo. A favor da sequência é BOS; a primeira contra ela é CHoCH.
 * blocos: última vela contrária antes do movimento que quebrou; acaba quando o preço fecha do outro lado.
 * vazios: espaço entre a 1ª e a 3ª vela (de 0,25 ATR para cima); acaba quando é preenchido.
 * iguais: dois topos (fundos) quase no mesmo preço; `varrida` quando o pavio passa e a vela fecha de volta.
 */
export function smartMoney(b, lado) {
  const A = atr(b, 14), vs = viradas(b, lado), quebras = [], blocos = [], vazios = [], iguais = [], ult = { true: [], false: [] };
  let j = 0, T = null, F = null, tend = 0, vivos = [], igVivos = [];
  for (let i = 0; i < b.length; i++) {
    const x = b[i], a = A[i];
    if (a == null) continue;
    vivos = vivos.filter((z) => {
      if (z.toque == null && (z.dir === 1 ? x.low <= z.ate : x.high >= z.de)) z.toque = i;
      if (z.vazio ? (z.dir === 1 ? x.low <= z.de : x.high >= z.ate) : z.dir === 1 ? x.close < z.de : x.close > z.ate) z.fim = i;
      return z.fim == null;
    });
    igVivos = igVivos.filter((g) => {
      if (!(g.topo ? x.high > g.preco : x.low < g.preco)) return true;
      g.fim = i; if (g.topo ? x.close < g.preco : x.close > g.preco) g.varrida = i;
      return false;
    });
    while (j < vs.length && vs[j].conf <= i) {
      const v = vs[j++], l = ult[v.topo];
      for (const u of l.slice(-3).reverse()) {
        if (Math.abs(u.preco - v.preco) > 0.1 * a) continue;
        const preco = v.topo ? Math.max(u.preco, v.preco) : Math.min(u.preco, v.preco);
        let passou = false; for (let k = u.i + 1; k <= i && !passou; k++) passou = v.topo ? b[k].high > preco : b[k].low < preco;
        if (!passou) { const g = { topo: v.topo, preco, i0: u.i, i1: v.i, conf: i, fim: null, varrida: null }; iguais.push(g); igVivos.push(g); }
        break;
      }
      l.push(v); if (v.topo) T = { ...v }; else F = { ...v };
    }
    for (const dir of [1, -1]) {
      const p = dir === 1 ? T : F;
      if (!p || p.usado || (x.close - p.preco) * dir <= 0) continue;
      p.usado = true;
      let k = p.i; for (let q = p.i; q <= i; q++) if (dir === 1 ? b[q].low <= b[k].low : b[q].high >= b[k].high) k = q;      // a ponta de onde saiu o movimento
      const ponta = dir === 1 ? b[k].low : b[k].high;
      quebras.push({ tipo: tend === -dir ? "choch" : "bos", dir, i0: p.i, i, conf: i, preco: p.preco, stop: ponta }); tend = dir;
      let c = k; for (let q = k; q >= Math.max(0, k - 3); q--) if ((b[q].close - b[q].open) * dir < 0) { c = q; break; }
      const de = Math.min(b[c].low, dir === 1 ? ponta : Infinity), ate = Math.max(b[c].high, dir === -1 ? ponta : -Infinity);
      if (c < i && ate - de <= 2.5 * a && (dir === 1 ? x.close > ate : x.close < de)) { const z = { dir, i0: c, conf: i, de, ate, toque: null, fim: null }; blocos.push(z); vivos.push(z); }
    }
    if (i > 1) {
      const p = b[i - 2], dir = x.low - p.high >= 0.25 * a ? 1 : p.low - x.high >= 0.25 * a ? -1 : 0;
      if (dir) { const z = { vazio: true, dir, i0: i - 1, conf: i, de: dir === 1 ? p.high : x.high, ate: dir === 1 ? x.low : p.low, toque: null, fim: null }; vazios.push(z); vivos.push(z); }
    }
  }
  // faixa do último vaivém: acima do meio é caro, abaixo é barato
  let faixa = null;
  if (T && F) {
    const i0 = Math.min(T.i, F.i), r = b.slice(i0);
    faixa = { i0, cima: Math.max(...r.map((x) => x.high)), baixo: Math.min(...r.map((x) => x.low)) };
  }
  return { quebras, blocos, vazios, iguais, faixa, tend };
}

/** Zigue-zague: uma virada só conta depois que o preço anda `mult` x ATR para o outro lado. */
export function ziguezague(b, mult) {
  const A = atr(b, 14), o = []; let d = 0, hi = -1, lo = -1;
  for (let i = 0; i < b.length; i++) {
    if (A[i] == null) continue;
    if (hi < 0) { hi = lo = i; continue; }
    const lim = mult * A[i];
    if (d >= 0 && b[i].high > b[hi].high) { hi = i; if (d) continue; }
    if (d <= 0 && b[i].low < b[lo].low) { lo = i; if (d) continue; }
    if (d >= 0 && hi < i && b[hi].high - b[i].low >= lim) {
      o.push({ i: hi, preco: b[hi].high, topo: true, conf: i }); d = -1;
      lo = hi + 1; for (let k = lo; k <= i; k++) if (b[k].low < b[lo].low) lo = k;
    } else if (d <= 0 && lo < i && b[i].high - b[lo].low >= lim) {
      o.push({ i: lo, preco: b[lo].low, topo: false, conf: i }); d = 1;
      hi = lo + 1; for (let k = hi; k <= i; k++) if (b[k].high > b[hi].high) hi = k;
    }
  }
  return { pontas: o, atual: d === 1 ? { i: hi, preco: b[hi].high, topo: true } : d === -1 ? { i: lo, preco: b[lo].low, topo: false } : null };
}

/** As três regras de Elliott: a 2 não passa do começo da 1, a 3 não é a menor, a 4 não entra na 1. Devolve 1 (alta), -1 (queda) ou 0. */
export function impulso(p) {
  const d = p[1].preco > p[0].preco ? 1 : -1, a = p.map((x) => x.preco * d), w1 = a[1] - a[0], w3 = a[3] - a[2];
  if (!(a[2] > a[0] && a[3] > a[1] && a[4] > a[1])) return 0;
  if (p.length > 5) { const w5 = a[5] - a[4]; if (a[5] <= a[3] || (w3 < w1 && w3 < w5)) return 0; }
  return d;
}
/** Contagens que cumprem as regras. `quatro`: 1 a 4 prontas, falta a 5. `cinco`: completa, com a correção ABC que veio depois. */
export function elliott(b, mult) {
  const z = ziguezague(b, mult), p = z.pontas, quatro = [], cinco = []; let livre = 0;
  for (let k = 4; k < p.length; k++) {
    if (k - 5 >= livre) {
      const s = p.slice(k - 5, k + 1), d = impulso(s);
      if (d) {
        const abc = [];
        for (const q of p.slice(k + 1, k + 4)) { if ((q.preco - p[k].preco) * d >= 0) break; abc.push(q); }
        cinco.push({ dir: d, p: s, abc, conf: p[k].conf }); livre = k;
      }
    }
    if (k - 4 >= livre) { const s = p.slice(k - 4, k + 1), d = impulso(s); if (d) quatro.push({ dir: d, p: s, conf: p[k].conf, fim: k }); }
  }
  const u = quatro.at(-1), aberta = u && u.fim === p.length - 1 && !b.slice(u.conf).some((x) => (u.dir === 1 ? x.low < u.p[1].preco : x.high > u.p[1].preco)) ? u : null;
  return { ...z, quatro, cinco, aberta };
}

/** O preço faz um extremo novo e o IFR não acompanha. */
export function divergencias(b, n, lado = 5) {
  const R = ifr(b, n), o = [], ant = {};
  for (const v of viradas(b, lado)) {
    const u = ant[v.topo], r = R[v.i]; ant[v.topo] = v;
    if (!u || r == null || R[u.i] == null || v.i - u.i > 60) continue;
    const d = v.topo ? -1 : 1;
    if ((u.preco - v.preco) * d > 0 && (r - R[u.i]) * d > 0 && (v.topo ? R[u.i] > 60 : R[u.i] < 40)) o.push({ dir: d, a: u, b: v, ra: R[u.i], rb: r, conf: v.conf });
  }
  return o;
}

const meio = (b, n) => b.map((_, i) => { if (i < n - 1) return null; let h = -Infinity, l = Infinity; for (let k = i - n + 1; k <= i; k++) { h = Math.max(h, b[k].high); l = Math.min(l, b[k].low); } return (h + l) / 2; });
export function ichimoku(b, r, m, l) {
  const R = meio(b, r), M = meio(b, m), L = meio(b, l);
  return { rapida: R, media: M, a: R.map((x, i) => (x == null || M[i] == null ? null : (x + M[i]) / 2)), b: L, desl: m };
}
/** Reta que melhor passa pelos últimos n fechamentos e o desvio em volta dela. */
export function regressao(b, n) {
  const i0 = Math.max(0, b.length - n), y = b.slice(i0).map((x) => x.close), N = y.length, mx = (N - 1) / 2, my = y.reduce((s, x) => s + x, 0) / N;
  let a = 0, q = 0; y.forEach((v, i) => { a += (i - mx) * (v - my); q += (i - mx) ** 2; });
  const inc = q ? a / q : 0, p0 = my - inc * mx;
  return { i0, p0, inc, n: N, dp: Math.sqrt(y.reduce((s, v, i) => s + (v - p0 - inc * i) ** 2, 0) / N) };
}
export function vwapFaixas(b, m, dia = diaForex) {
  let d = null, p = 0, q = 0, v = 0; const o = { meio: [], cima: [], baixo: [] };
  let primeiro = true;
  for (const x of b) {
    const k = dia(x.time); if (k !== d) { if (d != null) primeiro = false; d = k; p = q = v = 0; }
    const t = (x.high + x.low + x.close) / 3, w = x.volume || 1; p += t * w; q += t * t * w; v += w;
    const M = p / v, s = Math.sqrt(Math.max(0, q / v - M * M));
    o.meio.push(primeiro ? null : M); o.cima.push(primeiro ? null : M + m * s); o.baixo.push(primeiro ? null : M - m * s);
  }
  return o;
}
/** Aperto: as bandas de Bollinger cabem dentro do canal de Keltner. A barra mostra para que lado o preço puxa. */
export function aperto(b, n) {
  const c = C(b), M = media(c, n), A = atr(b, n);
  const dp = M.map((x, i) => (x == null ? null : Math.sqrt(c.slice(i - n + 1, i + 1).reduce((s, y) => s + (y - x) ** 2, 0) / n)));
  return { forca: M.map((x, i) => (x == null || A[i] == null ? null : c[i] - x)), preso: M.map((x, i) => x != null && A[i] != null && 2 * dp[i] < 1.5 * A[i]) };
}
export function ifrEstocastico(b, n, k, d) {
  const R = ifr(b, n), bruto = R.map((x, i) => { if (i < n - 1 || R[i - n + 1] == null) return null; const s = R.slice(i - n + 1, i + 1), h = Math.max(...s), l = Math.min(...s); return h === l ? 50 : (x - l) / (h - l) * 100; });
  const K = media(bruto, k); return { k: K, d: media(K, d) };
}
export function osciladorIncrivel(b) { const m = b.map((x) => (x.high + x.low) / 2), R = media(m, 5), L = media(m, 34); return R.map((x, i) => (x == null || L[i] == null ? null : x - L[i])); }
const desloca = (v, n) => v.map((_, i) => v[i - n] ?? null);
export function jacare(b) { const m = b.map((x) => (x.high + x.low) / 2); return { queixo: desloca(wilder(m, 13), 8), dentes: desloca(wilder(m, 8), 5), labios: desloca(wilder(m, 5), 3) }; }

// ---------------------------------------------------------------- catálogo: o que vai para a janela de indicadores
// tela(b, p, x, f) devolve as marcas a desenhar por cima das velas; partes: o que dá para ligar e desligar no ajuste.
const PER = (d) => ["período", d, 2, 500, 1], VERDE = "#1e9e74", VERM = "#d64541", AZUL = "#2962ff", LARANJA = "#f57c00";
const fechadas = (b) => b.slice(0, -1);
const tem = (x, k, c) => !(x.sem || c).includes(k);
const SEM_SMC = ["faixa"], ha = (n) => (n === 1 ? "há 1 vela" : `há ${n} velas`);
/** Frase curta que vai na legenda, ao lado do nome: diz o que o estudo vê agora, mesmo quando não há nada à vista. */
const com = (o, nota) => Object.assign(o, { nota });

export const ESTUDOS = {
  smc: { g: "s", nome: "Smart Money Concepts", curto: "Smart Money", sub: "quebras de estrutura (BOS e CHoCH), order blocks, FVG e topos iguais", p: [["barras de cada lado", 10, 3, 50, 1]], semCor: true, sem: SEM_SMC,
    partes: [["quebra", "Quebras: BOS e CHoCH"], ["bloco", "Order blocks"], ["vazio", "FVG, os vazios"], ["igual", "Topos e fundos iguais"], ["faixa", "Caro e barato"]],
    tela(b, [lado], x) {
      const s = smartMoney(fechadas(b), lado), o = [], on = (k) => tem(x, k, SEM_SMC), perto = (l, n) => l.filter((z) => z.fim == null).sort((p, q) => q.conf - p.conf).slice(0, n);
      if (on("faixa") && s.faixa) {
        const m = (s.faixa.cima + s.faixa.baixo) / 2;
        o.push({ k: "caixa", i0: s.faixa.i0, de: m, ate: s.faixa.cima, tom: "red", alfa: 0.04, txt: "Caro" }, { k: "caixa", i0: s.faixa.i0, de: s.faixa.baixo, ate: m, tom: "green", alfa: 0.04, txt: "Barato", embaixo: true });
      }
      for (const dir of [1, -1]) {
        const tom = dir === 1 ? "green" : "red";
        if (on("vazio")) for (const z of perto(s.vazios.filter((q) => q.dir === dir), 3)) o.push({ k: "caixa", i0: z.i0, de: z.de, ate: z.ate, tom, alfa: 0.1, txt: "FVG", info: { med: "vazio", dir, z } });
        if (on("bloco")) for (const z of perto(s.blocos.filter((q) => q.dir === dir), 3)) o.push({ k: "caixa", i0: z.i0, de: z.de, ate: z.ate, tom, alfa: 0.14, borda: true, txt: "Order block", info: { med: "bloco", dir, z } });
        if (on("igual")) for (const g of perto(s.iguais.filter((q) => q.topo === (dir === -1)), 2)) o.push({ k: "linha", pts: [[g.i0, g.preco], [g.i1 + lado, g.preco]], tom: "gray", dash: [2, 3], txt: g.topo ? "Topos iguais" : "Fundos iguais", acima: g.topo, info: { med: "varrida", dir: g.topo ? -1 : 1, g } });
      }
      if (on("quebra")) for (const q of s.quebras.slice(-40)) o.push({ k: "linha", pts: [[q.i0, q.preco], [q.i, q.preco]], tom: q.dir === 1 ? "green" : "red", dash: q.tipo === "bos" ? [4, 3] : [], txt: q.tipo === "bos" ? "BOS" : "CHoCH", acima: q.dir === 1, info: { med: q.tipo, dir: q.dir, i: q.i, preco: q.stop } });
      return com(o, s.tend ? `última quebra: ${s.tend === 1 ? "alta" : "queda"}, ${ha(b.length - 1 - s.quebras.at(-1).i)}` : "nenhuma quebra ainda");
    } },
  ell: { g: "s", nome: "Ondas de Elliott", curto: "Elliott", sub: "conta 1 a 5 e ABC quando as regras batem; mostra até onde a onda 5 costuma ir", p: [["tamanho mínimo da onda, em ATR", 3, 1, 12, 0.5]],
    tela(b, [m], x) {
      const e = elliott(fechadas(b), m), o = [], cor = x.cor, marca = (p, txt, info) => o.push({ k: "ponto", i: p.i, preco: p.preco, acima: p.topo, txt, cor, info });
      for (const c of e.cinco.slice(-3)) {
        o.push({ k: "linha", pts: c.p.map((q) => [q.i, q.preco]), cor, larg: 1.6 });
        c.p.slice(1).forEach((q, i) => marca(q, String(i + 1), { med: i === 4 ? "onda5" : "onda", onda: i + 1, dir: i === 4 ? -c.dir : c.dir, sobe: c.dir, i: c.conf, preco: q.preco }));
        if (c.abc.length) { o.push({ k: "linha", pts: [c.p[5], ...c.abc].map((q) => [q.i, q.preco]), cor, dash: [4, 4] }); c.abc.forEach((q, i) => marca(q, "ABC"[i], { med: "abc", onda: "ABC"[i], dir: c.dir })); }
      }
      const a = e.aberta; let no5 = "falta a 5";
      if (a) {
        const [p0, p1, , p3, p4] = a.p.map((q) => q.preco), alvo = [p4 + (p1 - p0), p4 + 0.618 * (p3 - p0)].sort((q, r) => q - r), fim = b.length - 1 + 10;
        o.push({ k: "linha", pts: a.p.map((q) => [q.i, q.preco]), cor, larg: 1.6 });
        // a 5 já passou da 3: está acontecendo, só falta a virada que a confirma
        const z = e.atual; if (z && (z.preco - p3) * a.dir > 0) { no5 = (z.preco - (a.dir === 1 ? alvo[0] : alvo[1])) * a.dir >= 0 ? "a 5 já chegou no alvo" : "a 5 está andando"; o.push({ k: "linha", pts: [[a.p[4].i, p4], [z.i, z.preco]], cor, dash: [4, 4] }, { k: "ponto", i: z.i, preco: z.preco, acima: z.topo, txt: "5?", cor }); }
        a.p.slice(1).forEach((q, i) => marca(q, String(i + 1), { med: i === 3 ? "onda4" : "onda", onda: i + 1, dir: a.dir, sobe: a.dir, i: a.conf, preco: q.preco }));
        o.push({ k: "caixa", i0: b.length - 1, i1: fim, de: alvo[0], ate: alvo[1], cor, alfa: 0.12, txt: "Alvo da onda 5", info: { med: "onda4", onda: 5, dir: a.dir, alvo } }, { k: "linha", pts: [[a.p[1].i, p1], [fim, p1]], tom: "red", dash: [3, 3], txt: "Passou daqui, a contagem morreu", fim: true });
      }
      return com(o, a ? `ondas 1 a 4 prontas; ${no5}` : e.cinco.length ? `sem contagem agora; a última foi ${ha(b.length - 1 - e.cinco.at(-1).p[5].i)}` : "nenhuma contagem cumpre as regras aqui");
    } },
  div: { g: "s", nome: "Divergência do IFR", curto: "Divergência", sub: "o preço faz um extremo novo e a força não acompanha", p: [PER(14)], semCor: true,
    tela: (b, [n]) => { const l = divergencias(fechadas(b), n).slice(-15); return com(l.map((d) => ({ k: "linha", pts: [[d.a.i, d.a.preco], [d.b.i, d.b.preco]], tom: d.dir === 1 ? "green" : "red", larg: 1.6, txt: "Divergência", acima: d.dir === -1, fim: true, info: { med: "diverg", dir: d.dir, i: d.conf, preco: d.b.preco, ra: d.ra, rb: d.rb } })), l.length ? `a última, de ${l.at(-1).dir === 1 ? "alta" : "queda"}, foi ${ha(b.length - 1 - l.at(-1).b.i)}` : "nenhuma por aqui"); } },
  zz: { g: "s", nome: "Zigue-zague", curto: "Zigue-zague", sub: "liga só os topos e fundos grandes e diz quantos pips cada perna andou", p: [["tamanho mínimo, em ATR", 3, 1, 12, 0.5]],
    tela(b, [m], x, f) {
      const z = ziguezague(fechadas(b), m), p = z.pontas, o = [{ k: "linha", pts: p.map((q) => [q.i, q.preco]), cor: x.cor, larg: 1.4 }];
      if (z.atual && p.length) o.push({ k: "linha", pts: [p.at(-1), z.atual].map((q) => [q.i, q.preco]), cor: x.cor, dash: [4, 4] });
      p.forEach((q, i) => { if (i) o.push({ k: "ponto", i: q.i, preco: q.preco, acima: q.topo, txt: f.pips(Math.abs(q.preco - p[i - 1].preco)), cor: x.cor, solto: true }); });
      return o;
    } },
  ich: { g: "t", nome: "Nuvem de Ichimoku", curto: "Ichimoku", sub: "duas linhas e uma nuvem: acima dela a tendência é de alta, abaixo é de queda", p: [["rápida", 9, 2, 200, 1], ["média", 26, 2, 200, 1], ["lenta", 52, 2, 400, 1]], semCor: true,
    tela(b, p) {
      const k = ichimoku(b, ...p), pt = (v, d = 0) => v.map((y, i) => [i + d, y]).filter((q) => q[1] != null);
      const i = b.length - 1, n1 = k.a[i - k.desl], n2 = k.b[i - k.desl], c = b[i]?.close, onde = n1 == null || n2 == null ? "" : c > Math.max(n1, n2) ? "acima da nuvem" : c < Math.min(n1, n2) ? "abaixo da nuvem" : "dentro da nuvem";
      return com([{ k: "nuvem", a: pt(k.a, k.desl), b: pt(k.b, k.desl) }, { k: "linha", pts: pt(k.rapida), cor: AZUL, larg: 1.4 }, { k: "linha", pts: pt(k.media), cor: LARANJA, larg: 1.4 }, { k: "linha", pts: b.map((x, i) => [i - k.desl, x.close]).filter((q) => q[0] >= 0), tom: "gray", alfa: 0.55 }], onde);
    } },
  reg: { g: "t", nome: "Canal de regressão", curto: "Regressão", sub: "a reta do meio do movimento e uma faixa em volta", p: [PER(100), ["desvios", 2, 0.5, 5, 0.1]],
    tela(b, [n, m], x) {
      const r = regressao(b, n), fim = r.n - 1 + 8, l = (d) => [[r.i0, r.p0 + d], [r.i0 + fim, r.p0 + r.inc * fim + d]];
      return [{ k: "linha", pts: l(0), cor: x.cor, dash: [4, 4] }, { k: "linha", pts: l(m * r.dp), cor: x.cor, larg: 1.4 }, { k: "linha", pts: l(-m * r.dp), cor: x.cor, larg: 1.4 }];
    } },
  jac: { g: "t", nome: "Alligator", curto: "Alligator", sub: "três médias atrasadas: abertas em tendência, enroladas em lateral", p: [], semCor: true,
    calc: (b) => { const x = jacare(b); return [{ v: x.queixo, corFixa: AZUL }, { v: x.dentes, corFixa: VERM }, { v: x.labios, corFixa: VERDE }]; } },
  fita: { g: "t", nome: "Fita de médias", curto: "Fita", sub: "oito médias de 20 a 55: separadas em tendência, juntas em lateral", p: [], calc: (b) => [20, 25, 30, 35, 40, 45, 50, 55].map((n) => ({ v: mme(C(b), n), fina: true })) },
  vwf: { g: "v", nome: "VWAP com faixas", curto: "VWAP faixas", sub: "preço médio do dia e até onde ele costuma se afastar", p: [["desvios", 2, 0.5, 5, 0.1]], calc: (b, [m]) => { const x = vwapFaixas(b, m); return [{ v: x.meio }, { v: x.cima, fraca: true }, { v: x.baixo, fraca: true }]; } },
  ap: { g: "a", nome: "Aperto (Squeeze)", curto: "Aperto", sub: "laranja: preço preso, costuma vir movimento; a altura diz para que lado ele puxa", painel: true, p: [PER(20)], semCor: true, pips: true, niveis: [0], casas: 1,
    calc: (b, [n]) => { const x = aperto(b, n); return [{ v: x.forca, barra: true, cor: (i) => (x.preso[i] ? LARANJA : x.forca[i] >= 0 ? "rgba(30,158,116,.55)" : "rgba(214,69,65,.55)") }]; } },
  sre: { g: "f", nome: "IFR estocástico", curto: "Stoch RSI", sub: "o IFR comparado com ele mesmo: mais rápido e com mais alarme falso", painel: true, p: [PER(14), ["suavização", 3, 1, 50, 1], ["%D", 3, 1, 50, 1]], niveis: [80, 20], casas: 1, escala: [0, 100],
    calc: (b, p) => { const x = ifrEstocastico(b, ...p); return [{ v: x.k }, { v: x.d, corFixa: LARANJA }]; } },
  ao: { g: "f", nome: "Awesome Oscillator", curto: "AO", sub: "média curta menos média longa, em pips", painel: true, p: [], semCor: true, pips: true, niveis: [0], casas: 1,
    calc: (b) => { const v = osciladorIncrivel(b); return [{ v, barra: true, cor: (i) => (v[i] >= (v[i - 1] ?? v[i]) ? "rgba(30,158,116,.55)" : "rgba(214,69,65,.55)") }]; } },
};
export const APELIDOS = { smc: "smc ict luxalgo bos choch order block fvg liquidez estrutura", ell: "elliott wave luxalgo onda 12345 abc", div: "divergence rsi", zz: "zigzag zig zag", ich: "ichimoku cloud kumo", reg: "linear regression channel", jac: "williams jacare", fita: "ribbon gmma", vwf: "vwap bands", ap: "ttm squeeze", sre: "stochastic rsi", ao: "" };

// ---------------------------------------------------------------- desenho
/** Desenha as marcas no mesmo canvas dos desenhos. `d` é o Drawings: dá coordenadas, cores e a lista do que já tem texto. */
export function desenhaEstudo(d, pane, marcas) {
  const c = d.ctx, ts = d.chart.timeScale(), k = d.sistema?.cores; if (!k) return;
  const X = (i) => ts.logicalToCoordinate(i), Y = (p) => d.series.priceToCoordinate(p), cor = (m) => m.cor || k[m.tom] || k.gray;
  const escreve = (m, x, y, centro) => {
    d._fonte(600, 11); const w = c.measureText(m.txt).width, x0 = centro ? x - w / 2 : x, r = [x0 - 2, y - 10, x0 + w + 2, y + 3];
    if (r[2] < 0 || r[0] > pane.w || r[1] < 0 || r[3] > pane.h) return;
    if (d.ocupado.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1])) return;
    d.ocupado.push(r); c.globalAlpha = 1; c.textAlign = "left"; c.setLineDash([]); c.strokeStyle = k.fundo; c.lineWidth = 3; c.strokeText(m.txt, x0, y); c.fillStyle = cor(m); c.fillText(m.txt, x0, y);
    if (m.info) d._alvo({ tipo: "estudo", ...m.info }, cor(m), r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4);
  };
  const textos = [];
  c.save(); c.lineJoin = "round";
  for (const m of marcas) {
    c.strokeStyle = c.fillStyle = cor(m);
    if (m.k === "linha") {
      const pts = m.pts.map(([i, p]) => [X(i), Y(p)]).filter((q) => q[0] != null && q[1] != null); if (pts.length < 2 || pts.at(-1)[0] < 0 || pts[0][0] > pane.w) continue;
      c.globalAlpha = m.alfa ?? 0.9; c.lineWidth = m.larg || 1; c.setLineDash(m.dash || []);
      c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.stroke(); c.setLineDash([]);
      if (m.txt) { const a = pts[0], z = pts.at(-1); textos.push([m, m.fim ? z[0] - 4 : (Math.max(a[0], 0) + z[0]) / 2, (m.fim ? z[1] : a[1]) + (m.acima === false ? 13 : -5), !m.fim || m.info]); }
    } else if (m.k === "caixa") {
      const a = X(m.i0), z = m.i1 == null ? pane.w : X(m.i1), y1 = Y(m.ate), y2 = Y(m.de); if ([a, z, y1, y2].some((v) => v == null) || z < 0 || a > pane.w) continue;
      const alt = Math.max(2, y2 - y1); c.globalAlpha = m.alfa; c.fillRect(a, y1, z - a, alt);
      if (m.borda) { c.globalAlpha = 0.5; c.lineWidth = 1; c.strokeRect(a, y1, z - a + 2, alt); }
      if (m.txt) textos.push([m, Math.max(a, 2) + 4, m.embaixo ? y2 - 5 : alt > 24 ? y1 + 13 : (y1 + y2) / 2 + 4, false]);
    } else if (m.k === "nuvem") {
      const b = new Map(m.b), p = m.a.filter(([i]) => b.has(i)).map(([i, v]) => [X(i), Y(v), Y(b.get(i))]).filter((q) => q.every((v) => v != null) && q[0] > -60 && q[0] < pane.w + 60);
      c.globalAlpha = 0.13;
      for (let i = 1; i < p.length; i++) { const [x0, a0, b0] = p[i - 1], [x1, a1, b1] = p[i]; c.fillStyle = a1 <= b1 ? k.green : k.red; c.beginPath(); c.moveTo(x0, a0); c.lineTo(x1, a1); c.lineTo(x1, b1); c.lineTo(x0, b0); c.fill(); }
    } else if (m.k === "ponto") {
      const x = X(m.i), y = Y(m.preco); if (x == null || y == null) continue;
      textos.push([m, x, m.acima ? y - 7 : y + 15, true]);
    }
  }
  // as marcas mais novas escolhem o lugar primeiro
  for (const t of textos.sort((p, q) => q[1] - p[1])) escreve(...t);
  c.restore();
}
