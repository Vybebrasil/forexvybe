// Indicadores no gráfico, no jeito do TradingView: procurar, adicionar, ajustar, esconder, remover. As contas estão em contas.js e estudos.js.
import { C, adx, aroon, atr, bollinger, cci, donchian, estocastico, hull, ifr, keltner, macd, media, mfi, mme, mmp, mmv, obv, pivos, roc, sar, supertrend, vwap, williams } from "./contas.js";
import { ESTUDOS, APELIDOS, desenhaEstudo } from "./estudos.js";

// ---------------------------------------------------------------- catálogo
// p: [nome do parâmetro, padrão, mínimo, máximo, passo]. painel: abre embaixo do gráfico. calc devolve as linhas.
const AZUL = "#2962ff", LARANJA = "#f57c00", ROXO = "#8e44ad", VERDE = "#1e9e74", VERM = "#d64541", CINZA = "#8a929c";
const cores = [AZUL, LARANJA, ROXO, VERDE, "#c2185b", "#00838f"];
const PER = (d) => ["período", d, 1, 500, 1];
const CAT = {
  ...ESTUDOS,
  ema: { g: "t", nome: "Média exponencial", curto: "EMA", sub: "dá mais peso ao preço recente", p: [PER(9)], calc: (b, [n]) => [{ v: mme(C(b), n) }] },
  sma: { g: "t", nome: "Média simples", curto: "SMA", sub: "média dos últimos fechamentos", p: [PER(200)], calc: (b, [n]) => [{ v: media(C(b), n) }] },
  wma: { g: "t", nome: "Média ponderada", curto: "WMA", sub: "cada barra pesa mais que a anterior", p: [PER(20)], calc: (b, [n]) => [{ v: mmp(C(b), n) }] },
  hma: { g: "t", nome: "Média de Hull", curto: "HMA", sub: "acompanha o preço com menos atraso", p: [PER(20)], calc: (b, [n]) => [{ v: hull(C(b), n) }] },
  sar: { g: "t", nome: "SAR parabólico", curto: "SAR", sub: "pontos que mudam de lado quando o movimento vira", p: [["passo", 0.02, 0.01, 0.2, 0.01], ["máximo", 0.2, 0.05, 1, 0.05]],
    calc: (b, p) => { const x = sar(b, ...p); return [{ v: x.linha, pontos: true, cor: (i) => (x.dir[i] === 1 ? VERDE : VERM) }]; } },
  mmv: { g: "v", nome: "Média pesada pelo volume", curto: "VWMA", sub: "média em que as barras de mais volume contam mais", p: [PER(20)], calc: (b, [n]) => [{ v: mmv(b, n) }] },
  kc: { g: "a", nome: "Canal de Keltner", curto: "Keltner", sub: "média e uma faixa do tamanho normal das barras", p: [PER(20), ["largura", 2, 0.5, 6, 0.1]],
    calc: (b, p) => { const x = keltner(b, ...p); return [{ v: x.meio, fraca: true }, { v: x.cima }, { v: x.baixo }]; } },
  piv: { g: "a", nome: "Pivôs do dia", curto: "Pivôs", sub: "pivô, duas resistências e dois suportes tirados do dia anterior", p: [],
    calc: (b) => { const x = pivos(b); return [{ v: x.p, degrau: true }, { v: x.r1, corFixa: VERM, degrau: true }, { v: x.s1, corFixa: VERDE, degrau: true }, { v: x.r2, corFixa: VERM, fraca: true, degrau: true }, { v: x.s2, corFixa: VERDE, fraca: true, degrau: true }]; } },
  vwap: { g: "v", nome: "VWAP do dia", curto: "VWAP", sub: "preço médio do dia pesado pelo volume; recomeça todo dia", p: [], calc: (b) => [{ v: vwap(b) }] },
  bb: { g: "a", nome: "Bandas de Bollinger", curto: "BB", sub: "média e uma faixa que abre quando o preço agita", p: [PER(20), ["desvios", 2, 0.5, 5, 0.1]],
    calc: (b, p) => { const x = bollinger(b, ...p); return [{ v: x.meio, fraca: true }, { v: x.cima }, { v: x.baixo }]; } },
  st: { g: "t", nome: "Supertrend", curto: "Supertrend", sub: "linha que troca de lado quando a tendência vira", p: [PER(10), ["fator", 3, 0.5, 10, 0.1]],
    calc: (b, p) => { const x = supertrend(b, ...p); return [{ v: x.linha, cor: (i) => (x.dir[i] === 1 ? VERDE : VERM) }]; } },
  dc: { g: "a", nome: "Canal de Donchian", curto: "Donchian", sub: "máxima e mínima das últimas barras", p: [PER(20)],
    calc: (b, [n]) => { const x = donchian(b, n); return [{ v: x.cima }, { v: x.baixo }, { v: x.meio, fraca: true }]; } },
  vol: { g: "v", nome: "Volume", curto: "Volume", sub: "quantas vezes o preço mexeu na barra (no forex não existe volume total)", p: [],
    calc: (b) => [{ v: b.map((x) => x.volume ?? 0), barra: true, vol: true, cor: (i) => (b[i].close >= b[i].open ? "rgba(140,148,158,.35)" : "rgba(90,98,108,.6)") }] },
  ifr: { g: "f", nome: "IFR (RSI)", curto: "IFR", sub: "força de 0 a 100; acima de 70 e abaixo de 30 são os extremos", painel: true, p: [PER(14)], niveis: [70, 30], casas: 1, escala: [0, 100], calc: (b, [n]) => [{ v: ifr(b, n) }] },
  macd: { g: "f", nome: "MACD", curto: "MACD", sub: "distância entre duas médias e a média dela", painel: true, p: [["rápida", 12, 1, 200, 1], ["lenta", 26, 2, 400, 1], ["sinal", 9, 1, 200, 1]], niveis: [0], casas: null,
    calc: (b, p) => { const x = macd(b, ...p); return [{ v: x.barra, barra: true, cor: (i) => (x.barra[i] >= 0 ? "rgba(30,158,116,.5)" : "rgba(214,69,65,.5)") }, { v: x.linha }, { v: x.sinal, corFixa: LARANJA }]; } },
  est: { g: "f", nome: "Estocástico", curto: "Estocástico", sub: "onde fechou dentro da faixa recente, de 0 a 100", painel: true, p: [PER(14), ["suavização", 3, 1, 50, 1], ["%D", 3, 1, 50, 1]], niveis: [80, 20], casas: 1, escala: [0, 100],
    calc: (b, p) => { const x = estocastico(b, ...p); return [{ v: x.k }, { v: x.d, corFixa: LARANJA }]; } },
  atr: { g: "a", nome: "ATR", curto: "ATR", sub: "tamanho médio das barras, em pips", painel: true, p: [PER(14)], casas: 1, pips: true, calc: (b, [n]) => [{ v: atr(b, n) }] },
  adx: { g: "t", nome: "ADX", curto: "ADX", sub: "força da tendência, sem dizer o lado; acima de 25 costuma ser tendência", painel: true, p: [PER(14)], niveis: [25], casas: 1,
    calc: (b, [n]) => { const x = adx(b, n); return [{ v: x.adx }, { v: x.mais, corFixa: VERDE, fraca: true }, { v: x.menos, corFixa: VERM, fraca: true }]; } },
  cci: { g: "f", nome: "CCI", curto: "CCI", sub: "distância do preço até a média; acima de 100 ou abaixo de -100 é esticado", painel: true, p: [PER(20)], niveis: [100, -100], casas: 0, calc: (b, [n]) => [{ v: cci(b, n) }] },
  wpr: { g: "f", nome: "Williams %R", curto: "%R", sub: "onde fechou na faixa recente, de -100 a 0", painel: true, p: [PER(14)], niveis: [-20, -80], casas: 1, escala: [-100, 0], calc: (b, [n]) => [{ v: williams(b, n) }] },
  roc: { g: "f", nome: "Variação (ROC)", curto: "ROC", sub: "quanto subiu ou caiu em n barras, em %", painel: true, p: [PER(10)], niveis: [0], casas: 2, calc: (b, [n]) => [{ v: roc(b, n) }] },
  aroon: { g: "t", nome: "Aroon", curto: "Aroon", sub: "há quanto tempo foi a última máxima (verde) e a última mínima (vermelho)", painel: true, p: [PER(25)], casas: 0, escala: [0, 100],
    calc: (b, [n]) => { const x = aroon(b, n); return [{ v: x.cima, corFixa: VERDE }, { v: x.baixo, corFixa: VERM }]; } },
  mfi: { g: "v", nome: "MFI", curto: "MFI", sub: "como o IFR, mas contando o volume", painel: true, p: [PER(14)], niveis: [80, 20], casas: 1, escala: [0, 100], calc: (b, [n]) => [{ v: mfi(b, n) }] },
  obv: { g: "v", nome: "OBV", curto: "OBV", sub: "soma o volume das altas e tira o das baixas", painel: true, p: [], vol: true, casas: 0, calc: (b) => [{ v: obv(b), vol: true }] },
};
const GRUPOS = [["*", "Todos"], ["fav", "Favoritos"], ["s", "Smart Money e ondas"], ["t", "Tendência"], ["f", "Força"], ["a", "Faixas e níveis"], ["v", "Volume"]];
const OUTROS = { ...APELIDOS, ema: "mme ema", sma: "mms sma", ifr: "relative strength", est: "stochastic", bb: "bandas bollinger bands", atr: "average true range volatilidade", piv: "pivot points", hma: "hull", sar: "parabolic", mfi: "money flow", roc: "momentum", mmv: "vwma" };
const semAcento = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const MAX_PAINEL = 3;

// ---------------------------------------------------------------- tela
export function criarIndicadores({ LWC, chart, velas, opcoes, store, $, cssVar, escapeHtml, pip, casas, aoMudar }) {
  let lista = (store.get("indicadores", []) || []).filter((x) => CAT[x.t]), bars = [], vivos = [], mira = null;
  const salvar = () => { store.set("indicadores", lista); aoMudar?.(); };
  const rot = (x) => `${CAT[x.t].curto}${x.p.length ? " " + x.p.join(" ") : ""}`;

  function limpar() {
    for (const v of vivos) { if (v.chart) v.chart.remove(); else if (v.series.length) for (const s of v.series) chart.removeSeries(s); }
    vivos = []; $("#ind-paineis").innerHTML = "";
  }
  const ponto = (l, i, mul) => {
    const t = bars[i].time, v = l.v[i];
    return v == null || !Number.isFinite(v) ? { time: t } : { time: t, value: v * mul, ...(l.cor ? { color: l.cor(i) } : {}) };
  };
  function montar() {
    limpar();
    for (const x of lista) {
      const c = CAT[x.t], v = { x, c, series: [], linhas: [], mul: c.pips ? 1 / pip() : 1 };
      let alvo = chart;
      if (x.off) { vivos.push(v); if (!c.painel) continue; }
      if (c.painel) {
        const el = document.createElement("div"); el.className = "ind-painel"; el.innerHTML = `<div class="ind-graf"></div><div class="ind-nome"></div>`;
        $("#ind-paineis").append(el); v.el = el;
        if (x.off) { el.classList.add("off"); continue; }
        alvo = v.chart = LWC.createChart(el.firstChild, { ...opcoes, layout: { ...opcoes.layout, attributionLogo: false }, handleScroll: false, handleScale: false, rightPriceScale: { scaleMargins: { top: 0.12, bottom: 0.1 } }, timeScale: { ...opcoes.timeScale, visible: false } });
        v.chart.subscribeCrosshairMove((p) => { if (mira === "main") return; mira = "painel"; if (p.time) chart.setCrosshairPosition(bars[bars.length - 1].close, p.time, velas); else chart.clearCrosshairPosition(); mira = null; legenda(p.time); });
      }
      if (c.tela) { v.marcas = c.tela(bars, x.p, x, { pips: (d) => String(Math.round(d / pip())) }); vivos.push(v); continue; }
      v.linhas = c.calc(bars, x.p);
      for (const l of v.linhas) {
        const casasAqui = c.casas != null ? c.casas : casas(), cor = l.corFixa || x.cor;
        const base = { priceLineVisible: false, lastValueVisible: !!c.painel && !l.fraca && !l.barra, priceFormat: l.vol ? { type: "volume" } : { type: "price", precision: casasAqui, minMove: 1 / 10 ** casasAqui } };
        if (c.escala) base.autoscaleInfoProvider = () => ({ priceRange: { minValue: c.escala[0], maxValue: c.escala[1] } });
        else if (!c.painel && !l.vol) base.autoscaleInfoProvider = () => null;       // a média longe não pode espremer as velas
        const s = l.barra ? alvo.addHistogramSeries({ ...base, ...(l.vol && !c.painel ? { priceScaleId: "vol" } : {}) })
          : alvo.addLineSeries({ ...base, color: cor, lineWidth: l.fraca || l.fina ? 1 : x.esp || 2, lineStyle: l.fraca ? 2 : 0, ...(l.degrau ? { lineType: 1 } : {}), ...(l.pontos ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6 } : {}), crosshairMarkerVisible: false });
        if (l.vol && !c.painel) chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
        s.setData(bars.map((_, i) => ponto(l, i, v.mul)));
        v.series.push(s);
      }
      if (c.painel) for (const n of c.niveis || []) v.series[0].createPriceLine({ price: n, color: CINZA, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
      vivos.push(v);
    }
    tema(); sincronizar(); linhas(); legenda(); menu();
  }
  function sincronizar() {
    const r = chart.timeScale().getVisibleLogicalRange(), w = chart.priceScale("right").width();
    for (const v of vivos) if (v.chart) { v.chart.priceScale("right").applyOptions({ minimumWidth: w }); if (r) v.chart.timeScale().setVisibleLogicalRange(r); }
  }
  chart.timeScale().subscribeVisibleLogicalRangeChange(sincronizar);
  chart.subscribeCrosshairMove((p) => {
    if (mira === "painel") return;
    mira = "main";
    const i = p.time ? bars.findIndex((b) => b.time === p.time) : -1;
    for (const v of vivos) if (v.chart) { const k = i < 0 ? -1 : v.linhas.findIndex((l) => l.v[i] != null); if (k >= 0) v.chart.setCrosshairPosition(v.linhas[k].v[i] * v.mul, p.time, v.series[k]); else v.chart.clearCrosshairPosition(); }
    mira = null; legenda(p.time);
  });
  function tema() {
    const sep = cssVar("--line"), claro = document.documentElement.dataset.theme === "light";
    for (const v of vivos) if (v.chart) v.chart.applyOptions({ layout: { background: { color: "transparent" }, textColor: cssVar("--text-2") }, grid: { vertLines: { color: claro ? "rgba(60,60,67,.07)" : "rgba(255,255,255,.04)" }, horzLines: { color: "transparent" } }, rightPriceScale: { borderColor: sep }, timeScale: { borderColor: sep } });
  }
  const IC = { olho: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>', fechado: '<path d="M4 4l16 16M9.5 5.8A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-3 3.7M6 7.8A15.5 15.5 0 002.5 12S6 18.5 12 18.5c1.300 0 2.5-.3 3.600-.8"/>', ajuste: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>' };
  const bt = (acao, ic, txt) => `<button type="button" data-ac="${acao}" title="${txt}" aria-label="${txt}"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[ic]}</svg></button>`;
  let fechada = store.get("indFechada", false);
  function legenda(t) {
    const i = t ? bars.findIndex((b) => b.time === t) : bars.length - 1;
    const valores = (v) => v.marcas ? `<span class="ind-nota">${v.marcas.nota || ""}</span>` : v.linhas.map((l) => { const n = i >= 0 ? l.v[i] : null; return n == null ? "" : `<span style="color:${l.corFixa || (l.cor && !l.vol && !l.barra ? l.cor(i) : l.barra ? "inherit" : v.x.cor)}">${l.vol ? Math.round(n).toLocaleString("pt-BR") : (n * v.mul).toFixed(v.c.casas != null ? v.c.casas : casas())}</span>`; }).join(" ");
    // os botões ficam parados e só os números mudam: recriar a linha a cada movimento do mouse perderia o clique
    for (const el of document.querySelectorAll("#ind-legenda [data-ind], #ind-paineis [data-ind]")) { const v = vivos.find((y) => y.x.id === el.dataset.ind); if (v) el.querySelector(".ind-v").innerHTML = valores(v); }
  }
  function linhas() {
    const linha = (v) => { const n = escapeHtml(rot(v.x)); return `<div class="ind-l${v.x.off ? " off" : ""}" data-ind="${v.x.id}"><b>${n}</b><span class="ind-v"></span><span class="ind-bt">${bt("olho", v.x.off ? "fechado" : "olho", `${v.x.off ? "Mostrar" : "Esconder"} ${n}`)}${bt("ajuste", "ajuste", `Ajustar ${n}`)}${bt("x", "x", `Remover ${n}`)}</span></div>`; };
    const l = vivos.filter((v) => !v.c.painel);
    $("#ind-legenda").innerHTML = (fechada ? "" : l.map(linha).join("")) + (l.length > 1 ? `<button type="button" class="ind-dobra" data-ac="dobra" aria-expanded="${!fechada}">${fechada ? `${l.length} indicadores` : "Recolher"}</button>` : "");
    for (const v of vivos) if (v.c.painel) v.el.lastChild.innerHTML = linha(v);
  }
  const remover = (id) => { lista = lista.filter((x) => x.id !== id); salvar(); montar(); };
  for (const s of ["#ind-legenda", "#ind-paineis"]) {
    $(s).addEventListener("click", (e) => {
      const b = e.target.closest("[data-ac]"); if (!b) return;
      if (b.dataset.ac === "dobra") { fechada = !fechada; store.set("indFechada", fechada); linhas(); legenda(); return; }
      const id = b.closest("[data-ind]").dataset.ind, x = lista.find((y) => y.id === id);
      if (b.dataset.ac === "x") remover(id); else if (b.dataset.ac === "olho") { x.off = !x.off; salvar(); montar(); } else ajustar(id);
    });
    $(s).addEventListener("dblclick", (e) => { const l = e.target.closest("[data-ind]"); if (l && !e.target.closest("button")) ajustar(l.dataset.ind); });
  }

  // ---------- janela de indicadores ----------
  const jan = $("#ind-janela"), cfg = $("#ind-cfg"), btn = $("#btn-ind");
  let grupo = "*", fav = store.get("indFav", []) || [], editando = null, antes = null;
  jan.innerHTML = `<div class="ij-topo"><h2>Indicadores</h2><button type="button" class="ico" data-fecha aria-label="Fechar">×</button></div>
    <input id="ind-busca" type="search" placeholder="Procurar: média, RSI, Bollinger…" aria-label="Procurar indicador">
    <div class="ij-corpo"><nav aria-label="Categorias"></nav><div class="ij-lista" id="ind-cat"></div></div><p class="ij-pe" id="ind-pe" role="status"></p>`;
  function menu() {
    btn.textContent = lista.length ? `Indicadores (${lista.length})` : "Indicadores";
    if (!jan.open) return;
    const q = semAcento(jan.querySelector("#ind-busca").value.trim()), cheio = lista.filter((x) => CAT[x.t].painel).length >= MAX_PAINEL;
    jan.querySelector("nav").innerHTML = GRUPOS.map(([k, n]) => `<button type="button" data-g="${k}" class="${!q && k === grupo ? "on" : ""}">${n}</button>`).join("");
    const l = Object.entries(CAT).filter(([k, c]) => (q ? semAcento(`${c.nome} ${c.curto} ${c.sub} ${OUTROS[k] || ""}`).includes(q) : grupo === "*" || (grupo === "fav" ? fav.includes(k) : c.g === grupo)));
    const alvo = jan.querySelector("#ind-cat"), y = alvo.scrollTop;
    alvo.innerHTML = l.map(([k, c]) => {
      const n = lista.filter((x) => x.t === k).length, nao = cheio && c.painel, f = fav.includes(k);
      return `<div class="ij-l"><button type="button" class="ij-fav${f ? " on" : ""}" data-fav="${k}" aria-pressed="${f}" aria-label="${f ? "Tirar dos" : "Pôr nos"} favoritos: ${c.nome}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.5 5.200 5.7.8-4.100 4 1 5.7L12 17l-5.100 2.7 1-5.7-4.100-4 5.7-.8z"/></svg></button>
        <button type="button" class="ij-add" data-add="${k}"${nao ? " disabled" : ""}><span>${c.nome}<small>${c.sub}</small></span><em>${n ? (n > 1 ? `${n} no gráfico` : "no gráfico") : c.painel ? "abre embaixo" : ""}</em></button></div>`;
    }).join("") || `<p class="hint">${grupo === "fav" && !q ? "Clique na estrela de um indicador para ele aparecer aqui." : "Nada com esse nome."}</p>`;
    alvo.scrollTop = y;
    jan.querySelector("#ind-pe").textContent = cheio ? `Cabem ${MAX_PAINEL} indicadores embaixo do gráfico. Remova um para pôr outro.` : "Clique para adicionar. Pode pôr o mesmo mais de uma vez, com períodos diferentes.";
  }
  btn.addEventListener("click", () => { $("#camadas-pop").hidden = true; jan.showModal(); jan.querySelector("#ind-busca").value = ""; menu(); jan.querySelector("#ind-busca").focus(); });
  for (const d of [jan, cfg]) d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fecha]")) d.close(); });
  jan.addEventListener("input", menu);
  jan.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.g) { grupo = d.g; jan.querySelector("#ind-busca").value = ""; jan.querySelector("#ind-cat").scrollTop = 0; return menu(); }
    if (d.fav) { fav = fav.includes(d.fav) ? fav.filter((k) => k !== d.fav) : [...fav, d.fav]; store.set("indFav", fav); return menu(); }
    if (!d.add) return;
    const c = CAT[d.add], usadas = lista.map((x) => x.cor);
    lista.push({ id: Math.random().toString(36).slice(2, 9), t: d.add, p: c.p.map((q) => q[1]), cor: cores.find((k) => !usadas.includes(k)) || AZUL });
    salvar(); montar();
  });

  // ---------- ajuste de um indicador ----------
  const semCor = (t) => CAT[t].semCor || ["vol", "st", "sar", "aroon"].includes(t), semEsp = (t) => CAT[t].tela || ["vol", "sar"].includes(t);
  function ajustar(id) {
    const x = lista.find((y) => y.id === id); if (!x) return;
    if (editando !== id) antes = JSON.stringify(x);
    editando = id; const c = CAT[x.t];
    cfg.innerHTML = `<div class="ij-topo"><h2>${c.nome}</h2><button type="button" class="ico" data-fecha aria-label="Fechar">×</button></div><p class="hint">${c.sub[0].toUpperCase()}${c.sub.slice(1)}.</p>
      ${c.p.map(([n, , min, max, passo], i) => `<label class="ic-l">${n[0].toUpperCase()}${n.slice(1)}<input type="number" data-p="${i}" value="${x.p[i]}" min="${min}" max="${max}" step="${passo}"></label>`).join("")}
      ${(c.partes || []).map(([k, n]) => `<label class="switch-row"><span>${n}</span><input type="checkbox" data-parte="${k}" ${(x.sem || c.sem || []).includes(k) ? "" : "checked"}><span class="switch"></span></label>`).join("")}
      ${semCor(x.t) ? "" : `<label class="ic-l">Cor<input type="color" value="${x.cor}"></label>`}
      ${semEsp(x.t) ? "" : `<div class="ic-l"><span>Espessura</span><div class="segmented" role="group" aria-label="Espessura">${[[1, "Fina"], [2, "Média"], [3, "Grossa"]].map(([k, n]) => `<button type="button" data-esp="${k}" class="${(x.esp || 2) === k ? "on" : ""}">${n}</button>`).join("")}</div></div>`}
      <div class="ic-b"><button type="button" class="link" data-padrao>Voltar ao padrão</button><button type="button" class="link" data-desfaz>Desfazer</button><button type="button" class="btn-primary" data-fecha>Pronto</button></div>`;
    if (!cfg.open) cfg.showModal();
  }
  cfg.addEventListener("close", () => { editando = null; });
  cfg.addEventListener("click", (e) => {
    const b = e.target.closest("button"), x = lista.find((y) => y.id === editando); if (!b || !x) return;
    if (b.dataset.esp) x.esp = +b.dataset.esp;
    else if ("padrao" in b.dataset) { x.p = CAT[x.t].p.map((q) => q[1]); delete x.esp; delete x.sem; }
    else if ("desfaz" in b.dataset) { const o = JSON.parse(antes); x.p = o.p; x.cor = o.cor; x.esp = o.esp; x.sem = o.sem; }
    else return;
    salvar(); montar(); ajustar(x.id);
  });
  cfg.addEventListener("change", (e) => {
    const x = lista.find((y) => y.id === editando); if (!x) return;
    const parte = e.target.dataset.parte;
    if (e.target.type === "color") x.cor = e.target.value;
    else if (parte) x.sem = e.target.checked ? (x.sem || CAT[x.t].sem || []).filter((k) => k !== parte) : [...(x.sem || CAT[x.t].sem || []), parte];
    else {
      const i = +e.target.dataset.p, [, pad, min, max, passo] = CAT[x.t].p[i]; let n = parseFloat(e.target.value);
      if (!Number.isFinite(n)) n = pad;
      n = Math.min(max, Math.max(min, n)); x.p[i] = passo === 1 ? Math.round(n) : +n.toFixed(2); e.target.value = x.p[i];
    }
    salvar(); montar();
  });

  return {
    tema, sincronizar,
    copia: () => JSON.parse(JSON.stringify(lista)),
    /** Troca a lista inteira: cada aba de par tem a sua. */
    usar(l) { if (cfg.open) cfg.close(); lista = JSON.parse(JSON.stringify(l)).filter((x) => CAT[x.t]); store.set("indicadores", lista); if (bars.length) montar(); else menu(); },
    /** Chamado a cada quadro pelo canvas dos desenhos. */
    desenhar(d, pane) { for (const v of vivos) if (v.marcas && !v.x.off) desenhaEstudo(d, pane, v.marcas); },
    dados(b) { bars = b; montar(); },
    /** A última barra mexeu: refaz a conta e atualiza só a ponta. */
    vivo() {
      const i = bars.length - 1; if (i < 0) return;
      for (const v of vivos) { if (v.x.off) continue; if (v.c.tela) { v.marcas = v.c.tela(bars, v.x.p, v.x, { pips: (d) => String(Math.round(d / pip())) }); continue; } v.linhas = v.c.calc(bars, v.x.p); v.linhas.forEach((l, k) => v.series[k].update(ponto(l, i, v.mul))); }
      if (!mira) legenda();
    },
  };
}
