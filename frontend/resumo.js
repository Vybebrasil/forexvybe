// Faixa de leitura acima do gráfico e níveis que faltavam (hoje, semana, último topo e fundo do diário).
// Só conta o que já aconteceu: não diz onde entrar.
const TFS = ["M15", "H1", "H4", "D1"], VALE = 300000;      // os tempos maiores são relidos a cada 5 min
const dia = (t) => new Date((t + 10800) * 1000);           // a vela do dia abre às 21h ou 22h UTC: 3 h à frente cai no dia certo
const dm = (t) => dia(t).toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "2-digit" });

export function criarResumo({ $, api, state, px, num, pip, escapeHtml, mudou }) {
  const el = $("#resumo-par"), g = new Map();
  let pintado = "";
  const aqui = () => g.get(state.symbol);

  async function buscar() {
    const s = state.symbol, x = g.get(s) || { lado: {}, d1: null, quando: 0 };
    if (x.indo || Date.now() - x.quando < VALE) return;
    x.indo = true; g.set(s, x);
    try {
      for (const tf of TFS) {                               // um de cada vez: não disputa com o gráfico nem com a boleta
        if (s !== state.symbol) return;
        const d = await api(`/api/candles?symbol=${encodeURIComponent(s)}&tf=${tf}&count=1500`).catch(() => null);
        if (!d?.resumo) continue;
        x.lado[tf] = d.resumo.always_in; if (tf === "M15") x.m15 = d.bars; if (tf === "D1" && d.bars.length > 60) { x.d1 = d.bars; x.falta = d.incompleto; }
      }
      if (x.d1 && !x.falta) x.quando = Date.now(); else x.quando = Date.now() - VALE + 20000;      // histórico ainda chegando: tenta de novo em 20 s
    } finally { x.indo = false; }
    if (s === state.symbol) mudou();
  }

  /** Máxima e mínima de hoje e da semana, e o último topo e fundo do diário ainda não passados. */
  function niveis() {
    const b = aqui()?.d1, ult = state.bars.at(-1), l = [];
    if (!b?.length || !ult) return l;
    const h = b.at(-1), vivo = state.bars.filter((v) => v.time >= h.time);
    // o diário guardado pode ter minutos de atraso: as velas do gráfico completam
    const max = Math.max(h.high, ...vivo.map((v) => v.high)), min = Math.min(h.low, ...vivo.map((v) => v.low));
    const seg = (dia(h.time).getUTCDay() + 6) % 7, sem = b.filter((v) => v.time > h.time - seg * 86400 - 43200);
    const sMax = Math.max(max, ...sem.map((v) => v.high)), sMin = Math.min(min, ...sem.map((v) => v.low)), igual = (a, c) => Math.abs(a - c) < pip() / 2;
    l.push({ nome: igual(max, sMax) ? "máx. de hoje e da semana" : "máx. de hoje", preco: max }, { nome: igual(min, sMin) ? "mín. de hoje e da semana" : "mín. de hoje", preco: min });
    if (!igual(max, sMax)) l.push({ nome: "máx. da semana", preco: sMax });
    if (!igual(min, sMin)) l.push({ nome: "mín. da semana", preco: sMin });
    let teto = sMax, chao = sMin, topo = null, fundo = null;
    for (let i = b.length - 2; i >= 3 && !(topo && fundo); i--) {        // de hoje para trás: o primeiro que nenhum dia depois passou
      const viz = b.slice(i - 3, i + 4);
      if (!topo && b[i].high > teto && viz.length > 4 && viz.every((v) => v.high <= b[i].high)) topo = b[i];
      if (!fundo && b[i].low < chao && viz.length > 4 && viz.every((v) => v.low >= b[i].low)) fundo = b[i];
      teto = Math.max(teto, b[i].high); chao = Math.min(chao, b[i].low);
    }
    if (topo) l.push({ nome: `topo do diário, ${dm(topo.time)}`, preco: topo.high });
    if (fundo) l.push({ nome: `fundo do diário, ${dm(fundo.time)}`, preco: fundo.low });
    return l;
  }
  /** O extremo é só um pico da virada do dia? Nasceu na primeira hora, quando o spread abre, e o preço não passou por ali nem antes nem depois. */
  function naVirada(preco, topo, inicio, fim) {
    const m = aqui()?.m15 || [], ult = m.at(-1)?.time || 0, b = [...m.slice(0, -1), ...state.bars.filter((v) => v.time >= ult)], i0 = b.findIndex((v) => v.time >= inicio);
    if (i0 < 4) return false;
    const chega = (v) => (topo ? v.high >= preco - pip() : v.low <= preco + pip());
    const dia1 = b.slice(i0).filter((v) => v.time < fim), toques = dia1.filter(chega);
    return toques.length > 0 && toques.every((v) => v.time - inicio < 3600) && !b.slice(0, i0).filter((v) => v.time >= b[i0 - 1].time - 2700).some(chega);
  }
  /** Junta com os níveis do servidor (ontem e abertura) e avisa quais nasceram na virada. */
  function todos(base) {
    const l = [...(base || []), ...niveis()], d = aqui()?.d1;
    if (!d?.length || !aqui().m15) return l;
    return l.map((n) => {
      const k = /^(máx|mín)\. (de hoje|de ontem|da semana)/.exec(n.nome); if (!k) return n;
      const campo = k[1] === "máx" ? "high" : "low", j = k[2] === "de hoje" ? d.length - 1 : k[2] === "de ontem" ? d.length - 2 : d.findLastIndex((v) => Math.abs(v[campo] - n.preco) < pip() / 2);
      return j >= 0 && naVirada(n.preco, campo === "high", d[j].time, d[j + 1]?.time ?? Infinity) ? { ...n, nome: `${n.nome} (na virada)` } : n;
    });
  }

  function pintar() {
    buscar();
    const x = aqui(), p = state.bars.at(-1)?.close, an = state.analise;
    el.hidden = !state.op.resumo || p == null || !an;
    if (el.hidden) return;
    const P = pip(), partes = [], por = (t, v, dica) => partes.push(`<span title="${escapeHtml(dica)}"><small>${t}</small>${v}</span>`);
    const seta = (v) => (v > 0 ? `<b class="up">▲</b>` : v < 0 ? `<b class="down">▼</b>` : `<b class="lat">–</b>`);
    por("Direção", TFS.map((t) => `<i>${t} ${x?.lado[t] == null ? "…" : seta(x.lado[t])}</i>`).join(""), "Para que lado cada tempo está agora, pela leitura de Al Brooks. ▲ alta, ▼ queda, – sem lado. Descreve o que já aconteceu, não prevê.");
    const cand = [...(an.camadas?.toque?.zonas || []).flatMap((z) => (z.de > p ? [[`resistência ${z.tfs.join("+")}`, z.de]] : z.ate < p ? [[`suporte ${z.tfs.join("+")}`, z.ate]] : [])), ...todos(an.niveis).map((n) => [n.nome, n.preco])];
    for (const d of [1, -1]) {
      const c = cand.filter(([, v]) => (v - p) * d > P * 0.3).sort((a, b) => Math.abs(a[1] - p) - Math.abs(b[1] - p)).slice(0, 2);
      por(d > 0 ? "Acima" : "Abaixo", c.length ? c.map(([n, v]) => `<i>${escapeHtml(n)} <b>${num(Math.abs(v - p) / P, 1)} pips</b></i>`).join("") : `<i>nada marcado</i>`, `Os dois lugares marcados mais perto ${d > 0 ? "acima" : "abaixo"} do preço. Testei: o preço não vira neles mais do que em marcas ao acaso.`);
    }
    if (x?.d1?.length > 15) {
      const n = niveis(), hoje = (n[0].preco - n[1].preco) / P, t = x.d1.slice(-15, -1), media = t.reduce((s, v) => s + v.high - v.low, 0) / t.length / P;
      por("Hoje andou", `<i><b>${num(hoje, 0)} pips</b> de ${num(media, 0)} por dia</i>`, `Da mínima à máxima de hoje, contra a média dos últimos 14 dias: ${Math.round(hoje / media * 100)}% de um dia comum. Passar da média acontece.`);
    }
    if (an.resumo?.atr) por(`Vela ${state.tf}`, `<i><b>${num(an.resumo.atr / P, 1)} pips</b></i>`, "Tamanho normal de uma vela neste tempo. Stop menor que isto costuma ser pego pelo balanço comum do preço.");
    const agora = Date.now() / 1000, nt = (an.marcos || []).filter((m) => m.tipo === "noticia" && m.impacto >= 3 && m.time > agora).sort((a, b) => a.time - b.time)[0];
    if (nt) { const m = Math.round((nt.time - agora) / 60); por("Notícia forte", `<i>${escapeHtml(nt.moeda)} ${escapeHtml(nt.nome)} <b>em ${m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`}</b></i>`, "A próxima notícia de alto impacto das moedas deste par."); }
    const html = partes.join("");
    if (html !== pintado) { el.innerHTML = html; pintado = html; }
  }
  /** Para a análise da operação: direção de cada tempo, extremos de hoje e tamanho médio do dia (pips). */
  function dados() {
    const x = aqui(), n = niveis(), t = x?.d1?.length > 15 ? x.d1.slice(-15, -1) : null;
    return { lado: x?.lado || {}, max: n[0]?.preco ?? null, min: n[1]?.preco ?? null, media: t ? t.reduce((s, v) => s + v.high - v.low, 0) / t.length / pip() : null };
  }
  return { pintar, todos, dados };
}
