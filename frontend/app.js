import { criarProjecaoDia } from "./projecao_dia.js";
import { Drawings, COR_TF } from "./drawings.js";
import { criarTreino } from "./treino.js";
import { criarIndicadores } from "./indicadores.js";
import { criarAbas } from "./abas.js";
import { criarCalculadora, risco } from "./calculadora.js";
import { resultadoPos } from "./ferramentas.js";
import { criarHorarios, instante } from "./horarios.js";
import { criarAlarmes } from "./alarmes.js";
import { criarRevisao } from "./revisao.js";
import { criarProjecao } from "./projecao.js";
import { criarMoedas } from "./moedas.js";
import { criarTendencias } from "./tendencias.js";
import { criarBoleta } from "./boleta.js";
import { criarNoticias } from "./noticias.js";
import { criarBarra } from "./barra.js";
import { criarBusca } from "./busca.js";
import { criarResumo } from "./resumo.js";
import { criarAnaliseOp } from "./analise_op.js";

// =====================================================================
// Constantes e textos em linguagem simples
// =====================================================================
const LWC = window.LightweightCharts;
const TFS = ["M1", "M5", "M15", "H1", "H4", "D1"];
const TF_SEC = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400, D1: 86400, W1: 604800 };
const CTX_TF = { M1: "M15", M5: "H1", M15: "H4", M30: "H4", H1: "H4", H4: "D1", D1: "W1" };
const WATCH = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "XAUUSD"];
const COLORS = ["#0a84ff", "#ff9f0a", "#30d158", "#ff453a", "#bf5af2", "#8e8e93"];
const ESTADO = {
  spike: "em movimento forte", canal_estreito: "em tendência forte", canal_amplo: "em tendência",
  range: "lateral, sem direção", barbwire: "travado (não operar)", indefinido: "indefinido",
};
const LADO = (v) => (v === 1 ? `<b class="up">ALTA</b>` : v === -1 ? `<b class="down">QUEDA</b>` : `<b>sem direção</b>`);
const SETUP_NOME = {
  "S1-H1": "Pullback curto", "S1-L1": "Pullback curto", "S1-H2": "Pullback em 2 pernas", "S1-L2": "Pullback em 2 pernas",
  "S1F-H2": "Pullback confirmado", "S1F-L2": "Pullback confirmado", "S2-C": "1º toque na média", "S2-V": "1º toque na média",
  "S4-C": "Falso rompimento", "S4-V": "Falso rompimento", "S4F-C": "2º falso rompimento", "S4F-V": "2º falso rompimento",
  "S5-H1": "1º pullback em tendência forte", "S5-L1": "1º pullback em tendência forte",
  "S7-C": "2ª tentativa na borda do range", "S7-V": "2ª tentativa na borda do range",
  "S8-H2": "H2/L2 fiel ao livro", "S8-L2": "H2/L2 fiel ao livro",
  "S9-C": "Teste do rompimento", "S9-V": "Teste do rompimento",
  "S10-C": "Spike e canal", "S10-V": "Spike e canal",
};
const QUALIDADE = { A: "boa", B: "média", C: "fraca" };
const STATUS_TXT = { nao_acionado: "não ativou", aguardando: "esperando", em_andamento: "em andamento", pendente: "pendente" };
// =====================================================================
// Utilidades
// =====================================================================
const $ = (s) => document.querySelector(s);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("brooks." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("brooks." + k, JSON.stringify(v)); } catch { /* sem storage */ } },
};
const pad = (n) => String(n).padStart(2, "0");
const fmtFull = (t) => { const d = new Date(t * 1000); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const tickFmt = (t, type) => {
  const d = new Date(t * 1000);
  if (type === 0) return String(d.getFullYear());
  if (type === 1) return d.toLocaleString("pt-BR", { month: "short" }).replace(".", "");
  if (type === 2) return pad(d.getDate());
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const MOEDA = { USD: "US$", EUR: "€", GBP: "£", BRL: "R$" };
const simbolo = () => MOEDA[state.moeda] || state.moeda || "US$";   // moeda da conta logada no MT5
const valor = (v, sb) => (v == null ? "–" : `${v < 0 ? "−" : ""}${sb ? sb + "\u00a0" : ""}${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const money = (v) => valor(v, simbolo());
const usd = (v) => valor(v, "US$");   // bancas virtuais dos operadores
const num = (v, d = 2) => Math.abs(v).toFixed(d).replace(".", ",");
const signed = (v, d = 2) => (v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(v, d)}`);
const pipSize = (sym, d) => (sym.startsWith("XAU") ? 0.1 : d <= 3 ? 0.01 : 0.0001);
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDur = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h${pad(m)}` : `${m} min`; };
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
async function api(path, opts) {
  const r = await fetch(path, opts);
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
}
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const state = {
  symbol: store.get("symbol", "EURUSD"), tf: store.get("tf", "M5"),
  op: { sinais: true, ema: true, cores: false, ctx: false, ima: true, toque: true, zonas: false, niveis: true, estrutura: true,
    sessoes: false, fib: false, fvg: false, liquidez: true, cenarios: true, cone: false, ...store.get("op", {}),
    ...(store.get("toqueV3", false) ? {} : { toque: true, zonas: false, cone: false }) },
  trader: store.get("trader", ""), traderView: null, traderSeries: [],
  tema: store.get("visual3", false) ? store.get("tema", "auto") : "light",      // fundo branco, como nos gráficos do Al Brooks
  alertas: store.get("alertas", false),
  bars: [], feats: new Map(), emaData: [], digits: 5, ws: null, symbols: [], pares: [],
  analise: null, stats: null, banca: null, conexao: null, sessao: null, spread: null, sparks: {},
  priceLines: [], tradesIdx: new Map(), editando: null,
};
const px = (v) => (v == null ? "–" : v.toFixed(state.digits));

// =====================================================================
// Tema (automático / escuro / claro)
// =====================================================================
const mq = window.matchMedia("(prefers-color-scheme: light)");
/** Velas em preto e branco, como nos gráficos do Al Brooks: branca subiu, preta caiu. Verde e vermelho ficam para dinheiro e zonas. */
function coresVela() {
  const claro = document.documentElement.dataset.theme === "light", up = cssVar("--green"), dn = cssVar("--red");
  if (state.op.pb === false) return { upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, priceLineColor: "" };
  const traco = claro ? "#24272d" : "#b4bac4";
  return { upColor: claro ? "#ffffff" : "#e8eaee", downColor: claro ? "#24272d" : "#0b0c0f", borderUpColor: traco, borderDownColor: traco,
    wickUpColor: traco, wickDownColor: traco, priceLineColor: claro ? "#5b616b" : "#7d8490" };
}
function aplicarTema() {
  const t = state.tema === "auto" ? (mq.matches ? "light" : "dark") : state.tema;
  document.documentElement.dataset.theme = t;
  const txt = cssVar("--label-2"), sep = cssVar("--sep");
  const grid = t === "light" ? "rgba(60,60,67,0.07)" : "rgba(255,255,255,0.04)";
  for (const c of [chart, ctxChart]) {
    c.applyOptions({
      layout: { background: { color: "transparent" }, textColor: txt },
      grid: { vertLines: { color: c === chart ? grid : "transparent" }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: sep }, timeScale: { borderColor: sep },
    });
  }
  for (const s of [candles, ctxCandles]) s.applyOptions(coresVela());
  if (state.bars.length) { candles.setData(state.bars.map(colorBar)); atualizarSistema(); }
  indicadores.tema();
  document.querySelectorAll("#tema button").forEach((b) => b.classList.toggle("on", b.dataset.v === state.tema));
}
mq.addEventListener?.("change", () => state.tema === "auto" && aplicarTema());

// =====================================================================
// Gráficos
// =====================================================================
const chartOpts = {
  autoSize: true,
  layout: { background: { color: "transparent" }, textColor: "#999", fontFamily: "'IBM Plex Sans', 'Segoe UI', sans-serif", fontSize: 12 },
  crosshair: { mode: LWC.CrosshairMode.Normal },
  rightPriceScale: { scaleMargins: { top: 0.12, bottom: 0.08 } },
  timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 22, tickMarkFormatter: tickFmt },
  localization: { timeFormatter: (t) => fmtFull(t), locale: "pt-BR" },
};
const chart = LWC.createChart($("#chart"), chartOpts);
const candles = chart.addCandlestickSeries({});
const emaLine = chart.addLineSeries({ color: "#ff9f0a", lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
// O eixo conta os dias pelo horário de Londres: o "14" caía às 21h de Brasília. De perto, mostra a hora certa e põe a data na meia-noite daqui.
let eixoPerto = null;
const tickPerto = (t, type) => { const d = new Date(t * 1000); return d.getHours() || d.getMinutes() ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
// de longe só cabe a data: 12 h à frente cai no dia do forex, o mesmo nome da linha
const tickLonge = (t, type) => tickFmt(type <= 2 && TF_SEC[state.tf] < 86400 ? t + 43200 : t, type);
function ajustarEixo() {
  const sec = TF_SEC[state.tf] || 86400, perto = sec < 86400 && chart.timeScale().options().barSpacing * 86400 / sec > 420;
  if (perto === eixoPerto) return;
  eixoPerto = perto; chart.applyOptions({ timeScale: { tickMarkFormatter: perto ? tickPerto : tickLonge, allowBoldLabels: !perto } });
}
chart.timeScale().subscribeVisibleLogicalRangeChange(ajustarEixo);
const ctxChart = LWC.createChart($("#ctx-chart"), chartOpts);
const ctxCandles = ctxChart.addCandlestickSeries({ priceLineVisible: false });
const ctxEma = ctxChart.addLineSeries({ color: "#ff9f0a", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });

let barra = null;
const drawings = new Drawings({
  chart, series: candles, container: $("#chart-wrap"), canvas: $("#overlay"),
  onChange: debounce((items) => saveDrawings(items), 400),
});
drawings.magnet = state.op.ima;
store.set("visual3", true); store.set("tema", state.tema);
drawings.textoRegua = ({ p1, p2 }) => {
  const d = p2.price - p1.price, b = state.bars, i = (t) => b.filter((x) => x.time <= t).length, n = p1.time === p2.time ? 0 : i(p2.time) - i(p1.time);
  return [`${signed(d / pipSize(state.symbol, state.digits), 1)} pips (${signed(d / p1.price * 100, 2)}%)`, `${Math.abs(n)} ${Math.abs(n) === 1 ? "barra" : "barras"} · ${fmtDur(Math.abs(p2.time - p1.time) / 60)}`];
};
const indicadores = criarIndicadores({ LWC, chart, velas: candles, opcoes: chartOpts, store, $, cssVar, escapeHtml, pip: () => pipSize(state.symbol, state.digits), casas: () => state.digits, aoMudar: () => abas.mudou() });
drawings.extra = (d, pane) => indicadores.desenhar(d, pane);

/** Quanto vale um pip e a comissão do par aberto, sem arredondar. */
const valoresDaqui = () => {
  const s = state.symbol;
  if (state.valores?.s !== s) { state.valores = { s, v: null }; api(`/api/valores?symbol=${encodeURIComponent(s)}`).then((v) => { if (state.valores.s === s && v.tick) { state.valores.v = v; renderOpMini(); atualizarSistema(); } }).catch(() => { setTimeout(() => { if (state.valores.s === s && !state.valores.v) state.valores = null; }, 15000); }); }
  return state.valores.v;
};
drawings.textoPos = (it) => {
  const ps = pipSize(state.symbol, state.digits), a = Math.abs(it.p2.price - it.p1.price), r = Math.abs(it.p1.price - it.stop), v = valoresDaqui(), lote = store.get("bolLote", 0.01);
  const ganho = v ? `   ${money((a / v.tick * v.tick_valor - v.comissao_lote) * lote)}` : "", perda = v ? `   ${money(-risco(v, lote, r))}` : "";
  const res = { stop: ["teria batido no stop", -1], alvo: ["teria chegado no alvo", 1], tempo: ["não chegou no alvo nem no stop", 0], sem_entrada: ["o preço não passou na entrada", 0], aberta: ["em andamento", 0] }[resultadoPos(it, state.bars)];
  return { alvo: `Alvo ${px(it.p2.price)}   ${num(a / ps, 1)} pips${ganho}`, stop: `Stop ${px(it.stop)}   ${num(r / ps, 1)} pips${perda}`, meio: `${it.dir === 1 ? "Compra" : "Venda"} ${num(lote)}   ${num(a / r, 1)}x o risco`, res };
};
const calculadora = criarCalculadora({ state, drawings, api, $, px, num, money, pipSize });
const horarios = criarHorarios({ state, $, fmtDur, pad, api, num, pipSize: (s, d) => pipSize(s, d), alarmes: () => alarmes });
const alarmes = criarAlarmes({ $, store, beep: (hz) => beep(hz), escapeHtml: (t) => escapeHtml(t), pad, mudou: () => horarios.repintar() });
const revisao = criarRevisao({ state, api, $, num, money, escapeHtml, fmtDur, fmtFull, chaveDia: (t) => chaveDia(t) });

// ---------- contagem para a vela fechar, embaixo do preço na escala ----------
function contaVela() {
  const el = $("#conta-vela"), b = state.bars[state.bars.length - 1], tam = TF_SEC[state.tf];
  let falta = b ? b.time + tam - Math.floor(Date.now() / 1000) : -1;
  if (falta > tam && tam <= 3600) falta = falta % tam || tam;      // hora da corretora ainda não acertada: até H1 a vela fecha no mesmo minuto
  const y = b && candles.priceToCoordinate(b.close);
  el.hidden = !(falta > 0 && falta <= TF_SEC[state.tf] && state.tf !== "W1" && y != null);
  if (el.hidden) return;
  const h = Math.floor(falta / 3600), m = Math.floor(falta / 60) % 60, s = falta % 60;
  el.textContent = h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  el.style.top = y + 11 + "px"; el.style.width = chart.priceScale("right").width() - 1 + "px";
}
setInterval(contaVela, 1000);
let largAntes = 0;
new ResizeObserver(() => {
  const l = $("#chart-wrap").clientWidth;
  if (!largAntes && l) setTimeout(() => state.conferirZoom?.(), 80);      // o gráfico carregou escondido (outra página aberta) e apareceu agora
  largAntes = l; requestAnimationFrame(contaVela);
}).observe($("#chart-wrap"));

// ---------- cartão das bolinhas de notícia ----------
function marcoCard(e) {
  const el = $("#marco-card"), r = $("#chart-wrap").getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (e.target.closest?.("#marco-card")) return;
  const b = (drawings.bolinhas || []).find((q) => Math.hypot(q.x - x, q.y - y) <= 13);
  // ponte até o cartão: dá para levar o mouse da bolinha até ele
  if (!b && e.type === "pointermove" && !el.hidden) { const c = el.getBoundingClientRect(); if (e.clientX > c.left - 6 && e.clientX < c.right + 6 && e.clientY > c.top && e.clientY < c.bottom + 16) return; }
  if (!b) { el.hidden = true; drawings.marcoVivo = null; return; }
  if (drawings.marcoVivo === b.grupo.time && !el.hidden) return;
  drawings.marcoVivo = b.grupo.time;
  const min = Math.round((b.grupo.time - Date.now() / 1000) / 60), q = min > 0 ? `em ${fmtDur(min)}` : min > -2 ? "agora" : `há ${fmtDur(-min)}`;
  const EX = { T: "Começa a sessão da Ásia. Costuma ser calma no euro.", L: "Começa a sessão da Europa. O movimento costuma aumentar.", N: "Abrem as ações nos EUA. O movimento costuma aumentar.", F: "Bancos fecham o preço de referência do dia. Pode dar um tranco curto." };
  const letra = (n) => (/T.quio/.test(n) ? "T" : /NY/.test(n) ? "N" : /Fixing/.test(n) ? "F" : "L");
  el.innerHTML = `<div class="mc-t">${fmtFull(b.grupo.time).slice(-5)} <span>${q}</span></div>` + b.grupo.itens.map((m) => m.tipo === "abertura" ? `<div><b>${escapeHtml(m.nome)}</b><small>${EX[letra(m.nome)]}</small></div>`
    : `<div><b>${escapeHtml(m.moeda)} · ${escapeHtml(m.nome)}</b><small>${m.impacto >= 3 ? `<span class="down">Impacto forte</span>` : m.impacto === 2 ? "Impacto médio" : "Impacto baixo"}${m.previsao ? ` · previsto ${escapeHtml(m.previsao)}` : ""}${m.anterior ? ` · anterior ${escapeHtml(m.anterior)}` : ""}</small></div>`).join("");
  const nt = b.grupo.itens.find((m) => m.tipo !== "abertura");
  el.innerHTML += `${nt && nt.time > Date.now() / 1000 - 3600 ? `<button type="button" class="link" data-pj="${escapeHtml(nt.moeda)}" data-t="${nt.time}">Projetar no gráfico</button> ` : ""}<button type="button" class="link"${nt ? ` data-t="${nt.time}" data-mo="${escapeHtml(nt.moeda)}"` : ""}>${nt ? "Entender a notícia" : "Ver todas as notícias"}</button>`;
  el.hidden = false; el.style.borderLeftColor = b.cor;
  el.style.left = Math.max(6, Math.min(r.width - el.offsetWidth - 6, b.x - el.offsetWidth / 2)) + "px"; el.style.top = Math.max(4, b.y - 16 - el.offsetHeight) + "px";
}
$("#chart-wrap").addEventListener("pointermove", marcoCard);
$("#chart-wrap").addEventListener("pointerdown", marcoCard);
$("#chart-wrap").addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { $("#marco-card").hidden = true; drawings.marcoVivo = null; } });
$("#marco-card").addEventListener("mousedown", (e) => e.stopPropagation());
$("#marco-card").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  $("#marco-card").hidden = true; drawings.marcoVivo = null;
  if (b.dataset.pj) noticias.projetar(+b.dataset.t, b.dataset.pj, state.symbol);
  else { if (b.dataset.t) noticias.mostrar(+b.dataset.t, b.dataset.mo); location.hash = "noticias"; }
});

// ---------- alerta de preço (linha com "Avisar aqui") ----------
function alertasDePreco(bar) {
  const ch = state.symbol, ant = state.precoAnt;
  state.precoAnt = { ch, p: bar.close };
  if (ant?.ch !== ch || ant.p === bar.close) return;
  const bateu = drawings.items.filter((i) => i.alerta && (ant.p - i.price) * (bar.close - i.price) <= 0 && ant.p !== i.price);
  if (!bateu.length) return;
  drawings.items = drawings.items.filter((i) => !bateu.includes(i)); drawings.zerar(); saveDrawings(drawings.items);
  const txt = `${ch} chegou em ${bateu.map((i) => px(i.price)).join(" e ")}`, el = $("#aviso");
  el.innerHTML = `<b>${escapeHtml(txt)}</b><button type="button">Fechar</button>`; el.hidden = false; el.lastChild.onclick = () => { el.hidden = true; };
  beep(); try { if (window.Notification && Notification.permission === "granted") new Notification(txt); } catch { /* sem notificação */ }
}

const BAR_COLORS = () => ({ alta_forte: cssVar("--green"), alta: "#5f9d92", doji: "#8e8e93", baixa: "#c46a70", baixa_forte: cssVar("--red") });
function colorBar(b) {
  if (!state.op.cores) return b;
  const f = state.feats.get(b.time);
  const c = f && BAR_COLORS()[f.tipo];
  return c ? { ...b, color: c, borderColor: c, wickColor: c } : b;
}

// =====================================================================
// Carga do gráfico
// =====================================================================
const guardados = new Map();   // par|tempo já abertos: voltar para uma aba mostra na hora e atualiza em seguida
let mostrando = "";
async function load({ full = true } = {}) {
  const { symbol, tf } = state, chave = `${symbol}|${tf}`, aqui = () => symbol === state.symbol && tf === state.tf;
  let lento;
  if (full) {
    state.ultimoSinal = undefined;
    $("#symbol").textContent = symbol;
    drawings.tf = tf; barra?.pintar();
    document.querySelectorAll("#tfs button").forEach((b) => b.classList.toggle("on", b.dataset.tf === tf));
    document.querySelectorAll(".pair").forEach((p) => p.classList.toggle("sel", p.dataset.s === symbol));
    if (mostrando !== chave) {
      state.stats = null; drawings.setItems([]);
      const g = guardados.get(chave);
      if (g) mostrar(g, symbol, tf, true);
      else {                        // nunca deixa as velas de um par debaixo do nome de outro
        esvaziar("Carregando o gráfico…");
        lento = setTimeout(() => { if (aqui() && mostrando !== chave) $("#legend").textContent = `Primeira vez no ${symbol}: buscando as velas no MT5…`; }, 1500);
      }
    }
    api(`/api/drawings/${encodeURIComponent(symbol)}`).catch(() => []).then((d) => { if (aqui()) drawings.setItems(d); });
  }
  let data;
  try {
    data = await api(`/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${tf}&count=1500`);
  } catch (e) {
    if (full && aqui()) esvaziar(`Sem dados para ${symbol}`);
    return;
  } finally { clearTimeout(lento); }
  guardados.delete(chave); guardados.set(chave, data);
  if (guardados.size > 12) guardados.delete(guardados.keys().next().value);
  if (!aqui()) return;
  mostrar(data, symbol, tf, full && mostrando !== chave);
  if (data.incompleto) { clearTimeout(state.completa); state.completa = setTimeout(() => { if (aqui()) load({ full: false }); }, 5000); }   // par novo: o histórico antigo chega depois
  if (full) { openStream(); loadCtx(); renderEco(); state.faltaStats = chave; }
  if (state.faltaStats === chave && !data.incompleto) { state.faltaStats = ""; loadStats(); }      // o cálculo longo espera o histórico inteiro
  if (state.trader) loadTrader();
}
/** Tira tudo do gráfico enquanto o par novo não chega. */
function esvaziar(txt) {
  if (state.ws) { state.ws.onclose = null; state.ws.close(); state.ws = null; }
  mostrando = ""; state.bars = []; state.emaData = []; state.feats = new Map(); state.analise = null;
  candles.setData([]); emaLine.setData([]); drawings.setBars([], TF_SEC[state.tf], state.digits); drawings.setItems([]); indicadores.dados([]);
  renderSinais(); renderDecisao(); contaVela();
  $("#preco").textContent = "–"; $("#var24").textContent = "–"; $("#var24").className = "var24"; $("#legend").textContent = txt;
}
function mostrar(data, symbol, tf, focando) {
  // chegaram velas mais antigas no mesmo gráfico: a tela fica parada onde estava
  const t0 = !focando && mostrando === `${symbol}|${tf}` ? state.bars[0]?.time : null, antes = t0 == null ? 0 : data.bars.findIndex((b) => b.time === t0);
  const visivel = antes > 0 ? chart.timeScale().getVisibleLogicalRange() : null;
  mostrando = `${symbol}|${tf}`;
  state.bars = data.bars;
  state.digits = data.digits;
  state.feats = new Map(data.barras.map((f) => [f.time, f]));
  state.emaData = data.ema20;
  state.analise = data;
  const minMove = 1 / 10 ** state.digits;
  candles.applyOptions({ priceFormat: { type: "price", precision: state.digits, minMove } });
  emaLine.applyOptions({ priceFormat: { type: "price", precision: state.digits, minMove } });
  candles.setData(state.bars.map(colorBar));
  emaLine.setData(state.op.ema ? state.emaData : []);
  drawings.setBars(state.bars, TF_SEC[tf], state.digits);
  if (visivel) chart.timeScale().setVisibleLogicalRange({ from: visivel.from + antes, to: visivel.to + antes });
  if (focando) {
    candles.priceScale().applyOptions({ autoScale: true });   // a escala arrastada à mão num par esconderia as velas do outro
    const n = state.bars.length;   // abre focado na ação recente (estrutura legível)
    let mexeuZoom = false;
    for (const ev of ["wheel", "pointerdown"]) $("#chart-wrap").addEventListener(ev, () => { mexeuZoom = true; }, { once: true, passive: true });
    const focar = () => chart.timeScale().setVisibleLogicalRange({ from: n - 90, to: n + 22 });
    focar();
    // na abertura o gráfico ainda pode estar sem tamanho e ignorar o zoom: confere de novo depois que a tela assenta
    state.conferirZoom = () => {
      const v = chart.timeScale().getVisibleLogicalRange();
      if (symbol === state.symbol && tf === state.tf && v && !mexeuZoom && (v.to - v.from > 130 || v.to < n)) focar();
    };
    for (const ms of [60, 400, 1200, 2500]) setTimeout(state.conferirZoom, ms);
  }
  indicadores.dados(state.bars); contaVela();
  renderSinais();
  renderLeitura();
  renderPreco(); renderOpMini();
  updateLegend(null);
  renderDecisao();
}

// =====================================================================
// "Ver como": o gráfico com os olhos de um operador
// =====================================================================
const COR_SERIE = () => ({ green: cssVar("--green"), red: cssVar("--red"), blue: cssVar("--blue"), orange: cssVar("--orange"), purple: cssVar("--purple"), gray: cssVar("--gray") });
function limparTrader() {
  for (const s of state.traderSeries) chart.removeSeries(s);
  state.traderSeries = [];
  state.traderView = null;
  $("#radar-tile").hidden = true;
  $("#setup-tile").hidden = false;
}
const linhaR = (a, b) => `<div class="om-l"><span>${a}</span><span>${b}</span></div>`;
const pipsDe = (a, b) => `${num(Math.abs(a - b) / pipSize(state.symbol, state.digits), 1)} pips`;
/** "-1,1R" em português: quantas vezes o que arriscou. */
function resultadoR(t, v) {
  if (t.status === "pendente") return "Ordem esperando o preço.";
  if (t.status === "aberto") return t.r_atual != null ? `Aberta, agora ${t.r_atual >= 0 ? "ganhando" : "perdendo"} ${num(Math.abs(t.r_atual), 1)}x o risco.` : "Ainda aberta.";
  if (v.id === "niederhoffer") return `${t.r > 0 ? "Ganhou" : "Perdeu"} ${num(Math.abs(t.r), 1)} barras médias. Este robô não usa stop de verdade.`;
  const q = num(Math.abs(t.r), 1);
  if (t.r > 0) return `Ganhou ${q}x o que arriscou, já com custo. Arriscando € 1, seriam € ${num(t.r)}.`;
  const custo = -t.r - 1;
  return `Perdeu ${q}x o que arriscou${custo >= 0.005 && custo < 0.6 ? `: 1 do stop e ${num(custo)} de custo (spread e comissão)` : ", já com custo"}. Arriscando € 1, seriam € ${num(-t.r)}.`;
}
function htmlTrade(t, v) {
  const p = (x) => Number(x).toFixed(state.digits);
  return `<b>${t.dir === 1 ? "Comprou" : "Vendeu"} em ${p(t.entrada)}</b><small>${fmtFull(t.entrada_t)}${t.saida_t ? ` até ${fmtFull(t.saida_t)}` : ""}</small>
    ${t.motivo ? `<div>Por quê: ${escapeHtml(t.motivo)}.</div>` : ""}<div>${resultadoR(t, v)}</div><small>Stop ${p(t.stop)} (${pipsDe(t.entrada, t.stop)})${t.alvo != null ? ` · alvo ${p(t.alvo)} (${pipsDe(t.entrada, t.alvo)})` : ""}</small>`;
}
function htmlProxima(v) {
  const q = v.proxima, p = (x) => Number(x).toFixed(state.digits), ultimo = state.bars[state.bars.length - 1]?.close;
  const planos = q.planos.map((o) => {
    const lado = o.dir === 1 ? "Compra" : "Venda";
    const t = q.tipo === "aberto" ? `${o.dir === 1 ? "Comprou" : "Vendeu"} em ${p(o.entrada)}` : o.toca ? `${lado} se o preço tocar ${p(o.entrada)}`
      : o.agora ? `${lado} na próxima vela, se esta fechar onde está` : `${lado} se a vela de ${v.tf} fechar ${o.gatilho > ultimo ? "acima" : "abaixo"} de ${p(o.gatilho)}`;
    return `<div class="plano-r"><b>${t}</b>${o.motivo ? `<div>Por quê: ${escapeHtml(o.motivo)}.</div>` : ""}${q.tipo === "aberto" ? "" : linhaR(o.toca ? "Entrada" : "Entrada perto de", p(o.entrada))}
      ${linhaR("Stop", `${p(o.stop)} · ${pipsDe(o.entrada, o.stop)}`)}${linhaR(o.alvo != null ? "Alvo" : "Saída", o.alvo != null ? `${p(o.alvo)} · ${pipsDe(o.entrada, o.alvo)}` : escapeHtml(q.saida || "sem alvo fixo"))}
      ${!o.volume ? "" : linhaR("Volume", o.volume.cabe ? `${fLote(o.volume.lote)} lote · arrisca ${usd(o.volume.risco)} (${num(o.volume.risco_pct, 1)}%)` : `fica de fora: 0,01 arriscaria ${usd(o.volume.risco)}`)}</div>`;
  }).join("");
  return planos + (q.txt ? `<p class="hint" style="margin:6px 0 0">${escapeHtml(q.txt)}${q.preco ? ` Agora isso fica em ${p(q.preco)}.` : ""}</p>` : "");
}
/** Cartão ao passar o mouse (ou tocar) numa entrada do robô. */
function tradeCard(e) {
  const el = $("#trade-card"), v = state.trader && state.traderView, r = $("#chart-wrap").getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const area = (q) => (q.x2 - q.x1) * (q.y2 - q.y1);
  const q = v && $("#marco-card").hidden && (drawings.tradesTela || []).filter((t) => x >= t.x1 && x <= t.x2 && y >= t.y1 && y <= t.y2).sort((a, b) => area(a) - area(b))[0];
  if (!q) { el.hidden = true; return; }
  el.innerHTML = htmlTrade(q.t, v); el.hidden = false; el.style.borderLeftColor = q.cor;
  el.style.left = Math.max(6, Math.min(r.width - el.offsetWidth - 70, x + 16)) + "px";
  el.style.top = Math.max(4, Math.min(r.height - el.offsetHeight - 34, y + 16)) + "px";
}
for (const ev of ["pointermove", "pointerdown"]) $("#chart-wrap").addEventListener(ev, tradeCard);
$("#chart-wrap").addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") $("#trade-card").hidden = true; });
/** O que houve depois desta marca: andou a favor o mesmo que arriscava, ou passou antes da ponta? `salto`: barras até dar para vê-la. */
function depoisDoCandle(c, salto = 0, dele = "dele") {
  const i = state.bars.findIndex((b) => b.time === c.time) + salto, b = i >= salto ? state.bars[i] : null;
  if (!b) return "";
  const risco = Math.abs(b.close - c.preco), lado = c.dir === 1 ? "subir" : "cair", ponta = c.dir === 1 ? "mínima" : "máxima", alvo = b.close + c.dir * risco;
  if (!(risco > 0)) return "";
  for (let k = i + 1; k < state.bars.length; k++) {
    const v = state.bars[k], n = k - i, q = `${n} vela${n > 1 ? "s" : ""} depois`;
    if (c.dir === 1 ? v.low < c.preco : v.high > c.preco) return `<b class="down">Falhou:</b> ${q}, o preço passou da ${ponta} ${dele} (${px(c.preco)}).`;
    if (c.dir === 1 ? v.high >= alvo : v.low <= alvo) return `<b class="up">Deu certo:</b> ${q}, o preço chegou em ${px(alvo)}, o mesmo tanto que arriscava.`;
  }
  return `<b>Em aberto.</b> Dá certo se ${lado} até ${px(alvo)}. Perde o valor se passar de ${px(c.preco)}.`;
}
const PD_DEPOIS = {
  duplo: ["O livro espera queda do tamanho da figura, mas só depois de fechar abaixo da linha tracejada.", "O livro espera alta do tamanho da figura, mas só depois de fechar acima da linha tracejada."],
  oco: ["O livro espera queda do tamanho da cabeça até a linha tracejada, depois de fechar abaixo dela.", "O livro espera alta do tamanho da cabeça até a linha tracejada, depois de fechar acima dela."],
  pavio: ["O livro espera queda. Ganha peso se a vela seguinte fechar abaixo da mínima dele.", "O livro espera alta. Ganha peso se a vela seguinte fechar acima da máxima dele."],
  engolfo: ["O livro espera que a queda continue. Numa alta forte, muitas vezes é só uma pausa.", "O livro espera que a alta continue. Numa queda forte, muitas vezes é só uma pausa."],
  estrela: ["O livro espera que a alta termine ali e o preço comece a cair.", "O livro espera que a queda termine ali e o preço comece a subir."],
};
const histTexto = (h) => !h ? `Ainda não medi esta marca no ${state.tf}.` : `De cada 100, uns <b>${num(h.acerto * 100, 0)}</b> deram certo${Math.abs(h.acerto - 0.5) < 0.035 ? ", quase cara ou coroa" : h.acerto < 0.5 ? ", menos que cara ou coroa" : ""}. ${h.exp < -0.005 ? "Com o custo, perdeu dinheiro." : h.exp < 0.05 ? "Com o custo, ficou no zero a zero." : "Com o custo, sobrou um pouco, mas são poucos casos para confiar."}`;
const histNota = (h) => !h ? "" : `<small>${h.n.toLocaleString("pt-BR")} casos em 4 pares, com alvo igual ao risco. Sozinho, não é sinal de entrada.</small>`;
const quadro = (tit, sub, oque, depois, aqui, hist) => `<div class="mc-t">${tit} <span>${sub}</span></div><div>${oque}</div><div><small>O que pode vir depois</small>${depois}</div>`
  + (aqui ? `<div><small>Neste caso</small>${aqui}</div>` : "") + (hist ? `<div><small>No histórico do ${state.tf}</small>${hist}</div>` : "");
const SETUP_OQUE = {
  S1: "O preço recuou numa tendência e voltou a andar a favor dela.", S1F: "Recuo até a média, com uma vela de virada a favor da tendência.", S2: "Primeira vez que o preço encosta na média depois de muito tempo longe dela.",
  S4: "O preço furou a borda da lateral e voltou para dentro.", S4F: "Segunda vez que o preço fura a borda da lateral e volta para dentro.", S5: "Primeiro recuo de uma tendência forte.", S7: "Segunda tentativa de virar na borda da lateral.",
  S8: "Recuo em duas pernas, contado como no livro do Al Brooks.", S9: "O preço rompeu, voltou para testar o lugar e segurou.", S10: "Depois de um disparo e de um canal, o canal quebrou e o preço pode voltar ao começo dele." };
/** Marcas dos indicadores Smart Money, Elliott e divergência. */
function htmlEstudo(p) {
  const l = p.dir === 1, h = state.analise?.padroes?.pesquisa?.[p.med], hist = histTexto(h) + histNota(h), lado = l ? "alta" : "queda", sub = l ? "aponta para alta" : "aponta para queda";
  const caso = () => (p.i == null || !state.bars[p.i] ? "" : depoisDoCandle({ dir: p.dir, preco: p.preco, time: state.bars[p.i].time }, 0, "do movimento"));
  if (p.med === "bos") return quadro("BOS", sub, `Quebra de estrutura: uma vela fechou ${l ? "acima do último topo" : "abaixo do último fundo"}, no mesmo sentido da quebra anterior.`, `Espera-se que a ${lado} continue, muitas vezes depois de um recuo.`, caso(), hist);
  if (p.med === "choch") return quadro("CHoCH", sub, `Mudança de caráter: a primeira quebra contra o movimento que vinha. Uma vela fechou ${l ? "acima do último topo" : "abaixo do último fundo"}.`, `Pode ser o começo de uma ${lado}. Em mercado lateral aparece toda hora e não vale nada.`, caso(), hist);
  if (p.med === "bloco" || p.med === "vazio") {
    const z = p.z, bl = p.med === "bloco";
    return quadro(bl ? "Order block" : "FVG", l ? "de compra" : "de venda", bl ? `A última vela contrária antes do movimento que quebrou a estrutura, de ${px(z.de)} a ${px(z.ate)}.` : `Vazio de três velas: o preço andou tão rápido que pulou de ${px(z.de)} a ${px(z.ate)}.`,
      `A ideia é o preço voltar ali e retomar a ${lado}. ${bl ? `Se fechar ${l ? "abaixo" : "acima"} dele, deixa de valer e some.` : "Quando é preenchido inteiro, some."}`, z.toque == null ? "O preço ainda não voltou nele." : "O preço já voltou nele uma vez e ele segurou. A primeira volta é a que se costuma usar.", hist);
  }
  if (p.med === "varrida") return quadro(p.g.topo ? "Topos iguais" : "Fundos iguais", px(p.g.preco), `Dois ${p.g.topo ? "topos" : "fundos"} quase no mesmo preço. Muita gente deixa o stop logo ${p.g.topo ? "acima" : "abaixo"}.`, `É comum o preço passar um pouco, pegar esses stops e voltar. Só conta como varrida se a vela fechar de volta.`, "Ainda não foi varrido.", hist);
  if (p.med === "diverg") return quadro("Divergência", sub, `O preço fez ${l ? "um fundo mais baixo" : "um topo mais alto"}, mas o IFR foi de ${num(p.ra, 0)} para ${num(p.rb, 0)}: a ${l ? "queda" : "alta"} perdeu força.`, `Espera-se uma pausa ou uma virada para ${lado}. Em tendência forte, aparecem várias antes de virar.`, caso(), hist);
  if (p.med === "abc") return quadro(`Onda ${p.onda}`, "correção", `Depois de cinco ondas, Elliott espera uma correção em três: A, B e C. A B não pode passar do fim da 5.`, `Terminada a C, o livro espera que a ${lado} volte.`, "", "Não medi esta parte: só se sabe que a C acabou bem depois.");
  if (p.med === "onda5") return quadro("Onda 5", "fim do impulso", `As cinco ondas estão completas e cumprem as três regras.`, `O livro espera uma correção: ${l ? "alta" : "queda"} em três ondas, A, B e C.`, caso(), hist);
  if (p.med === "onda4") return quadro(p.onda === 5 ? "Alvo da onda 5" : "Onda 4", "falta a 5", `As ondas 1 a 4 cumprem as regras até aqui. A 4 não entrou no espaço da 1.`, `O livro espera uma última ${lado}${p.alvo ? `, até perto de ${px(p.alvo[0])} a ${px(p.alvo[1])}` : ""}. Se o preço voltar além do fim da onda 1, a contagem está errada.`, p.alvo ? "" : caso(), hist);
  return quadro(`Onda ${p.onda}`, p.sobe === 1 ? "impulso de alta" : "impulso de queda", { 1: "O primeiro movimento da nova direção. Só dá para saber depois.", 2: "Recuo da onda 1. Não pode passar do começo dela.", 3: "Costuma ser a mais longa e forte. Nunca é a menor das três que andam a favor." }[p.onda] || "Recuo da onda 3. Não pode entrar no espaço da onda 1.",
    "A contagem só aparece quando as ondas seguintes já fecharam. Outra pessoa pode contar diferente no mesmo gráfico.", "", "");
}
/** Letras, setinhas e linhas do gráfico. */
function htmlMarca(p) {
  if (p.tipo === "estudo") return htmlEstudo(p);
  const l = p.dir === 1, h = state.analise?.padroes?.pesquisa?.[p.tipo], hist = histTexto(h) + histNota(h);
  if (p.tipo === "h1" || p.tipo === "h2") {
    const n2 = p.tipo === "h2";
    return quadro(p.txt, l ? "alta" : "queda", `${n2 ? "Segunda" : "Primeira"} tentativa de retomar a ${l ? "alta" : "queda"} depois de um recuo: esta vela passou da ${l ? "máxima" : "mínima"} da anterior.${p.txt === "H1" ? " Não tem a ver com o gráfico de 1 hora." : ""}`,
      n2 ? `Al Brooks prefere esta à primeira: quem apostou contra já tentou duas vezes. Espera-se que a ${l ? "alta" : "queda"} continue.` : `Espera-se que a ${l ? "alta" : "queda"} continue. Se falhar, é comum vir outro recuo e depois o ${l ? "H2" : "L2"}.`, depoisDoCandle(p, 0, "desta vela"), hist);
  }
  if (p.tipo === "romp") return quadro("Rompimento", l ? "para cima" : "para baixo", `Três velas fortes seguidas de ${l ? "alta" : "queda"}. A setinha marca a primeira.`, `Costuma vir uma pausa e depois mais um trecho ${l ? "de alta" : "de queda"}. Se o preço devolver tudo logo, o rompimento falhou.`, depoisDoCandle(p, 2, "da primeira vela"), hist);
  if (p.tipo === "virada") {
    const nome = p.topo ? "Topo" : "Fundo", i = state.bars.findIndex((b) => b.time === p.time), k = i < 0 ? -1 : state.bars.findIndex((b, j) => j > i && (p.topo ? b.high > p.preco : b.low < p.preco));
    return quadro(`${nome} mais ${l ? "alto" : "baixo"}`, "que o anterior", p.topo === l ? `O preço foi mais longe que no último ${nome.toLowerCase()}: a ${l ? "alta" : "queda"} tem força.` : `O preço parou antes do último ${nome.toLowerCase()}: a ${l ? "queda" : "alta"} perdeu força.`,
      `Topos e fundos subindo formam uma alta; descendo, uma queda. Um sozinho ainda não muda a tendência.`, i < 0 ? "" : k < 0 ? `O preço ainda não passou de ${px(p.preco)}.` : `${k - i} velas depois, o preço passou de ${px(p.preco)}.`, "É leitura do gráfico, não tem acerto para medir. Só aparece 3 velas depois da ponta.");
  }
  if (p.tipo === "bandeira") return quadro("Bandeira", l ? "de alta" : "de queda", `Pausa curta depois de um rompimento, sem devolver metade do caminho.`, `O livro espera mais um trecho ${l ? "de alta" : "de queda"}.`, "", "Só desenho a bandeira depois que o preço sai dela a favor. Por isso ela parece acertar sempre: não conte como acerto.");
  if (p.tipo === "linha") return quadro(p.l.nome, l ? "linha de tendência de alta" : "linha de tendência de baixa", `Liga os ${l ? "fundos que sobem" : "topos que descem"} do ${p.l.tf || state.tf}. O preço já encostou nela ${p.l.toques} vezes.${p.l.confirmada ? "" : " Com só 2 toques ela ainda não está confirmada: dois pontos sempre formam uma reta."}`,
    `Enquanto segura, é um lugar onde o preço pode ${l ? "parar de cair" : "parar de subir"}. Se fechar do outro lado, a ${l ? "alta" : "queda"} perdeu força.`, p.l.rompida ? "Já foi rompida: fica mais um pouco como referência e some." : "Ainda está de pé.", `${MEDIDO.linha} Use para ler a tendência, não como ordem de entrada.`);
  if (p.tipo === "canal") return quadroCanal(p.c, quadro);
  const s = p.s, r = s.resultado || {}, oque = SETUP_OQUE[s.setup.split("-")[0]] || "";
  const nota = r.status === "fechado" ? `<b class="${r.r > 0 ? "up" : "down"}">${r.r > 0 ? "Ganhou" : "Perdeu"}</b> ${num(Math.abs(r.r))}x o que arriscou, já com custo.` : `<b>${{ aguardando: "Esperando", em_andamento: "Em andamento", pendente: "Pendente" }[r.status] || ""}</b> ${r.status === "aguardando" ? `o preço chegar em ${px(s.entrada)}.` : ""}`;
  return quadro(SETUP_NOME[s.setup] || s.setup, l ? "compra" : "venda", `${oque} A cor da seta diz o resultado: verde ganhou, vermelha perdeu, azul ainda não acabou.`, `A ideia é ${l ? "subir" : "cair"} até ${px(s.alvo1)} e depois ${px(s.alvo2)}. Dá errado se passar de ${px(s.stop)}.`, nota, veredito(s.setup).txt);
}
/** Medido em 16/12/2026 nos 4 pares principais, M5, M15 e H1: segurar = voltar 1 ATR antes de passar 1 ATR. */
const MEDIDO = {
  linha: "Testei em 4 pares: estas linhas seguraram o preço em 46 de cada 100 toques. Linhas postas ao acaso, também 46.",
  zona: "Testei em 4 pares: as zonas seguraram o preço em 49 de cada 100 toques. Faixas postas ao acaso, também 49.",
  canal: "Testei em 4 pares: as bordas seguraram em 46 de cada 100 toques, contra 47 de bordas ao acaso. Depois de romper, o preço seguiu para o lado do rompimento em 49 de cada 100.",
};
const nomeCanal = (c) => `${c.tipo === "funil" ? "Funil" : "Canal"}${c.inclina > 0 ? " de alta" : c.inclina < 0 ? " de baixa" : c.tipo === "canal" ? " lateral" : ""}`;
function quadroCanal(c, quadro) {
  const funil = c.tipo === "funil", saiu = c.rompido;
  return quadro(nomeCanal(c), saiu ? `rompido para ${saiu > 0 ? "cima" : "baixo"}` : c.grau === 0 ? "aproximado" : `${c.toques} toques nas bordas${c.grau === 1 ? ", a confirmar" : ""}`,
    funil ? "As duas bordas vão se fechando: os movimentos estão cada vez menores." : `O preço anda entre duas bordas paralelas, ${c.inclina > 0 ? "subindo" : c.inclina < 0 ? "caindo" : "de lado"}. A borda de cima é resistência e a de baixo, suporte.${c.grau === 0 ? " Aqui o preço não respeitou bordas claras: este canal só mostra a direção média e até onde ele foi." : ""}`,
    saiu ? `O preço fechou fora pela borda de ${saiu > 0 ? "cima" : "baixo"}. Se voltar para dentro logo, foi rompimento falso.` : funil ? "Quando o espaço acaba, o preço precisa sair para um lado. O desenho não diz qual." : "O canal acaba quando uma vela fecha fora dele.",
    `Hoje tem ${num((c.largura || 0) / 10 ** -((state.digits === 3 || state.digits === 5) ? state.digits - 1 : state.digits), 1)} ${state.digits === 3 || state.digits === 5 ? "pips" : "pontos"} de largura.`, `${MEDIDO.canal} Use para ler o gráfico, não como ordem de entrada.`);
}
/** Texto da zona: fatos que dá para conferir no gráfico, no lugar de uma nota. */
const toquesZona = (z) => `${z.toques} toque${z.toques === 1 ? "" : "s"}`;
function htmlPadrao(q) {
  if (!PD_EXPLICA[q.p.tipo]) return htmlMarca(q.p);
  const p = q.p, l = p.dir === 1 ? 1 : 0, h = state.analise?.padroes?.pesquisa?.[p.tipo];
  const aqui = !q.figura ? depoisDoCandle(p) : { formando: `<b>Ainda formando.</b> Só vale se fechar ${l ? "acima" : "abaixo"} de ${px(p.pescoco[1].preco)}.`, confirmado: `<b>Confirmado.</b> O alvo da figura é ${px(p.alvo)}. Falha se passar de ${px(p.stop)}.`,
    falhou: `<b class="down">Falhou:</b> o preço voltou e passou da figura.`, alvo: `<b class="up">Deu certo:</b> chegou no alvo da figura.` }[p.estado];
  const fim = histTexto(h);
  return `<div class="mc-t">${p.nome} <span>aponta para ${l ? "alta" : "baixa"}</span></div><div>${PD_EXPLICA[p.tipo][l]}</div>
    <div><small>O que pode vir depois</small>${PD_DEPOIS[p.tipo][l]}</div>${aqui ? `<div><small>Neste caso</small>${aqui}</div>` : ""}
    <div><small>No histórico do ${state.tf}</small>${fim}${histNota(h)}</div>`;
}
/** As setas dos setups são do próprio gráfico: acha a seta pela vela debaixo do mouse. */
function setaSinal(x, y) {
  const t = chart.timeScale().coordinateToTime(x), s = t && sinaisVisiveis().filter((q) => q.time === t).at(-1), b = s && state.bars.find((q) => q.time === t);
  if (!b) return null;
  const yy = candles.priceToCoordinate(s.dir === 1 ? b.low : b.high), y1 = s.dir === 1 ? yy : yy - 30, y2 = s.dir === 1 ? yy + 30 : yy;
  return yy != null && y >= y1 && y <= y2 ? { p: { tipo: "sinal", dir: s.dir, s }, cor: cssVar(s.resultado?.status !== "fechado" ? "--blue" : s.resultado.r > 0 ? "--green" : "--red"), y1, y2 } : null;
}
/** Quadro ao passar o mouse (ou tocar) em qualquer marca do gráfico. */
function padraoCard(e) {
  const el = $("#padrao-card"), r = $("#chart-wrap").getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const longe = (t) => Math.hypot((t.x1 + t.x2) / 2 - x, (t.y1 + t.y2) / 2 - y);       // marcas coladas: vale a mais perto do mouse
  const q = !drawings.puxa && e.target.tagName === "CANVAS" && $("#marco-card").hidden && $("#trade-card").hidden
    && ((drawings.padroesTela || []).filter((t) => x >= t.x1 && x <= t.x2 && y >= t.y1 && y <= t.y2).sort((a, b) => longe(a) - longe(b))[0] || setaSinal(x, y));
  if (!q) { el.hidden = true; return; }
  el.innerHTML = htmlPadrao(q); el.hidden = false; el.style.borderLeftColor = q.cor;
  el.style.left = Math.max(6, Math.min(r.width - el.offsetWidth - 70, x + 16)) + "px";
  // do lado que tiver espaço, para não cobrir o próprio padrão
  const baixo = q.y2 + 12, cima = q.y1 - 12 - el.offsetHeight;
  el.style.top = Math.max(4, baixo + el.offsetHeight < r.height - 30 ? baixo : cima > 4 ? cima : r.height - el.offsetHeight - 30) + "px";
}
for (const ev of ["pointermove", "pointerdown"]) $("#chart-wrap").addEventListener(ev, padraoCard);
$("#chart-wrap").addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") $("#padrao-card").hidden = true; });
// a projeção do robô cabe na tela, desde que não esprema as velas
candles.applyOptions({ autoscaleInfoProvider: (orig) => {
  const r = orig(), q = state.trader && state.traderView?.proxima, nt = state.noticia?.symbol === state.symbol ? state.noticia : null, un = state.bars?.at?.(-1);
  if (!r?.priceRange || (!q && !(nt && un))) return r;
  let { minValue: a, maxValue: b } = r.priceRange; const folga = (b - a) * 0.7, a0 = a - folga, b0 = b + folga;
  for (const v of [...(nt && un ? [un.close + nt.dist * 1.15, un.close - nt.dist * 1.15] : []), ...(q ? [q.preco, ...q.planos.flatMap((p) => [p.entrada, p.stop, p.alvo])] : [])]) if (v != null && v > a0 && v < b0) { a = Math.min(a, v); b = Math.max(b, v); }
  return { ...r, priceRange: { minValue: a, maxValue: b } };
} });

/** Banca do robô escolhido: a mesma simulação da página Robôs (todos os ativos dele, com custos). */
function htmlBancaRobo(v) {
  const o = (state.operadores || []).find((x) => x.id === v.id), j = o?.curriculo?.janelas;
  if (!j?.["180"]) return "";
  const a = j["180"], m = j["30"], viv = o.vivo, rs = v.resumo;
  return `<div class="tile-h">Banca deste robô</div><div class="plano-r robo-banca">
    <div class="rb-n"><span>US$ 100 há 6 meses viraram</span><b class="${a.banca >= 100 ? "up" : "down"}">${a.quebrou_em ? "US$ 0, quebrou" : usd(a.banca)}</b></div>
    <svg class="mini-curva" viewBox="0 0 120 26" preserveAspectRatio="none" aria-hidden="true">${linhaCurva100(a.curva)}</svg>
    ${naoCabe(a) ? linhaR("Volume", `não cabe: o lote mínimo pede uns ${usd(a.banca_ideal)}`) : linhaR("Volume por trade", `${volumeDe(a)} lote`) + linhaR("Arrisca por trade", `${num(a.risco_medio, 1)}% da banca, em média`)}
    ${linhaR("Lucro em 6 meses", `<span class="${a.retorno_pct >= 0 ? "up" : "down"}">${pct(a.retorno_pct)}</span>`)}${m ? linhaR("Lucro em 30 dias", m.trades ? `<span class="${m.retorno_pct >= 0 ? "up" : "down"}">${pct(m.retorno_pct)}</span>` : "não operou") : ""}
    ${a.acerto != null ? linhaR("Acertou", `${Math.round(a.acerto * 100)}% de ${a.trades} trades`) : ""}${linhaR("Pior queda", pct(a.max_dd_pct))}
    ${linhaR("Ao vivo, desde que liguei", viv.trades ? `<span class="${viv.retorno_pct >= 0 ? "up" : "down"}">${pct(viv.retorno_pct)}</span> em ${viv.trades} trade${viv.trades > 1 ? "s" : ""}` : "nenhum trade fechado")}
    ${rs.trades ? linhaR(`Só no ${v.symbol}, neste gráfico`, `${rs.ganhos} de ${rs.trades} ganharam`) : ""}
    ${o.longo ? `<p class="rb-longo"><b>Teste longo, ${num(o.longo.trades, 0)} trades desde ${o.longo.desde}.</b> ${escapeHtml(o.longo.txt)} Em média, ${Math.abs(o.longo.liquido) < 0.005 ? "ficou no zero a zero" : `${o.longo.liquido > 0 ? "ganhou" : "perdeu"} ${num(Math.abs(o.longo.liquido) * 100, 0)}% do que arriscou por trade`}.</p>` : ""}
    <small>Simulação com custos e lote de verdade (mínimo 0,01)${["leeson", "ltcm"].includes(v.id) ? ". Este aumenta o risco" : ""}, somando todos os ativos dele. Ganhar no passado não garante ganhar depois.</small></div>`;
}

async function loadTrader() {
  const id = state.trader, sym = state.symbol;
  if (!id) { limparTrader(); atualizarSistema(); renderSinais(); return; }
  let v;
  try { v = await api(`/api/operadores/${id}/grafico?symbol=${encodeURIComponent(sym)}&perfil=${perfil()}`); } catch (e) { return; }
  if (state.trader !== id || state.symbol !== sym) return;
  if (v.tf !== state.tf && TFS.includes(v.tf)) { setTf(v.tf); return; }   // abre no tempo gráfico do operador
  for (const s of state.traderSeries) chart.removeSeries(s);
  state.traderSeries = [];
  const cores = COR_SERIE();
  for (const se of v.radar.series || []) {
    const ls = chart.addLineSeries({ color: cores[se.cor] || cores.blue, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    ls.setData(se.pontos.map(([time, value]) => ({ time, value })));
    state.traderSeries.push(ls);
  }
  state.traderView = v; candles.priceScale().applyOptions({ autoScale: true });
  atualizarSistema();
  renderSinais();
  // card do radar
  const aberto = v.trades.filter((t) => t.status === "aberto"), pend = v.trades.filter((t) => t.status === "pendente");
  const fp = (x) => Number(x).toFixed(state.digits);
  const posTxt = aberto.length ? aberto.map((t) => `Em posição: ${t.dir === 1 ? "▲ COMPRADO" : "▼ VENDIDO"} desde ${fmtFull(t.entrada_t)} em ${fp(t.entrada)} · stop ${fp(t.stop)}${t.r_atual != null ? ` · agora ${signed(t.r_atual)}x o risco` : ""}`).join("<br>")
    : pend.length ? pend.map((t) => `Ordem armada: ${t.dir === 1 ? "▲ compra" : "▼ venda"} em ${fp(t.entrada)} · stop ${fp(t.stop)}`).join("<br>") : "Sem posição neste ativo agora.";
  const rs = v.resumo, ult = v.trades.filter((t) => t.status === "fechado").sort((a, b) => b.entrada_t - a.entrada_t)[0];
  const regra = (state.operadores || store.get("robos", [])).find((o) => o.id === id)?.regras;
  $("#radar").innerHTML = `
    <div class="radar-h"><div><div class="op-nome">${v.nome}</div>
      <div class="op-estilo">vendo o ${v.symbol} no ${v.tf}${v.no_universo ? "" : " · (não é um ativo que ele opera no torneio)"}</div></div></div>
    ${htmlBancaRobo(v)}<div class="tile-h">${v.proxima.tipo === "aberto" ? "Entrada aberta agora" : "Próxima entrada"}</div>${htmlProxima(v)}
    ${ult ? `<div class="tile-h">Última entrada fechada</div><div class="plano-r">${htmlTrade(ult, v)}</div>` : ""}
    ${regra ? `<div class="tile-h">Como é o método</div><p class="hint" style="margin:0">${escapeHtml(regra)}</p>` : ""}
    <div class="tile-h" style="margin-bottom:6px">O que ele enxerga agora</div>
    <ul class="radar-txt">${v.radar.texto.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
    <div class="radar-pos">${posTxt}</div>
    <p class="hint" style="margin:10px 0 0">No gráfico: as linhas e caixas dele, e cada trade que fez aqui (seta = entrada, linha até a saída). Passe o mouse ou toque numa entrada para ver o motivo. À direita do preço: a próxima entrada dele. É a regra do método, não previsão.
      ${rs.trades} trades neste gráfico · ${rs.ganhos} ganhos · soma ${signed(rs.soma_r)}x.</p>
    <button class="btn-secondary" id="radar-sair" style="margin-top:10px">Voltar para a visão do ForexVybe</button>`;
  $("#radar-tile").hidden = false;
  $("#setup-tile").hidden = true;
  $("#radar-sair").addEventListener("click", () => { $("#ver-como").value = ""; mudarTrader(""); });
}
function mudarTrader(id) {
  state.trader = id; store.set("trader", id);
  if (!id) { loadTrader(); return; }
  const op = (state.operadores || store.get("robos", [])).find((o) => o.id === id);
  if (op && op.tf !== state.tf && TFS.includes(op.tf)) { setTf(op.tf); return; }  // load() chama loadTrader()
  loadTrader();
}
$("#ver-como").addEventListener("change", (e) => mudarTrader(e.target.value));

// menu de camadas
state.op.padroes ??= true; state.op.marcos ??= true; state.op.dias ??= true; state.op.canais ??= true; state.op.resumo ??= true;
const LIMPO = ["resumo", "dias", "niveis", "toque", "canais", "padroes", "marcos", "sinais", "cenarios", "ema"];
const COMPLETO = [...LIMPO, "estrutura", "liquidez"];
const conjunto = (l) => { for (const [k] of CAMADAS) state.op[k] = l.includes(k); };
const ehConjunto = (l) => CAMADAS.every(([k]) => !!state.op[k] === l.includes(k));
store.set("toqueV3", true); store.set("op", state.op);
const CAMADAS = [
  ["zonas", "Suporte e resistência (cálculo antigo)", "substitui a Zona de Toque: uma ou outra"],
  ["resumo", "Resumo do par", "faixa acima do gráfico: direção em cada tempo, o que há acima e abaixo, quanto já andou"],
  ["dias", "Início do dia", "linha na virada do forex, quando nasce a vela do diário, e outra mais leve à meia-noite"],
  ["niveis", "Níveis do dia e da semana", "máxima e mínima de hoje, de ontem e da semana, abertura, último topo e fundo do diário. \"Na virada\": pico da primeira hora do dia, com spread alto; referência fraca"],
  ["toque", "Zona de Toque (estilo DonForex)", "suportes, resistências e linhas de tendência, no gráfico, H1, H4 e D1"],
  ["canais", "Canais e funis", "duas bordas que seguram o preço, paralelas ou se fechando"],
  ["padroes", "Padrões de reversão", "ombro-cabeça-ombro, topo e fundo duplo, martelo, engolfo…"],
  ["marcos", "Notícias e aberturas", "notícia forte das moedas do par, Tóquio, Londres e bolsa de NY"],
  ["estrutura", "Estrutura Brooks", "pernadas, H1/H2, rompimentos, bandeiras"],
  ["sinais", "Setups do Brooks", "setas e caixa de entrada/stop/alvo"],
  ["cenarios", "Cenários", "na aba Leitura: se romper X, próximo alvo Y"],
  ["cone", "Faixa provável", "arco: até onde o preço costuma ir nas próximas 12 barras"],
  ["liquidez", "Liquidez (EQH / EQL)", "máximas/mínimas iguais ainda não varridas"],
  ["fvg", "FVG (fair value gap)", "vazios de 3 barras, do gráfico e do tempo maior"],
  ["fib", "Fibonacci", "da maior pernada recente"],
  ["sessoes", "Sessões", "caixas de Ásia, Londres e Nova York"],
  ["ema", "Média de 20 (EMA)", ""],
  ["cores", "Cores Brooks nas velas", "força de cada barra"],
];
function montarCamadas() {
  $("#camadas-pop").innerHTML = `<div class="segmented"><button type="button" data-conj="limpo" class="${ehConjunto(LIMPO) ? "on" : ""}">Limpo</button><button type="button" data-conj="completo" class="${ehConjunto(COMPLETO) ? "on" : ""}">Completo</button></div>` + CAMADAS.map(([k, nome, sub]) => `<label class="switch-row"><span>${nome}${sub ? `<small>${sub}</small>` : ""}</span>
    <input type="checkbox" data-camada="${k}" ${state.op[k] ? "checked" : ""}><span class="switch"></span></label>`).join("") +
    `<label class="switch-row"><span>Setups que perderam no teste<small>para estudar; desligado, nem aparecem nem avisam</small></span><input type="checkbox" data-camada="perdem" ${state.op.perdem ? "checked" : ""}><span class="switch"></span></label><label class="switch-row"><span>Velas em preto e branco<small>como nos gráficos do Al Brooks: branca subiu, preta caiu</small></span><input type="checkbox" data-camada="pb" ${state.op.pb === false ? "" : "checked"}><span class="switch"></span></label>`;
}
if (!store.get("visual2", false)) { conjunto(LIMPO); store.set("visual2", true); store.set("op", state.op); }
montarCamadas();
$("#btn-camadas").addEventListener("click", (e) => { e.stopPropagation(); $("#camadas-pop").hidden = !$("#camadas-pop").hidden; });
document.addEventListener("click", (e) => { if (!e.target.closest(".pop-wrap")) $("#camadas-pop").hidden = true; });
function aplicarCamadas() {
  store.set("op", state.op); montarCamadas();
  emaLine.setData(state.op.ema ? state.emaData : []);
  for (const s of [candles, ctxCandles]) s.applyOptions(coresVela());
  candles.setData(state.bars.map(colorBar));
  renderSinais();
}
$("#camadas-pop").addEventListener("click", (e) => {
  const c = e.target.dataset.conj; if (!c) return;
  e.stopPropagation(); conjunto(c === "limpo" ? LIMPO : COMPLETO); aplicarCamadas();
});
$("#camadas-pop").addEventListener("change", (e) => {
  const k = e.target.dataset.camada; if (!k) return;
  state.op[k] = e.target.checked;
  // as duas marcam regiões: juntas enchem o gráfico de faixas
  if (k === "toque" && state.op.toque) state.op.zonas = false;
  if (k === "zonas" && state.op.zonas) state.op.toque = false;
  aplicarCamadas(); if (k === "pb") treino.tema();
  $(`[data-camada="${k}"]`)?.focus();
});

function openStream() {
  if (state.ws) { state.ws.onclose = null; state.ws.close(); }
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/stream?symbol=${encodeURIComponent(state.symbol)}&tf=${state.tf}`);
  const mine = { symbol: state.symbol, tf: state.tf };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "bar" && mine.symbol === state.symbol && mine.tf === state.tf) onLiveBar(msg.bar);
  };
  ws.onclose = () => setTimeout(() => { if (state.ws === ws) openStream(); }, 3000);
  state.ws = ws;
}

function onLiveBar(bar) {
  const bars = state.bars, last = bars[bars.length - 1];
  if (!last || bar.time < last.time) return;
  if (bar.time > last.time) { load({ full: false }); return; }
  bars[bars.length - 1] = bar;
  state.feats.set(bar.time, barFeatures(bar, bars[bars.length - 2]));
  candles.update(colorBar(bar));
  const e = state.emaData;
  if (e.length >= 2 && e[e.length - 1].time === bar.time) {
    const k = 2 / 21;
    e[e.length - 1] = { time: bar.time, value: bar.close * k + e[e.length - 2].value * (1 - k) };
    if (state.op.ema) emaLine.update(e[e.length - 1]);
  }
  indicadores.vivo(); contaVela();
  renderPreco();
  alertaToque(bar); alertasDePreco(bar);
  atualizarSistema();   // zonas trocam de nome se o preço romper; cone acompanha o preço
}

/** Avisa quando o preço ENTRA numa Zona de Toque (uma vez por zona em cada barra). */
function alertaToque(bar) {
  const chave = `${state.symbol}|${state.tf}`, ant = state.toqueAnt;
  state.toqueAnt = { chave, preco: bar.close };
  if (!state.op.toque || !ant || ant.chave !== chave) return;
  if (state.toqueBarra !== `${chave}|${bar.time}`) { state.toqueBarra = `${chave}|${bar.time}`; state.toqueAvisadas = new Set(); }
  const dentro = (z, p) => p >= z.de && p <= z.ate;
  for (const z of state.analise?.camadas?.toque?.zonas || []) {
    const id = z.de.toFixed(state.digits);
    if (!dentro(z, bar.close) || dentro(z, ant.preco) || state.toqueAvisadas.has(id)) continue;
    state.toqueAvisadas.add(id);
    alertar(`${state.symbol}: ${ant.preco < z.de ? "resistência" : "suporte"} do ${z.tfs.join(" + ")}`, `${px(z.de)} a ${px(z.ate)} · ${toquesZona(z)}. É aviso de região, não sinal de entrada.`);
  }
}

function barFeatures(b, prev) {
  const rng = b.high - b.low;
  if (rng <= 0) return { tipo: "doji", corpo_pct: 0, pos_fech: 0.5, sobrep: 1 };
  const corpo = Math.abs(b.close - b.open) / rng, pos = (b.close - b.low) / rng;
  const sob = prev ? Math.max(0, Math.min(b.high, prev.high) - Math.max(b.low, prev.low)) / rng : 0;
  let tipo;
  if (corpo < 0.3) tipo = "doji";
  else if (b.close > b.open) tipo = corpo >= 0.5 && pos >= 0.66 ? "alta_forte" : "alta";
  else tipo = corpo >= 0.5 && pos <= 0.34 ? "baixa_forte" : "baixa";
  return { tipo, corpo_pct: corpo, pos_fech: pos, sobrep: sob };
}

async function saveDrawings(items) {
  try {
    await api(`/api/drawings/${encodeURIComponent(state.symbol)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(items) });
  } catch (e) { console.error("falha ao salvar desenhos", e); }
}

function renderPreco() {
  const last = state.bars[state.bars.length - 1];
  if (!last) return;
  $("#preco").textContent = last.close.toFixed(state.digits);
  const sp = state.sparks[state.symbol];
  const el = $("#var24");
  if (sp) { el.textContent = `${signed(sp.var_pct)}% 24h`; el.className = "var24 " + (sp.var_pct >= 0 ? "up" : "down"); }
  else { el.textContent = state.tf; el.className = "var24"; }
}

async function loadCtx() {
  const ctf = CTX_TF[state.tf];
  $("#ctx-wrap").classList.toggle("off", !state.op.ctx);
  if (!state.op.ctx || !ctf) return;
  const { symbol } = state;
  try {
    const d = await api(`/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${ctf}&count=300`);
    if (symbol !== state.symbol || CTX_TF[state.tf] !== ctf) return;
    ctxCandles.applyOptions({ priceFormat: { type: "price", precision: d.digits, minMove: 1 / 10 ** d.digits } });
    ctxCandles.setData(d.bars);
    ctxEma.setData(d.ema20);
    ctxChart.timeScale().setVisibleLogicalRange({ from: d.bars.length - 120, to: d.bars.length + 4 });
    $("#ctx-legend").innerHTML = `Tempo maior · ${ctf} · ${LADO(d.resumo.always_in)}`;
  } catch { $("#ctx-legend").textContent = "Tempo maior indisponível."; }
}

// =====================================================================
// Setups
// =====================================================================
/** Setup que perdeu dinheiro no teste deste par e tempo. Enquanto o teste não chega, conta como não conferido. */
const statsDaqui = () => state.stats?.symbol === state.symbol && state.stats?.tf === state.tf;
const perdeu = (setup) => statsDaqui() && veredito(setup).cls === "sem";
const escondido = (s) => !state.op.perdem && (!statsDaqui() || perdeu(s.setup));
function sinalAtual() {
  const s = (state.analise?.sinais || []).filter((x) => !escondido(x));
  for (let i = s.length - 1; i >= 0; i--) {
    const st = s[i].resultado?.status;
    if (st === "aguardando" || st === "em_andamento") return s[i];
  }
  return null;
}

function veredito(setup) {
  const st = state.stats?.stats?.[setup];
  if (!st || !st.trades) return { cls: "teste", edge: false, txt: "Ainda não há histórico suficiente deste setup." };
  const e = st.expectativa_R, n = st.trades;
  if (n >= 100 && e > 0.05) return { cls: "edge", edge: true, txt: `Funcionou no histórico: em ${n} vezes, ganhou em média ${num(e)}x o risco por trade, já com custos.` };
  if (e > 0) return { cls: "teste", edge: false, txt: `Positivo (${num(e)}x o risco), mas só ${n} vezes. Ainda é pouco para confiar.` };
  return { cls: "sem", edge: false, txt: `No histórico, este setup perdeu em média ${num(e)}x o risco por trade (${n} vezes, já com custos). Use para treinar o olho, não para operar.` };
}

/** Ordem que você está montando na boleta: aparece no gráfico antes de enviar. */
function mostrarPrevia(o) { drawings.previa = o; drawings.render(); }
const sinaisVisiveis = () => !state.op.sinais || state.trader || posicoesAqui().length ? [] : (state.analise?.sinais || []).filter((s) => s.resultado?.status !== "nao_acionado" && !escondido(s));
function renderSinais() {
  const sinais = state.analise?.sinais || [];
  const g = cssVar("--green"), r = cssVar("--red"), b = cssVar("--blue");
  candles.setMarkers(sinaisVisiveis().map((s) => ({
    time: s.time, position: s.dir === 1 ? "belowBar" : "aboveBar", shape: s.dir === 1 ? "arrowUp" : "arrowDown",
    color: s.resultado?.status === "fechado" ? (s.resultado.r > 0 ? g : r) : b,
  })));

  for (const l of state.priceLines) candles.removePriceLine(l);
  state.priceLines = [];
  const s = sinalAtual();
  const chave = s ? `${state.symbol}|${state.tf}|${s.time}|${s.setup}` : null;
  if (chave && statsDaqui() && state.ultimoSinal !== undefined && chave !== state.ultimoSinal && s.resultado?.status === "aguardando") {
    const v = veredito(s.setup);
    alertar(`ForexVybe: ${v.edge ? "oportunidade" : "setup de estudo"} em ${state.symbol}`, `${SETUP_NOME[s.setup] || s.setup} · ${s.dir === 1 ? "compra" : "venda"}`);
    const t = $("#ticket"); t.classList.remove("flash"); void t.offsetWidth; t.classList.add("flash");
  }
  state.ultimoSinal = chave;
  // entrada/stop/alvos são rotulados pela camada do sistema (sem duplicar na escala de preço)
  atualizarSistema();
  renderVies();
  renderTicket(s);

  const ult = sinais.filter((x) => x.resultado?.status !== "nao_acionado").slice(-5).reverse();
  $("#recentes").innerHTML = ult.length ? ult.map((x) => {
    const st = x.resultado?.status;
    const res = st === "fechado" ? `<span class="${x.resultado.r > 0 ? "up" : "down"}">${signed(x.resultado.r)}x</span>` : `<span class="l">${STATUS_TXT[st] || st}</span>`;
    return `<div class="row"><span>${x.dir === 1 ? "▲" : "▼"} ${SETUP_NOME[x.setup] || x.setup}${perdeu(x.setup) ? ` <small class="l">perde no teste</small>` : ""}</span><span class="l">${fmtFull(x.time)}</span>${res}</div>`;
  }).join("") : `<div class="empty">Nenhum setup recente.</div>`;
}

/** Menos é mais: por lado do preço, no máximo 2 zonas do tempo maior e 1 do gráfico;
 *  zona do gráfico que coincide com uma do tempo maior é descartada. */
function zonasLimpas(zs, preco, atr) {
  if (preco == null) return zs;
  const lado = (z) => (z.de > preco ? 1 : z.ate < preco ? -1 : 0);
  const dist = (z) => Math.min(Math.abs(z.de - preco), Math.abs(z.ate - preco));
  const sel = [];
  for (const L of [1, -1]) {
    sel.push(...zs.filter((z) => z.maior && lado(z) === L).sort((a, b) => dist(a) - dist(b)).slice(0, 2));
    sel.push(...zs.filter((z) => !z.maior && lado(z) === L).sort((a, b) => dist(a) - dist(b)).slice(0, 1));
  }
  sel.push(...zs.filter((z) => lado(z) === 0).slice(0, 1));
  const meio = (z) => (z.de + z.ate) / 2;
  return sel.filter((z) => z.maior || !sel.some((h) => h.maior && Math.abs(meio(h) - meio(z)) < Math.max(0.6 * atr, h.ate - h.de)));
}

function renderCenarios() {
  const el = $("#cenarios");
  const cm = state.analise?.camadas?.cenarios || [];
  if (!state.op.cenarios || state.trader || !cm.length) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="cen-h">Cenários</div>` + cm.map((c) =>
    `<div class="cen-l"><span class="${c.dir === 1 ? "up" : "down"}">${c.dir === 1 ? "▲ acima de" : "▼ abaixo de"} ${c.gatilho.toFixed(state.digits)}</span><span>→ ${c.alvo.toFixed(state.digits)}</span></div>`).join("");
}

/** Quadro lateral: cada Zona de Toque com tempo gráfico, faixa, toques e distância do preço. */
function renderMapaZonas() {
  const p = state.bars[state.bars.length - 1]?.close, zs = state.analise?.camadas?.toque?.zonas;
  if (p == null || !zs) return;
  const forex = state.digits === 3 || state.digits === 5, un = 10 ** -(forex ? state.digits - 1 : state.digits);
  const linha = (z, d) => `<div class="mz-l"><b>${z.tfs.join("+")}</b><span>${px(z.de)} – ${px(z.ate)}</span><span title="De onde o preço já virou com força">${toquesZona(z)}</span><span>${d == null ? "aqui" : `${num(d / un, 1)} ${forex ? "pips" : "pts"}`}</span></div>`;
  const bloco = (t, cls, l) => `<div class="mz-h ${cls}">${t}</div>${l.length ? l.join("") : `<div class="mz-v">nenhuma no histórico analisado</div>`}`;
  const acima = zs.filter((z) => z.de > p).sort((a, b) => b.de - a.de), abaixo = zs.filter((z) => z.ate < p).sort((a, b) => b.ate - a.ate);
  const dentro = zs.filter((z) => z.de <= p && z.ate >= p);
  $("#mapa-zonas").innerHTML = bloco("Resistências · acima", "down", acima.map((z) => linha(z, z.de - p)))
    + `<div class="mz-p">Preço ${px(p)} · ${dentro.length ? "dentro de uma zona" : "entre zonas"}</div>` + dentro.map((z) => linha(z)).join("")
    + bloco("Suportes · abaixo", "up", abaixo.map((z) => linha(z, p - z.ate)))
    + `<p class="mz-n">Lugares de onde o preço já virou com força; "toques" é quantas vezes. ${MEDIDO.zona} E mais toques não seguraram melhor. É região de atenção, <b>não sinal de entrada</b>.</p>`;
}

/** Quadro lateral: cada padrão com o que ele quer dizer, a situação dele e como se saiu no histórico. */
const PD_EXPLICA = {
  duplo: ["Bateu duas vezes no mesmo topo e não passou.", "Bateu duas vezes no mesmo fundo e não passou."],
  oco: ["Três topos, o do meio mais alto: a alta perdeu força.", "Três fundos, o do meio mais baixo: a queda perdeu força."],
  pavio: ["Subiu e foi devolvido na mesma vela.", "Caiu e foi comprado na mesma vela."],
  engolfo: ["Vela de queda que apagou a anterior de alta.", "Vela de alta que apagou a anterior de queda."],
  estrela: ["Alta, pausa e queda forte em três velas.", "Queda, pausa e alta forte em três velas."],
};
function renderPadroes() {
  const pd = state.analise?.padroes, el = $("#padroes");
  if (!pd) { el.innerHTML = `<div class="empty">Sem dados suficientes.</div>`; return; }
  const est = (f) => ({ formando: `formando: só vale se fechar ${f.dir === 1 ? "acima" : "abaixo"} de ${px(f.pescoco[1].preco)}`,
    confirmado: `confirmado · alvo da figura ${px(f.alvo)} · falha se passar de ${px(f.stop)}`, falhou: "falhou: o preço voltou e passou da figura", alvo: "já chegou no alvo da figura" }[f.estado]);
  const hist = (t) => { const h = pd.pesquisa[t]; return h ? `<span title="Alvo igual ao risco, custo incluído, 4 pares, ${h.n} casos no ${state.tf}">histórico: acertou ${(h.acerto * 100).toFixed(0)}%, ${signed(h.exp)}x o risco por trade</span>` : ""; };
  const item = (f, txt) => `<div class="pd-l"><b class="${f.dir === 1 ? "up" : "down"}">${f.dir === 1 ? "▲" : "▼"} ${f.nome}</b><span>${PD_EXPLICA[f.tipo][f.dir === 1 ? 1 : 0]}</span><span>${txt}</span>${hist(f.tipo)}</div>`;
  const cs = pd.candles.slice(-2).reverse();
  el.innerHTML = (pd.figuras.map((f) => item(f, `<em class="${f.estado}">${est(f)}</em>`)).join("") || `<div class="mz-v">Nenhuma figura recente (ombro-cabeça-ombro, topo ou fundo duplo).</div>`)
    + cs.map((c) => item(c, `há ${c.ha + 1} vela${c.ha ? "s" : ""}`)).join("")
    + `<p class="mz-n">Testei estes padrões em 4 pares: <b>nenhum deu lucro sozinho</b>. Servem para ler o gráfico, não para entrar.</p>`;
}
/** O que coincidiu com as velas grandes de hoje, e o que vem pela frente. */
function renderMovimentos() {
  const an = state.analise, el = $("#movimentos");
  if (!an?.marcos) { el.innerHTML = ""; return; }
  const hm = (t) => new Date(t * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const nome = (m) => `${m.moeda ? m.moeda + " · " : ""}${escapeHtml(m.nome)}`;
  const ps = pipSize(state.symbol, state.digits), agora = Date.now() / 1000;
  const prox = an.marcos.filter((m) => m.time > agora && (m.impacto >= 3 || m.tipo === "abertura")).slice(0, 4);
  el.innerHTML = `<div class="mz-h">Próximos</div>` + (prox.map((m) => `<div class="mv-l"><b>${hm(m.time)}</b><span class="${m.impacto >= 3 ? "down" : ""}">${nome(m)}${m.impacto >= 3 ? " · forte" : ""}</span></div>`).join("") || `<div class="mz-v">nada forte nas próximas 12 h</div>`)
    + `<div class="mz-h">Velas grandes nas últimas 24 h</div>` + (an.movimentos.map((v) => `<div class="mv-l"><b>${hm(v.time)}</b><span><i class="${v.dir === 1 ? "up" : "down"}">${v.dir === 1 ? "▲" : "▼"} ${num(v.tamanho / ps, 1)} pips</i>, ${num(v.vezes, 1)}x o normal<br>${v.evento ? `na hora de: <b>${nome(v.evento)}</b>` : "sem evento conhecido nessa hora"}</span></div>`).join("") || `<div class="mz-v">nenhuma no ${state.tf}</div>`)
    + `<p class="mz-n">Coincidir no horário não prova que foi a causa.</p>`;
}

/** Suas posições no ativo do gráfico, com o dinheiro de cada linha e o ponto em que a corretora fecha se não houver stop. */
/** Com mais de uma posição no par: "1ª venda", "2ª venda" na ordem de abertura, ou só "venda" e "compra" se há uma de cada. Sozinha, sem nome. */
function nomePos(p) {
  const par = (state.banca?.posicoes || []).filter((x) => x.symbol === p.symbol), lado = par.filter((x) => x.tipo === p.tipo).sort((a, b) => a.abertura - b.abertura || a.ticket - b.ticket);
  return par.length < 2 ? "" : lado.length < 2 ? p.tipo : `${lado.findIndex((x) => x.ticket === p.ticket) + 1}ª ${p.tipo}`;
}
function posicoesAqui() {
  const b = state.banca, ps = pipSize(state.symbol, state.digits);
  const a = b?.risco_aberto?.ativos?.find((x) => x.symbol === state.symbol);
  const v = b?.posicoes?.some((p) => p.symbol === state.symbol) ? valoresDaqui() : null;
  const porLote = v ? v.tick_valor * v.pip / v.tick : a?.valor_pip && a.liquido ? a.valor_pip / Math.abs(a.liquido) : null;
  return (b?.posicoes || []).filter((p) => p.symbol === state.symbol).map((p, i) => {
    const dir = p.tipo === "compra" ? 1 : -1, pips = (x) => ((x - p.preco_abertura) * dir) / ps, com = v ? v.comissao_lote * p.volume : 0;
    const din = (x) => (porLote == null ? "" : money(pips(x) * porLote * p.volume - com));
    return { ticket: p.ticket, nome: nomePos(p), din, com, porLote, dir, volume: p.volume, entrada: p.preco_abertura, t: p.abertura, sl: p.sl || null, tp: p.tp || null, lucro: p.lucro, pips: pips(p.preco_atual),
      txtLucro: money(p.lucro), txtCom: v ? money(com) : "", txtSl: p.sl ? din(p.sl) : "", txtTp: p.tp ? din(p.tp) : "",
      corretora: i === 0 && a?.sem_stop && a.pips_corretora != null && a.pips_corretora < 200 ? p.preco_atual + (a.lado === "subir" ? 1 : -1) * a.pips_corretora * ps : null };
  });
}
/** Níveis perto do preço e quanto a sua operação vale em cada um. Só conta, não indica onde sair. Mesma regra do quadro do MT5. */
function escada() {
  const ps = posicoesAqui(), bars = state.bars;
  if (!ps.length || ps[0].porLote == null || !bars.length) return null;
  const preco = state.banca.posicoes.find((p) => p.symbol === state.symbol).preco_atual, pip = pipSize(state.symbol, state.digits);
  const liq = ps.reduce((s, p) => s + p.volume * p.dir, 0), contra = liq > 0 ? -1 : 1;     // lado do gráfico que dá prejuízo
  const vale = (x) => ps.reduce((s, p) => s + ((x - p.entrada) * p.dir / pip) * p.porLote * p.volume - p.com, 0);
  const l = [], por = (nome, x, fixo = false) => l.push({ nome, x, fixo });
  for (const p of ps) { const da = (s, sua) => p.nome ? `${s} da ${p.nome}` : sua; por(da("Entrada", "Sua entrada"), p.entrada, true); if (p.sl) por(da("Stop", "Seu stop"), p.sl, true); if (p.tp) por(da("Take", "Seu take"), p.tp, true); if (p.corretora != null) por("Corretora fecha à força", p.corretora, true); }
  for (const z of state.analise?.camadas?.toque?.zonas || []) {
    if (z.de > preco) por(`Resistência ${z.tfs.join("+")}, ${toquesZona(z)}`, z.de);
    else if (z.ate < preco) por(`Suporte ${z.tfs.join("+")}, ${toquesZona(z)}`, z.ate);
  }
  for (const n of resumoPar.todos(state.analise?.niveis)) por(n.nome[0].toUpperCase() + n.nome.slice(1), n.preco);
  const t0 = Math.min(...ps.map((p) => p.t)), depois = bars.filter((b) => b.time > t0);
  if (depois.length) por("Pior preço até agora", contra > 0 ? Math.max(...depois.map((b) => b.high)) : Math.min(...depois.map((b) => b.low)));
  // depois do stop ou do fechamento à força a operação já não existe
  const fim = ps.length === 1 ? (ps[0].sl || ps[0].corretora) : ps[0].corretora;
  const lado = (d) => {
    const c = l.filter((n) => (n.x - preco) * d > 0 && !(fim && d === contra && (n.x - fim) * d > pip / 100)).sort((a, b) => Math.abs(a.x - preco) - Math.abs(b.x - preco));
    const fixos = c.filter((n) => n.fixo), outros = c.filter((n) => !n.fixo).slice(0, Math.max(0, 4 - fixos.length));
    return [...fixos, ...outros].sort((a, b) => b.x - a.x).map((n) => ({ ...n, v: vale(n.x) }));
  };
  return { cima: lado(1), baixo: lado(-1), preco, agora: vale(preco) };
}
function htmlEscada() {
  const e = escada();
  if (!e) return "";
  const din = (v) => (Math.abs(v) < 0.005 ? money(0) : money(v));
  const tr = (n) => `<tr><td>${escapeHtml(n.nome)}</td><td>${px(n.x)}</td><td class="${n.v > 0.005 ? "up" : n.v < -0.005 ? "down" : ""}">${din(n.v)}</td></tr>`;
  return `<table class="escada"><caption>${posicoesAqui().length > 1 ? "Quanto suas operações valem juntas em cada nível, se nenhuma fechar antes, já com a comissão" : "Quanto sua operação vale em cada nível, já com a comissão"}</caption><tbody>${e.cima.map(tr).join("")}
    <tr class="agora"><td>Preço agora</td><td>${px(e.preco)}</td><td>${din(e.agora)}</td></tr>${e.baixo.map(tr).join("")}</tbody></table>`;
}
function renderOpMini() {
  const l = posicoesAqui(), el = $("#op-mini");
  el.hidden = !l.length;
  const linha = (n, v, d, cls = "") => `<div><span>${n}</span><span class="${cls}">${v}</span><span>${d}</span></div>`;
  el.innerHTML = l.map((p) => `<div class="om-t"><b>${p.nome ? p.nome[0].toUpperCase() + p.nome.slice(1) : p.dir === 1 ? "Comprado" : "Vendido"} ${num(p.volume)}</b><b class="${p.lucro >= 0 ? "up" : "down"}">${p.txtLucro}</b></div>
    ${linha("Entrada", px(p.entrada), `${signed(p.pips, 1)} pips`)}${linha("Stop", p.sl ? px(p.sl) : "sem stop", p.txtSl, p.sl ? "" : "down")}${linha("Take", p.tp ? px(p.tp) : "sem take", p.txtTp)}${p.txtCom ? linha("Comissão", p.txtCom, `sobra ${money(p.lucro - p.com)}`) : ""}`).join("") + (l.length ? htmlEscada() : "");
}

/** Onde cada dia começa: a virada do forex (17h de Nova York, quando nasce a vela do diário) e a meia-noite daqui. */
let viradasCache = { k: "", l: [] };
function viradas() {
  const b = state.bars, sec = TF_SEC[state.tf];
  if (!b.length || sec >= 86400) return [];
  const t0 = b[0].time, t1 = b[b.length - 1].time, k = `${state.symbol}|${state.tf}|${t0}|${t1}|${b.length}`;
  if (viradasCache.k === k) return viradasCache.l;
  const achar = (t) => { let a = 0, z = b.length; while (a < z) { const m = (a + z) >> 1; if (b[m].time < t) a = m + 1; else z = m; } return b[a]?.time; };
  const forex = new Map(), noite = [];
  for (let t = Math.max(t0, t1 - 120 * 86400); t <= t1 + 86400; t += 86400) {
    const v = instante("America/New_York", t * 1000, 0, 17 * 60) / 1000, x = v > t0 && v <= t1 ? achar(v) : null;
    // sexta, sábado e domingo caem na mesma vela (mercado fechado): fica o último, que é a segunda
    if (x != null) forex.set(x, new Date((v + 43200) * 1000).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }).replace(".", "").replace(",", ""));
    const n = new Date(t * 1000).setHours(0, 0, 0, 0) / 1000, y = n > t0 && n <= t1 ? achar(n) : null;
    if (sec <= 3600 && y != null && y - n < 3600) noite.push({ time: y, tipo: "noite", txt: "00h" });
  }
  // o fim do dia em andamento: a próxima virada depois da última vela
  let fim = instante("America/New_York", t1 * 1000, 0, 17 * 60) / 1000;
  if (fim <= t1) fim = instante("America/New_York", t1 * 1000, 1, 17 * 60) / 1000;
  noite.push({ time: fim, tipo: "fim", txt: `fim do dia ${fmtFull(fim).slice(-5)}` });
  return (viradasCache = { k, l: [...noite, ...[...forex].map(([time, txt]) => ({ time, tipo: "forex", txt }))] }).l;
}

/** Camada desenhada pelo Brooks no gráfico: zonas, níveis do dia, setup e cone de faixa provável. */
const resumoPar = criarResumo({ $, api: (u) => api(u), state, px, num, pip: () => pipSize(state.symbol, state.digits), escapeHtml, mudou: () => { atualizarSistema(); renderOpMini(); } });
const analiseOp = criarAnaliseOp({ $, state, store, posicoes: () => posicoesAqui(), resumo: resumoPar, px, num, money, pip: () => pipSize(state.symbol, state.digits), escapeHtml, abrir: (s) => setSymbol(s) });
function atualizarSistema() {
  resumoPar.pintar(); analiseOp.pintar();
  renderPadroes(); renderMovimentos();
  renderCenarios();
  renderMapaZonas();
  const an = state.analise;
  if (!an) return;
  const last = state.bars[state.bars.length - 1];
  const s = sinalAtual();
  const sigma = an.resumo?.vol_barra || 0;
  const N = 12;
  const cm = an.camadas || {};
  const tv = state.trader ? state.traderView : null;
  drawings.setSistema({
    zonas: state.op.zonas && !state.op.toque ? zonasLimpas(an.zonas || [], last?.close, an.resumo?.atr || 0) : [],
    precoAtual: last?.close, digits: state.digits,
    estrutura: state.op.estrutura && !tv ? an.estrutura : null,
    niveis: state.op.niveis ? resumoPar.todos(an.niveis) : [],
    padroes: state.op.padroes && !tv ? an.padroes : null,
    dias: state.op.dias ? viradas() : [],
    marcos: state.op.marcos && !["H4", "D1", "W1"].includes(state.tf) ? an.marcos || [] : [],
    camadas: {
      sessoes: state.op.sessoes ? cm.sessoes : [], fib: state.op.fib ? cm.fib : null,
      fvg: state.op.fvg ? cm.fvg : [], liquidez: state.op.liquidez ? cm.liquidez : [],
      toque: state.op.toque && !tv ? cm.toque : null, atr: an.resumo?.atr || 0,
      canal: state.op.canais && !tv && cm.toque?.canal ? { ...cm.toque.canal, nome: nomeCanal(cm.toque.canal) } : null,
      cenarios: [],   // cenários vão para o quadro no canto do gráfico (não poluem as velas)
    },
    operador: tv ? { proxima: tv.proxima, trades: tv.trades, caixas: tv.radar.caixas, linhas: tv.radar.linhas } : null,
    posicoes: posicoesAqui(), noticia: state.noticia?.symbol === state.symbol ? state.noticia : null,
    setup: s && state.op.sinais && !tv && !posicoesAqui().length ? { ...s, edge: veredito(s.setup).edge } : null,
    cone: state.op.cone && last && sigma ? {
      p0: last.close, sigma, n: N,
      txtUp: (last.close + sigma * Math.sqrt(N)).toFixed(state.digits), txtDn: (last.close - sigma * Math.sqrt(N)).toFixed(state.digits),
    } : null,
    cores: { bolAbre: "#2d66a8", bolMedia: "#b87410", azulOp: "#3b74b8", vermOp: "#b5362e", verdeOp: "#1e8460", fundo: cssVar("--surface"), red: cssVar("--red"), green: cssVar("--green"), blue: cssVar("--blue"), orange: cssVar("--orange"), gray: cssVar("--gray"), purple: cssVar("--purple"),
      label: cssVar("--label"), label2: cssVar("--label-2"), pillBg: cssVar("--tile-solid") },
  });
}

/** Selo grande no gráfico: comprado, vendido ou sem viés. */
function vies() {
  const r = state.analise?.resumo;
  if (!r) return { lado: 0, txt: "", sub: "" };
  const a = r.always_in, c = r.always_in_ctx;
  if (a !== 0 && a === c) return { lado: a, txt: a === 1 ? "▲ Viés de COMPRA" : "▼ Viés de VENDA", sub: `${a === 1 ? "alta" : "queda"} no ${state.tf} e no ${r.tf_ctx}` };
  if (a !== 0 && c === 0) return { lado: 0, txt: "Viés fraco", sub: `${a === 1 ? "alta" : "queda"} no ${state.tf}, ${r.tf_ctx} lateral` };
  if (a !== 0 && c && a !== c) return { lado: 0, txt: "Sem viés claro", sub: `${state.tf} e ${r.tf_ctx} discordam` };
  return { lado: 0, txt: "Sem viés claro", sub: "mercado lateral" };
}
function renderVies() {
  const v = vies(), el = $("#vies");
  el.className = "vies " + (v.lado === 1 ? "compra" : v.lado === -1 ? "venda" : "neutro");
  el.innerHTML = v.txt ? `<b>${v.txt}</b><span>${v.sub}</span>` : "";
}
function zonaMaisProxima(tipo) {
  const p = state.bars[state.bars.length - 1]?.close;
  const zs = (state.analise?.zonas || []).filter((z) => z.tipo === tipo);
  if (!zs.length || p == null) return null;
  zs.sort((a, b) => Math.abs((a.de + a.ate) / 2 - p) - Math.abs((b.de + b.ate) / 2 - p));
  return zs[0];
}

async function renderTicket(s) {
  const el = $("#ticket");
  const fora = s ? null : (state.analise?.sinais || []).filter((x) => ["aguardando", "em_andamento"].includes(x.resultado?.status) && escondido(x)).pop();
  if (fora && statsDaqui()) {
    const st = state.stats.stats[fora.setup];
    el.innerHTML = `<div class="empty">Nenhum setup que valha olhar agora.<small>Escondi ${SETUP_NOME[fora.setup] || fora.setup}: no teste, perdeu em média ${num(-st.expectativa_R)}x o risco por trade, em ${st.trades} vezes.</small><button type="button" class="link" data-ver-perdem>Mostrar os que perdem</button></div>`;
    return;
  }
  if (!s) { el.innerHTML = `<div class="empty">Nenhum setup agora.<small>O ForexVybe avisa quando uma barra fechar formando um.</small></div>`; return; }
  const buy = s.dir === 1, v = veredito(s.setup);
  const ps = pipSize(state.symbol, state.digits);
  const pips = (a) => num(Math.abs(a - s.entrada) / ps, 1);
  const ctxTxt = s.a_favor_ctx === false ? " · <span class='warn-t'>contra o tempo maior</span>" : s.a_favor_ctx ? " · a favor do tempo maior" : "";
  el.innerHTML = `
    <div class="${v.edge ? "operavel" : "estudo"}">
      <div class="setup-top">
        <span class="setup-nome ${v.edge ? (buy ? "up" : "down") : ""}">${buy ? "Compra" : "Venda"} · ${SETUP_NOME[s.setup] || s.setup}</span>
        ${v.edge ? `<span class="chip-ok">Operável</span>` : `<span class="chip-estudo">Só estudo</span>`}
      </div>
      <div class="setup-sub">${s.resultado?.status === "em_andamento" ? "Já ativou, em andamento" : "Esperando o preço ativar"} · qualidade ${QUALIDADE[s.grau]}${ctxTxt}</div>
      <ol class="passos">
        <li><span>Ordem ${buy ? "Buy Stop" : "Sell Stop"}</span><span class="px">${px(s.entrada)}</span></li>
        <li><span>Stop</span><span class="px down">${px(s.stop)} <small>${pips(s.stop)} pips</small></span></li>
        <li><span>Alvo 1 · realiza metade</span><span class="px up">${px(s.alvo1)}</span></li>
        <li><span>Alvo 2 · o restante</span><span class="px up">${px(s.alvo2)}</span></li>
        <li><span>Lote</span><span class="px" id="lote-box">…</span></li>
      </ol>
      <div class="nota ${v.cls}">${v.txt}</div>
      ${posicoesAqui().length ? `<p class="hint">Você já tem posição aberta neste par. No gráfico fica só ela, para não misturar.</p>` : ""}
    </div>`;
  try {
    const l = await api(`/api/lote?symbol=${encodeURIComponent(state.symbol)}&entrada=${s.entrada}&stop=${s.stop}`);
    const box = $("#lote-box");
    if (!box) return;
    box.innerHTML = l.status === "BLOQUEADO" || !l.lote ? `<span class="down">não operar hoje</span>`
      : `${l.lote.toFixed(2)} <small>risco ${money(l.risco_real)}${l.abaixo_minimo ? " · acima do limite" : ""}</small>`;
  } catch { /* sem lote */ }
}

function renderLeitura() {
  const r = state.analise?.resumo;
  if (!r) return;
  const ps = pipSize(state.symbol, state.digits);
  const alinhado = r.always_in !== 0 && r.always_in === r.always_in_ctx;
  const conflito = r.always_in !== 0 && r.always_in_ctx && r.always_in !== r.always_in_ctx;
  $("#leitura").innerHTML = `
    <p class="leitura-frase">Tendência ${LADO(r.always_in)} no ${state.tf}, mercado ${ESTADO[r.estado] || r.estado}. No tempo maior (${r.tf_ctx || "–"}): ${LADO(r.always_in_ctx)}.
    ${alinhado ? "Os dois concordam." : conflito ? "<span class='warn-t'>Os tempos discordam: prefira esperar.</span>" : ""}</p>
    <div class="leitura-mini"><span>Barra média ${r.atr ? num(r.atr / ps, 1) + " pips" : "–"}</span><span>Custo ${num(r.custo / ps, 1)} pips</span></div>`;
}

// =====================================================================
// AGORA: a decisão central
// =====================================================================
const horaLocal = (t) => { const d = new Date(t); return d.getHours() + "h" + (d.getMinutes() ? pad(d.getMinutes()) : ""); };
/** Por que o plano manda parar, em uma frase só. */
function motivosPare(b) {
  const curto = (x) => /diário/.test(x) ? "loss do dia" : /loss da sessão/.test(x) ? "loss da sessão" : /semanal/.test(x) ? "loss da semana" : /Máximo/.test(x) ? `${b.config.max_trades_dia} trades ${b.sessoes.length > 1 ? "na sessão" : "no dia"}` : /seguidas/.test(x) ? `${b.sessao.perdas_seguidas} perdas seguidas` : x;
  const l = b.bloqueios.map(curto), semana = b.bloqueios.some((x) => /semanal/.test(x));
  return { titulo: semana ? "Pare até segunda" : b.nova_sessao.ok ? "Encerre esta sessão" : "Pare por hoje", txt: `Você chegou ao limite de ${l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0] || "risco"}.` };
}

function renderDecisao() {
  const el = $("#decisao");
  const set = (cls, titulo, motivo) => {
    el.className = "decisao " + cls;
    $("#d-titulo").innerHTML = titulo; $("#d-motivo").innerHTML = motivo;
  };
  const c = state.conexao, b = state.banca, ss = state.sessao, sp = state.spread;
  if (!c) return set("neutro", "Conectando…", "");
  if (c.fonte !== "MT5" || !c.conectado) return set("atencao", "Abra o MetaTrader 5", "Sem dados reais. Abra o MT5, faça login e toque em Ajustes → Reconectar.");
  const pos = b?.posicoes || [];
  const semStop = pos.find((p) => !p.sl);
  if (semStop) return set("pare", `Coloque o stop em ${semStop.symbol}`, "Posição aberta sem stop no MT5. Uma notícia pode levar a conta.");
  if (b?.status === "BLOQUEADO") { const m = motivosPare(b); return set("pare", m.titulo, escapeHtml(m.txt)); }
  if (b?.status === "META") return set("meta", `Meta batida. Encerre ${b.nova_sessao.ok || b.sessoes.length > 1 ? "a sessão" : "o dia"}.`, `Você fez ${money(b.sessao.pl)} ${b.sessoes.length > 1 ? "nesta sessão" : "hoje"}. Proteger o lucro também é operar bem.`);
  if (pos.length) {
    const flut = pos.reduce((s, p) => s + p.lucro, 0);
    return set("posicao", `Acompanhe sua posição · ${money(flut)}`, `${pos.map((p) => `${p.tipo === "compra" ? "▲" : "▼"} ${p.symbol} ${p.volume}`).join(" · ")}. Não afaste o stop.`);
  }
  if (ss?.fechado) return set("neutro", "Mercado fechado", `Abre em ${ss.ate}. Bom momento para estudar e marcar zonas no gráfico.`);
  if (ss?.rollover) return set("atencao", "Espere a virada do dia", "Entre 18h e 19h (Brasília) o spread dispara. Não abra posições agora.");
  if (sp?.alto) return set("atencao", "Espere: spread alto", `Custo de ${num(sp.atual, 1)} pip, acima do normal. Pode ser notícia.`);
  const nt = noticiaPerto();
  if (nt) return set("atencao", nt.futura ? `Espere: notícia às ${nt.hora}` : "Espere a notícia assentar",
    `${nt.moeda} · ${escapeHtml(nt.titulo)} (alto impacto). ${nt.futura ? `Em ${nt.min} min.` : `Saiu há ${nt.min} min.`} Não abra posição em ${state.symbol} perto de notícia forte.`);
  const s = sinalAtual();
  if (s && s.resultado?.status === "aguardando") {
    const v = veredito(s.setup);
    if (v.edge) return set("oportunidade", `${s.dir === 1 ? "Compra" : "Venda"} em ${state.symbol}`, `${SETUP_NOME[s.setup]}. Siga os passos da aba Setup.`);
    return set("aguarde", "Aguarde", `Há um "${SETUP_NOME[s.setup]}", mas ele não deu lucro no histórico. Observe sem dinheiro.`);
  }
  const v = vies();
  const zr = zonaMaisProxima("resistencia"), zsup = zonaMaisProxima("suporte");
  const f = (z) => ((z.de + z.ate) / 2).toFixed(state.digits);
  let plano = "";
  if (v.lado === -1 && zr) plano = `Viés de venda: espere o preço subir até a resistência perto de ${f(zr)} e mostrar fraqueza.`;
  else if (v.lado === 1 && zsup) plano = `Viés de compra: espere o preço recuar até o suporte perto de ${f(zsup)} e mostrar força.`;
  else plano = `Sem viés claro: o preço está entre ${zsup ? f(zsup) : "–"} (suporte) e ${zr ? f(zr) : "–"} (resistência). Lateral costuma prender.`;
  return set("aguarde", "Aguarde um setup", `${plano} ${ss?.janela ? "Você está na melhor janela do dia." : `Melhor janela: ${horaLocal(instante("America/New_York", Date.now(), 0, 480))} às ${horaLocal(instante("Europe/London", Date.now(), 0, 1020))}.`}`);
}

// =====================================================================
// Banca: anéis + páginas
// =====================================================================
/** Régua do dia: do limite de perda até a meta, com o zero marcado. */
function regua(d) {
  const tot = d.limite_perda + d.meta, zero = (d.limite_perda / tot) * 100;
  const p = Math.max(0, Math.min(100, ((d.limite_perda + d.pl) / tot) * 100));
  return `<div class="regua"><i style="left:${Math.min(zero, p)}%;width:${Math.abs(p - zero)}%;background:var(${d.pl < 0 ? "--red" : "--green"})"></i><u style="left:${zero}%"></u></div>
    <div class="regua-t"><span>loss ${money(-d.limite_perda)}</span><span>take ${money(d.meta)}</span></div>`;
}

const horaMin = (t) => new Date(t * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const postar = async (url, corpo) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-ForexLin": "1" }, body: JSON.stringify(corpo) }).catch(() => null), j = await r?.json().catch(() => ({}));
  return { ok: !!r?.ok, txt: r ? (typeof j?.detail === "string" ? j.detail : "Não deu certo.") : "O ForexVybe não respondeu." };
};
/** Botão "Nova sessão": só aparece quando há o que fechar; depois de um loss pede um segundo clique. */
let sesConf = 0, sesIndo = false;
function renderNovaSessao(b) {
  const p = b.nova_sessao, ants = b.sessoes.slice(0, -1), vazia = ants.length && !b.sessao.trades && !b.posicoes.length;
  if (!p.ok) sesConf = 0;
  const h = ants.map((s) => `<p>${s.n}ª sessão, até ${horaMin(s.fim)}: <b class="${s.pl >= 0 ? "up" : "down"}">${money(s.pl)}</b> em ${s.trades} trade${s.trades === 1 ? "" : "s"}</p>`).join("")
    + (p.ok && sesConf ? `<p class="ses-av">${escapeHtml(p.avisa || "")}</p><button type="button" class="btn-primary" data-ses="sim">Abrir a ${b.sessao.n + 1}ª sessão</button> <button type="button" class="btn-ghost" data-ses="nao">Cancelar</button>`
      : p.ok ? `<button type="button" class="btn-ghost" data-ses="nova">Nova sessão</button>` : vazia ? `<button type="button" class="link" data-ses="desfazer">Desfazer a sessão nova</button>` : b.sessao.trades ? `<p class="hint">${escapeHtml(p.motivo)}</p>` : "");
  const el = $("#hm-nova"); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
}
$("#hm-nova").addEventListener("click", async (e) => {
  const a = e.target.closest("[data-ses]")?.dataset.ses, b = state.banca; if (!a || !b || sesIndo) return;
  if (a === "nao") { sesConf = 0; return renderNovaSessao(b); }
  if (a === "nova" && b.nova_sessao.avisa) { sesConf = Date.now(); return renderNovaSessao(b); }
  if (a === "sim" && Date.now() - sesConf < 500) return;      // clique duplo não confirma sozinho
  sesIndo = true;
  const r = await postar("/api/sessao", a === "desfazer" ? { acao: "desfazer" } : { acao: "nova", confirma: a === "sim" });
  sesIndo = false; sesConf = 0;
  avisoOp({ ok: r.ok, txt: r.ok ? (a === "desfazer" ? "Sessão desfeita." : `${b.sessao.n + 1}ª sessão aberta. A contagem começou do zero.`) : r.txt });
  await refreshBanca(); refreshHistorico();
});
function avisoGeral(txt) {
  const el = $("#aviso"); el.innerHTML = `<b>${escapeHtml(txt)}</b><button type="button">Fechar</button>`; el.hidden = false; el.lastChild.onclick = () => { el.hidden = true; };
  clearTimeout(state.avGeral); state.avGeral = setTimeout(() => { el.hidden = true; }, 6000);
}
/** Tira trades de teste das contas do painel, ou traz de volta. No MT5 nada muda. */
async function mudarFora(ids, tirar) {
  if (!ids.length) return;
  const r = await postar("/api/fora", { ids, fora: tirar });
  avisoGeral(r.ok ? `${ids.length} trade${ids.length > 1 ? "s" : ""} ${tirar ? "fora da análise. Para voltar: Diário, Trades." : "de volta na análise."}` : r.txt);
  await Promise.all([refreshBanca(), refreshHistorico()]);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-fora]"); if (!b || b.disabled) return;
  b.disabled = true; mudarFora(b.dataset.ids.split(",").map(Number), b.dataset.fora === "1").finally(() => { b.disabled = false; });
});

async function refreshBanca() {
  let b;
  try { b = await api("/api/banca"); } catch { return; }
  state.banca = b;
  if (b.conta?.moeda) state.moeda = b.conta.moeda;
  const d = b.dia;
  renderAlarme(b.risco_aberto);
  $("#pl-dia").innerHTML = `<span class="${d.pl > 0 ? "up" : d.pl < 0 ? "down" : ""}">${money(d.pl)}${d.base > 0 ? ` <small>${signed(d.pl / d.base * 100, 1)}%</small>` : ""}</span>`;
  // a banca conta a posição aberta, como a linha de baixo: começo do dia + hoje
  $("#hm-banca").textContent = b.conta ? money(b.conta.patrimonio) : "–";
  // com mais de uma sessão, a régua e a contagem olham a atual; "Hoje" continua somando o dia todo
  const q = b.sessao, varias = b.sessoes.length > 1;
  $("#hm-ses").hidden = !varias;
  if (varias) { $("#hm-ses-n").textContent = `${q.n}ª sessão`; $("#hm-ses-v").innerHTML = `<span class="${q.pl > 0 ? "up" : q.pl < 0 ? "down" : ""}">${money(q.pl)}</span>`; }
  $("#hm-regua").innerHTML = regua(q);
  $("#lg-risco").textContent = `${q.trades} de ${b.config.max_trades_dia} trades` + (q.trades ? ` (${q.ganhos} no lucro, ${q.perdas} no prejuízo)` : "") + (d.risco_por_trade > 0 ? `, risco de ${money(d.risco_por_trade)} em cada` : "");
  if (d.pl < 0 && d.limite_perda > 0 && -d.pl >= d.limite_perda * 1.5) $("#lg-risco").innerHTML = `<b class="down">${num(-d.pl / d.limite_perda, 0)} vezes o seu limite</b> · ${$("#lg-risco").textContent}`;
  $("#ver-revisao").hidden = !d.trades;
  renderNovaSessao(b);
  calculadora.atualizar();
  renderPlanoDia();
  if (state.hist) renderRaioX(state.hist.raiox);
  renderPosicoes(b); renderOpMini(); analiseOp.pintar(); abas.pintar();
  const idPos = JSON.stringify(b.posicoes.map((p) => [p.ticket, p.sl, p.tp, p.lucro]));
  if (idPos !== state.idPos) {
    const n = b.posicoes.length; state.idPos = idPos;
    if (n !== state.nPos) { state.nPos = n; renderSinais(); } else atualizarSistema();   // com posição aberta, setas e figuras saem do gráfico
  }
  // com o limite estourado, o aviso chama mais que o botão; com posição aberta o botão volta, porque é por ele que se fecha
  $("#btn-boleta").className = b.status === "BLOQUEADO" && !b.posicoes.length ? "btn-ghost" : "btn-primary";
  if ($("#page-projecao").classList.contains("on") && !state.pjAberta) { state.pjAberta = true; projecao.abrir(); }
  if (state.editando == null) renderTrades($("#trades-hoje"), b.trades_hoje, "Nenhum trade fechado hoje.");
  if (state.guardAnterior && state.guardAnterior !== b.status)
    alertar(b.status === "BLOQUEADO" ? `ForexVybe: ${motivosPare(b).titulo.toLowerCase()}` : b.status === "META" ? "ForexVybe: meta batida" : "ForexVybe: liberado", b.bloqueios[0] || "");
  state.guardAnterior = b.status;
  renderDecisao();
}

/** Faixa no topo de todas as páginas enquanto houver posição sem stop ou lote acima do plano. */
function renderAlarme(r) {
  const el = $("#alarme");
  state.risco = r;
  if (!r || r.nivel === "ok") { el.hidden = true; el.innerHTML = state.alHtml = ""; return; }
  const perigo = r.nivel === "perigo", calado = Date.now() < (state.calarAte || 0);
  const n = r.sem_stop, pp = (v) => (v == null ? "–" : num(v, 1));
  el.className = "alarme " + r.nivel;
  el.hidden = false;
  const cada = r.ativos.filter((a) => a.sem_stop || a.acima_plano);
  // com stop em tudo, o que importa é quanto o stop leva; "zera a conta" só vale sem stop
  const saldo = state.banca?.conta?.saldo || 0;
  const noStop = (a) => a.no_stop >= 0 ? `se bater no stop, fica em ${money(a.no_stop)}` : `se bater no stop, perde <b>${money(-a.no_stop)}</b>${saldo > 0 ? ` (${num(-a.no_stop / saldo * 100, 0)}% do saldo)` : ""}`;
  const frase = (a) => !a.sem_stop ? `<span>${escapeHtml(a.symbol)}: ${noStop(a)}</span>` : a.valor_pip ? `<span>${escapeHtml(a.symbol)}: se ${a.lado} <b>${pp(a.pips_zero)} pips</b>, zera a conta</span>` : `<span>${escapeHtml(a.symbol)}</span>`;
  const mais = (a) => `<p><b>${escapeHtml(a.symbol)}</b>: ${num(a.volume)} lote${a.valor_pip ? `, ${money(a.valor_pip)} por pip` : ""}. ${a.lote_plano ? `Seu plano cabe até ${num(a.lote_plano)}` : "No seu plano não cabe nem o lote mínimo"} com stop de ${num(a.stop_pips ?? 10, 0)} pips.${a.sem_stop && a.pips_corretora != null ? ` A corretora fecha à força em ${pp(a.pips_corretora)} pips.` : ""}${!a.sem_stop ? ` Em dinheiro de agora, do preço atual até o stop são ${money(a.risco_stop)}.` : ""}</p>`;
  const html = `<div class="al-top"><b>${perigo ? `${n} ${n > 1 ? "posições" : "posição"} sem stop` : "Lote acima do seu plano"}</b>${cada.map(frase).join("")}
      <span class="fim"><button id="al-mais" aria-expanded="${!!state.alAberto}">${state.alAberto ? "Menos" : "Detalhes"}</button>${perigo ? `<button id="al-calar">${calado ? "Religar som" : "Pausar som"}</button>` : ""}</span></div>` +
    (state.alAberto ? `<div class="al-mais">${cada.map(mais).join("")}<p>${perigo ? "Só você pode colocar o stop ou fechar: use o botão Operar ou o MT5. O som toca a cada 20 segundos depois de um clique na página." : `Limite do plano: ${money(r.limite_trade)} por trade.`} Valores aproximados.</p></div>` : "");
  if (html !== state.alHtml) { const foco = el.contains(document.activeElement) ? document.activeElement.id : ""; el.innerHTML = state.alHtml = html; if (foco) $("#" + foco)?.focus(); }
}
/** Toca enquanto houver posição sem stop, mesmo com os outros alertas desligados. */
setInterval(() => {
  if (!state.risco?.sem_stop || Date.now() < (state.calarAte || 0)) return;
  beep(620); setTimeout(() => beep(480), 220);
}, 20000);
document.addEventListener("click", (e) => {
  if (e.target.id === "al-mais") { state.alAberto = !state.alAberto; renderAlarme(state.risco); }
  if (e.target.id === "al-calar") { state.calarAte = Date.now() < (state.calarAte || 0) ? 0 : Date.now() + 5 * 60000; renderAlarme(state.risco); }
  else if (state.risco?.sem_stop && audioCtx?.state !== "running") beep(620);
});

/** Raio-x: como você opera de verdade, direto da conta. */
function renderRaioX(x) {
  const el = $("#raiox");
  if (!x) { el.innerHTML = `<div class="empty">Sem trades fechados nesta conta ainda.</div>`; return; }
  const b = state.banca, c = b?.config || {}, plano = c.risco_por_trade_pct ?? 1;
  const chip = (l, v, sub, cls = "") => `<div><span>${l}</span><b class="${cls}">${v}</b><small>${sub}</small></div>`;
  const pts = [];
  if (b?.dia.aberto < 0 && x.liquido > 0 && -b.dia.aberto >= x.liquido) pts.push(`As posições abertas perdem ${money(-b.dia.aberto)}, mais do que tudo que os ${x.trades} trades fechados ganharam.`);
  if (x.com_stop < x.trades) pts.push(`${x.trades - x.com_stop} de ${x.trades} trades sem stop visto. Uma perda sem limite pode apagar muitos ganhos.`);
  if (x.acima_plano) pts.push(`${x.acima_plano} de ${x.avaliados} trades com lote acima do plano${x.vezes_plano ? `, em geral ${num(x.vezes_plano, 0)}x maior` : ""}.`);
  if (x.custo_pct >= 25) pts.push(`O custo levou ${num(x.custo_pct, 0)}% do ganho bruto. Trade que busca poucos pips paga caro.`);
  if (x.depois_limite.trades) pts.push(`${x.depois_limite.trades} trades depois do seu limite de ${c.max_trades_dia ?? "–"} por dia, com resultado de ${money(x.depois_limite.resultado)}.`);
  const leit = { pouco: `${x.trades} trades é pouco para dizer se seu jeito de operar dá lucro. A partir de 30 começa a dar uma pista; perto de 100, melhor.`,
    incerto: "O resultado ainda pode ser sorte: a média está dentro da variação normal dos seus trades.",
    ganha: "Seu resultado até aqui é melhor do que a sorte costuma explicar.", perde: "Seu jeito atual de operar perde de forma consistente." }[x.leitura];
  el.innerHTML = `<div class="fatos">${chip("Resultado", money(x.liquido), `${money(x.bruto)} antes do custo`, x.liquido >= 0 ? "up" : "down")}
      ${chip("Custo", money(x.custo), x.custo_pct == null ? "comissão e swap" : `${num(x.custo_pct, 0)}% do ganho bruto`)}
      ${chip("Com stop", `${x.com_stop} de ${x.trades}`, "stop visto na conta", x.com_stop < x.trades ? "down" : "up")}
      ${chip("Risco por trade", x.risco_mediano_pct == null ? "–" : `${num(x.risco_mediano_pct, 1)}%`, `do saldo · plano: ${num(plano, 1)}%`, x.risco_mediano_pct > plano * 1.1 ? "down" : "up")}
      ${chip("Pior · melhor", `${valor(x.pior)} · ${valor(x.melhor)}`, "por trade, já com custo")}
      ${chip("Tempo no trade", x.tempo_mediano_min == null ? "–" : fmtDur(x.tempo_mediano_min), "metade dura menos que isso")}</div>
    ${pts.length ? `<ul class="rx-pts">${pts.map((p) => `<li>${p}</li>`).join("")}</ul>` : ""}<p class="hint">${leit}</p>
    <p class="hint">Sem stop, o risco é calculado como se ele fosse de 10 pips (50 no ouro); o real pode ser bem maior. Stop colocado depois da entrada só conta se o ForexVybe estava aberto.</p>`;
}

/** Plano do dia: as respostas do operador, editáveis, e como o dia está em relação a elas. */
const PL = $("#pl-form");
const plCampos = () => Object.fromEntries([...PL.elements].filter((i) => i.name).map((i) => [i.name, Number(i.value)]));
function renderPlanoDia() {
  const b = state.banca;
  if (!b) return;
  const d = b.dia, c = b.config, editando = PL.dataset.sujo === "1" || PL.contains(document.activeElement);
  if (!editando) for (const i of PL.elements) if (i.name) i.value = c[i.name];
  const v = plCampos(), base = d.base, s = (n, t, sub) => { PL.querySelector(`[data-v="${n}"]`).innerHTML = t; PL.querySelector(`[data-s="${n}"]`).textContent = sub; };
  const meta = base * v.stop_win_dia_pct / 100, perda = base * v.stop_loss_dia_pct / 100, risco = base * v.risco_por_trade_pct / 100;
  s("stop_win_dia_pct", money(meta), "bateu, para a sessão");
  s("stop_loss_dia_pct", money(-perda), risco > 0 ? `${num(perda / risco, 1)} stops e o dia acaba` : "");
  s("stop_loss_sessao_pct", money(-base * v.stop_loss_sessao_pct / 100), v.stop_loss_sessao_pct > v.stop_loss_dia_pct ? "maior que o do dia: o do dia para antes" : "bateu, fim da sessão");
  s("max_sessoes_dia", "", v.max_sessoes_dia > 1 ? "o loss do dia vale para todas" : "o dia é uma sessão só");
  s("risco_por_trade_pct", money(risco), "o que perde se o stop pegar");
  s("max_trades_dia", "", "por sessão");
  s("max_perdas_seguidas", "", "depois, fim da sessão");
  s("stop_loss_semana_pct", money(-base * v.stop_loss_semana_pct / 100), "bateu, só segunda");
  $("#pl-salvar").hidden = $("#pl-desfaz").hidden = PL.dataset.sujo !== "1";

  // hoje: ganhos e perdas dos trades fechados, separados do que ainda está aberto
  const ts = b.trades_hoje, ganho = ts.filter((t) => t.resultado > 0), perd = ts.filter((t) => t.resultado < 0);
  const soma = (l) => l.reduce((a, t) => a + t.resultado, 0);
  const chip = (l, x, sub, cls = "") => `<div><span>${l}</span><b class="${cls}">${x}</b><small>${sub}</small></div>`;
  const pct = (x) => `${x < 0 ? "−" : ""}${num(Math.abs(x) / base * 100, 1)}%`;
  const q = b.sessao, varias = b.sessoes.length > 1, da = varias ? "da sessão" : "do dia";
  const lim = d.limite_perda, r = d.pl < 0 ? -d.pl / lim : d.pl / d.meta, passou = d.pl < 0 && r > 1, tr = (n) => `${n} trade${n === 1 ? "" : "s"}`;
  $("#pl-hoje").innerHTML = `<div class="dia-num ${d.pl > 0 ? "up" : d.pl < 0 ? "down" : ""}">${money(d.pl)}</div>
    <p class="dia-frase">${b.status === "BLOQUEADO" ? `<b>${motivosPare(b).titulo}.</b> ${escapeHtml(motivosPare(b).txt)}${passou && r >= 1.5 ? ` A perda de hoje foi ${num(r, 0)} vezes o seu loss.` : ""}`
      : q.pl < 0 ? `Ainda cabe perder ${money(Math.min(q.limite_perda + q.pl, lim + d.pl))} antes do loss ${q.limite_perda + q.pl <= lim + d.pl ? da : "do dia"}.`
      : q.pl >= q.meta && q.pl > 0 ? `Take ${da} batido. Pelo seu plano, pode encerrar.`
      : `Faltam ${money(q.meta - q.pl)} para o take ${da}.`}</p>${regua(q)}
    <div class="fatos">${chip("Lucro do dia", money(soma(ganho)), tr(ganho.length))}${chip("Perda do dia", money(soma(perd)), tr(perd.length))}
      ${chip("Em aberto", money(d.aberto), b.posicoes.length ? `${b.posicoes.length} ${b.posicoes.length > 1 ? "posições" : "posição"}` : "nada aberto")}
      ${chip("Na banca", pct(d.pl), `de ${money(base)}`)}${chip(varias ? `Trades na ${q.n}ª sessão` : "Trades", `${q.trades} de ${c.max_trades_dia}`, q.trades >= c.max_trades_dia ? "limite atingido" : "dentro do plano")}</div>`
    + (varias ? `<table class="tbl"><thead><tr><th>Sessão</th><th>Horário</th><th>Trades</th><th>Resultado</th></tr></thead><tbody>${b.sessoes.map((x) => `<tr><td>${x.n}ª</td><td>${x.n === 1 ? `até ${horaMin(x.fim)}` : x.fim ? `${horaMin(x.inicio)} às ${horaMin(x.fim)}` : `desde ${horaMin(x.inicio)}`}</td><td>${x.trades}</td><td class="${x.pl >= 0 ? "up" : "down"}">${money(x.pl)}</td></tr>`).join("")}</tbody></table>` : "");

  const dias = {};
  for (const t of state.hist?.trades || []) { const k = chaveDia(t.fechamento); dias[k] = (dias[k] || 0) + t.resultado; }
  const ds = Object.values(dias), up = ds.filter((x) => x > 0), dn = ds.filter((x) => x < 0), med = (l) => l.reduce((a, x) => a + x, 0) / l.length;
  $("#pl-dias").innerHTML = chip("Dias operados", ds.length || "–", `${up.length} no lucro, ${dn.length} na perda`)
    + chip("Lucro médio por dia bom", up.length ? money(med(up)) : "–", up.length ? "média dos dias no lucro" : "nenhum dia fechou no lucro ainda", up.length ? "up" : "")
    + chip("Perda média por dia ruim", dn.length ? money(med(dn)) : "–", dn.length ? "média dos dias na perda" : "nenhum dia fechou na perda ainda", dn.length ? "down" : "")
    + chip("Média por dia", ds.length ? money(med(ds)) : "–", ds.length < 20 ? "com menos de 20 dias, ainda diz pouco" : "todos os dias operados", ds.length ? (med(ds) >= 0 ? "up" : "down") : "");
  renderCabe(v.risco_por_trade_pct, base);
  if (PL.dataset.sujo === "1") {
    $("#pl-msg").textContent = PL.dataset.erro || `Ainda não salvo: clique em Salvar plano.${v.risco_por_trade_pct > v.stop_loss_dia_pct ? " Atenção: um único stop já passa do seu loss do dia." : ""}`;
  }
}
/** O menor trade do MT5 cabe no risco do plano? Conta com o saldo de agora, que é o que vale no próximo dia. */
function renderCabe(pct, base) {
  const k = state.banca?.cabe, el = $("#pl-cabe");
  const risco = k ? k.saldo * pct / 100 : 0, nao = !!k && pct > 0 && k.minimo > risco + 1e-9;
  $("#ver-cabe").hidden = !nao; el.hidden = !nao;
  if (!nao) return;
  const maxStop = (risco - k.comissao) / k.valor_pip, n = Math.floor(k.saldo / k.minimo), lote = num(k.lote_min);
  const l = (t, v) => `<div class="rv-g"><span>${t}</span><b>${v}</b></div>`;
  el.innerHTML = `<h2>O plano não cabe na sua banca</h2>
    <p>${num(pct, pct % 1 ? 1 : 0)}% de ${money(k.saldo)} são ${money(risco)}. O menor trade do MT5, ${lote} lote em ${escapeHtml(k.symbol)} com stop de ${k.stop_pips} pips, arrisca ${money(k.minimo)}: ${num(k.minimo / k.saldo * 100, 1)}% da banca.</p>
    ${l("Banca em que esse trade cabe", money(Math.ceil(k.minimo / pct * 100)))}${l("Maior stop que cabe hoje nessa banca", maxStop >= 0.1 ? `${num(Math.floor(maxStop * 10) / 10, 1)} pip${maxStop >= 2 ? "s" : ""}` : "nenhum")}${l("Stops seguidos até zerar, usando esse lote", n)}
    <p class="hint">São contas com o saldo de agora, não uma recomendação.${Math.abs(base - k.saldo) > k.saldo * 0.05 ? ` Os valores do plano, ali em cima, usam o saldo do começo do dia: ${money(base)}.` : ""}</p>`;
}
$("#ver-cabe").addEventListener("click", () => { location.hash = "dia"; abrirAba("dia", "hoje"); setTimeout(() => $("#pl-cabe").scrollIntoView({ block: "center" }), 60); });
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-ver-perdem]")) return;
  state.op.perdem = true; store.set("op", state.op); montarCamadas(); renderSinais(); renderDecisao();
});

/** Aviso de posição sem stop pelo Telegram. A chave só vai daqui para o servidor deste PC. */
function pintarTg(s) {
  $("#tg-form").hidden = s.ligado; $("#tg-on").hidden = !s.ligado;
  $("#tg-txt").textContent = s.ligado ? `Ligado para ${s.nome}. Se uma posição ficar 30 segundos sem stop, chega uma mensagem, e de novo a cada 5 minutos, até 6 vezes.`
    : "Receba uma mensagem no Telegram quando houver posição sem stop, mesmo com esta página fechada. O PC, o MT5 e o ForexVybe precisam estar ligados.";
}
async function chamaTg(path, opts, ok) {
  const m = $("#tg-msg"); m.textContent = "Um instante…";
  const r = await fetch("/api/avisos" + path, opts).catch(() => null), d = await r?.json().catch(() => ({}));
  m.textContent = !r ? "O ForexVybe não respondeu." : r.ok ? ok : d.detail || "Não deu certo. Tente de novo.";
  if (r?.ok && "ligado" in d) pintarTg(d);
  return !!r?.ok;
}
async function initTg() {
  const s = await api("/api/avisos").catch(() => null);
  if (!s) { $("#tg").hidden = true; return; }
  pintarTg(s);
  $("#tg-form").addEventListener("submit", async (e) => {
    e.preventDefault(); const i = e.target.elements.token;
    if (await chamaTg("/conectar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: i.value }) }, "Conectado. Veja a mensagem no Telegram.")) i.value = "";
  });
  $("#tg-teste").addEventListener("click", () => chamaTg("/testar", { method: "POST" }, "Teste enviado."));
  $("#tg-off").addEventListener("click", () => chamaTg("", { method: "DELETE" }, "Desligado. A chave foi apagada deste PC."));
}

async function refreshCopia() {
  const c = await api("/api/copia").catch(() => null);
  $("#copia-txt").textContent = !c?.ultima ? "Ainda sem cópia. A primeira sai sozinha em instantes." : `Uma cópia por dia, guardada por 30 dias neste PC. Última: ${fmtFull(c.ultima)}. Para se proteger se o PC quebrar, baixe e guarde em outro lugar.`;
}
PL.addEventListener("input", () => { PL.dataset.sujo = "1"; PL.dataset.erro = ""; renderPlanoDia(); });
$("#pl-desfaz").addEventListener("click", (e) => { e.target.blur(); PL.dataset.sujo = PL.dataset.erro = ""; $("#pl-msg").textContent = ""; renderPlanoDia(); });
PL.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/api/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(plCampos()) });
    PL.dataset.sujo = PL.dataset.erro = ""; document.activeElement?.blur();
    await refreshBanca();
    $("#pl-msg").textContent = "Plano salvo.";
  } catch (e) {
    let m = ""; try { m = JSON.parse(e.message.replace(/^\d+ /, "")).detail; } catch { }
    PL.dataset.erro = `Não salvou. ${typeof m === "string" && m ? m : "O ForexVybe não respondeu. Tente de novo."}`; renderPlanoDia();
  }
});

/** Acende na lista a posição que está sob o cursor. */
function marcarPos(ticket) { document.querySelectorAll("#op-posicoes .pos").forEach((l) => l.classList.toggle("viva", ticket != null && +l.dataset.tk === ticket)); }
/** Posição que espera o segundo clique em Fechar. */
let fechando = null;
function renderPosicoes(b) {
  const el = $("#op-posicoes");
  if (fechando && !b.posicoes.some((p) => p.ticket === fechando.ticket)) fechando = null;
  if (!b.posicoes.length) { el.dataset.h = ""; el.innerHTML = `<div class="empty">Nenhuma posição aberta.</div>`; return; }
  // os botões só são refeitos quando a lista muda: refazer a cada preço perderia o clique
  const h = b.posicoes.map((p) => {
    const f = fechando?.ticket === p.ticket ? fechando : null, nome = `${p.tipo} de ${p.symbol} ${p.volume}`;
    return `<div class="pos" data-tk="${p.ticket}"><b>${((n) => n[0].toUpperCase() + n.slice(1))(nomePos(p) || p.tipo)} ${p.symbol} ${p.volume}</b><span data-px></span><span data-pips></span>
      <span class="${p.sl ? "" : "down"}">${p.sl ? `stop ${p.sl}` : "sem stop"}${p.tp ? `, take ${p.tp}` : ""}</span><b data-l></b>
      <span class="pos-f">${f ? `<button type="button" class="btn-primary" data-sim ${f.indo ? "disabled" : ""}>${f.indo ? "Fechando…" : "Fechar agora"}</button>${f.indo ? "" : `<button type="button" class="link" data-nao>Cancelar</button>`}` : `<button type="button" class="btn-ghost" data-fecha-pos aria-label="Fechar ${nome}">Fechar</button>`}</span></div>`;
  }).join("");
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; marcarPos(drawings.destaque); }
  for (const p of b.posicoes) {
    const l = el.querySelector(`[data-tk="${p.ticket}"]`), d = p.tipo === "compra" ? 1 : -1, dec = p.symbol.startsWith("XAU") ? 2 : p.symbol.includes("JPY") ? 3 : 5;
    l.querySelector("[data-px]").textContent = `${p.preco_abertura.toFixed(dec)} → ${p.preco_atual.toFixed(dec)}`;
    l.querySelector("[data-pips]").textContent = `${signed(((p.preco_atual - p.preco_abertura) * d) / pipSize(p.symbol, dec), 1)} pips`;
    const g = l.querySelector("[data-l]"); g.textContent = money(p.lucro); g.className = p.lucro >= 0 ? "up" : "down";
  }
}
$("#op-posicoes").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b || b.disabled || !state.banca) return;
  const ticket = +b.closest("[data-tk]").dataset.tk, d = b.dataset;
  if ("fechaPos" in d) { fechando = { ticket, desde: Date.now() }; const f = fechando; setTimeout(() => { if (fechando === f && !f.indo) { fechando = null; renderPosicoes(state.banca); } }, 8000); return renderPosicoes(state.banca); }
  if ("nao" in d) { fechando = null; return renderPosicoes(state.banca); }
  if (!("sim" in d) || fechando?.ticket !== ticket || Date.now() - fechando.desde < 500) return;      // clique duplo não confirma sozinho
  fechando.indo = true; renderPosicoes(state.banca);
  const r = await boleta.encerrar(ticket); fechando = null; renderPosicoes(state.banca); avisoOp(r);
});

// =====================================================================
// Diário
// =====================================================================
function renderTrades(el, trades, vazio, semPlacar = false) {
  for (const t of trades) state.tradesIdx.set(t.position_id, t);
  const faltam = trades.filter((t) => !t.diario && !t.fora).length, temSes = trades.some((t) => t.sessao > 1);
  const placar = !trades.length || semPlacar ? "" : `<p class="faltam">${faltam ? `<b>Faltam ${faltam} de ${trades.length}</b> para classificar. Um toque basta.` : "Todos classificados."}</p>`;
  el.innerHTML = trades.length ? placar + trades.map((t) => {
    const dj = t.diario;
    const tag = t.fora ? `<span class="hint">Fora da análise</span>` : dj && !dj.setup ? `<button class="tag set ${dj.seguiu_plano ? "" : "fora"}" data-pos="${t.position_id}">${dj.seguiu_plano ? "Segui o plano" : "Fugi do plano"} · dizer o setup</button>` : dj ? `<button class="tag set ${dj.seguiu_plano ? "" : "fora"}" data-pos="${t.position_id}">${escapeHtml(dj.setup)}${dj.seguiu_plano ? "" : " · fora do plano"}</button>`
      : `<div class="um-toque"><button class="btn-ghost" data-plano="1" data-tk="${t.position_id}">Segui o plano</button><button class="btn-ghost" data-plano="0" data-tk="${t.position_id}">Fugi do plano</button></div>`;
    return `<div class="trade${t.fora ? " fora" : ""}"><div class="row"><span>${t.tipo === "compra" ? "Compra" : "Venda"} ${t.symbol} ${t.volume}</span><span class="l">${fmtFull(t.fechamento)}${temSes ? ` · ${t.sessao}ª sessão` : ""}</span>
      <span class="${t.resultado >= 0 ? "up" : "down"}">${money(t.resultado)}</span></div>${tag}<button type="button" class="link tira" data-fora="${t.fora ? 0 : 1}" data-ids="${t.position_id}">${t.fora ? "Voltar para a análise" : "Tirar da análise"}</button>${dj?.nota ? `<div class="hint" style="margin:2px 0 0">${escapeHtml(dj.nota)}</div>` : ""}</div>`;
  }).join("") : `<div class="empty">${vazio}</div>`;
}

function abrirEditor(btn) {
  const pos = Number(btn.dataset.pos), t = state.tradesIdx.get(pos), box = btn.closest(".trade");
  if (!box || box.querySelector(".editor")) return;
  state.editando = pos;
  const dj = t?.diario || {};
  const opts = (state.setupsDiario || []).map((s) => `<option ${s === dj.setup ? "selected" : ""}>${escapeHtml(s)}</option>`).join("");
  box.insertAdjacentHTML("beforeend", `<form class="editor">
    <select name="setup" aria-label="Setup"><option value="">Setup: não sei dizer</option>${opts}</select>
    <label><input type="checkbox" name="seguiu_plano" ${dj.seguiu_plano === false ? "" : "checked"}> Segui o plano (entrada, stop e lote)</label>
    <input type="text" name="nota" maxlength="500" placeholder="O que vi? O que aprendi?" value="${escapeHtml(dj.nota || "")}">
    <div style="display:flex;gap:8px"><button class="btn-primary" style="flex:1">Salvar</button><button type="button" class="btn-secondary cancelar">Cancelar</button></div></form>`);
  const f = box.querySelector(".editor");
  f.querySelector(".cancelar").addEventListener("click", () => { f.remove(); state.editando = null; });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(`/api/diario/${pos}`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setup: f.elements.setup.value, seguiu_plano: f.elements.seguiu_plano.checked, nota: f.elements.nota.value }) });
      state.editando = null; refreshBanca(); refreshHistorico();
    } catch (err) { alert("Erro ao salvar: " + err.message); }
  });
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest(".tag[data-pos]"); if (b) return abrirEditor(b);
  const p = e.target.closest("[data-plano]"); if (!p) return;
  const caixa = p.parentElement; for (const x of caixa.children) x.disabled = true;
  try {
    await api(`/api/diario/${p.dataset.tk}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ setup: "", seguiu_plano: p.dataset.plano === "1", nota: "" }) });
    await Promise.all([refreshBanca(), refreshHistorico()]);
  } catch { for (const x of caixa.children) x.disabled = false; }
});

function tabelaGrupos(grupos, titulo) {
  if (!grupos?.length) return "";
  return `<table class="tbl"><thead><tr><th>${titulo}</th><th>Trades</th><th>Acerto</th><th>Média</th><th>Total</th></tr></thead><tbody>` +
    grupos.map((g) => `<tr><td>${escapeHtml(g.grupo)}</td><td>${g.trades}</td><td>${(g.acerto * 100).toFixed(0)}%</td>
      <td class="${g.media >= 0 ? "up" : "down"}">${money(g.media)}</td><td class="${g.total >= 0 ? "up" : "down"}">${money(g.total)}</td></tr>`).join("") + `</tbody></table>`;
}

async function refreshHistorico() {
  let h;
  try { h = await api("/api/banca/historico?dias=120"); } catch { return; }
  state.hist = h;
  renderRaioX(h.raiox); renderPlanoDia();
  renderCalendarioDiario(); revisao.dias();
  const svg = $("#hist-chart");
  if (!h.dias.length) svg.innerHTML = `<text x="150" y="48" fill="currentColor" opacity=".5" font-size="11" text-anchor="middle">Sem trades ainda</text>`;
  else {
    const max = Math.max(...h.dias.map((d) => Math.abs(d.pl)), 1), w = Math.min(12, 300 / h.dias.length);
    svg.innerHTML = h.dias.map((d, i) => {
      const hg = (Math.abs(d.pl) / max) * 42;
      return `<rect rx="2" x="${i * w + 1}" y="${d.pl >= 0 ? 45 - hg : 45}" width="${Math.max(1, w - 2)}" height="${Math.max(1, hg)}" fill="${d.pl >= 0 ? cssVar("--green") : cssVar("--red")}"><title>${d.dia}: ${d.pl.toFixed(2)}</title></rect>`;
    }).join("");
  }
  const chip = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
  $("#hist-kpis").innerHTML = chip("Resultado", `<span class="${h.total >= 0 ? "up" : "down"}">${money(h.total)}</span>`) +
    chip("Acerto", h.taxa_acerto == null ? "–" : (h.taxa_acerto * 100).toFixed(0) + "%") + chip("Ganho médio", money(h.ganho_medio)) + chip("Perda média", money(h.perda_media));
  state.setupsDiario = h.setups_diario;
  $("#diario-setups").innerHTML = tabelaGrupos(h.por_setup, "Setup") || `<div class="empty">Sem trades ainda.</div>`;
  $("#diario-ses").innerHTML = tabelaGrupos(h.por_sessao, "Sessão");
  const fs = h.fora || [], somaF = fs.reduce((a, t) => a + t.resultado, 0);
  if (state.editando == null) { $("#trades-fora").innerHTML = !fs.length ? "" : `<h2>Fora da análise</h2><p class="hint">${fs.length} trade${fs.length > 1 ? "s" : ""}, ${money(somaF)} no total. Não entram nas contas do Diário, mas continuam no MT5 e no saldo.</p><button type="button" class="link" data-fora="0" data-ids="${fs.map((t) => t.position_id).join(",")}">Voltar todos para a análise</button><div class="list" id="trades-fora-l"></div>`; if (fs.length) renderTrades($("#trades-fora-l"), fs, "", true); }
  $("#diario-disc").innerHTML = tabelaGrupos(h.por_disciplina, "Disciplina");
  if (state.editando == null) renderTrades($("#trades-30"), h.trades, "Sem trades nos últimos 30 dias.");
}

// =====================================================================
// Estatísticas
// =====================================================================
async function loadStats() {
  const { symbol, tf } = state;
  $("#bt-alvo").textContent = `${symbol} ${tf}`;
  loadRanking();
  $("#bt").innerHTML = `<div class="empty">Calculando no histórico…</div>`;
  try {
    const st = await api(`/api/brooks/stats?symbol=${encodeURIComponent(symbol)}&tf=${tf}`);
    if (symbol !== state.symbol || tf !== state.tf) return;
    state.stats = st;
    renderStats(); renderTicket(sinalAtual()); renderDecisao(); renderSinais();
  } catch (e) { $("#bt").innerHTML = `<div class="empty">Falha: ${escapeHtml(e.message)}</div>`; }
}

function renderStats() {
  const st = state.stats;
  if (!st) return;
  const grupos = {};
  for (const [k, v] of Object.entries(st.stats)) {
    const g = grupos[SETUP_NOME[k] || k] ||= { n: 0, soma: 0 };
    g.n += v.trades; g.soma += (v.expectativa_R ?? 0) * v.trades;
  }
  $("#bt").innerHTML = `<table class="tbl"><thead><tr><th>Setup</th><th>Vezes</th><th>Média por trade</th><th></th></tr></thead><tbody>` +
    Object.entries(grupos).sort((a, b) => b[1].n - a[1].n).map(([nome, g]) => {
      const e = g.n ? g.soma / g.n : null;
      const res = e == null ? "" : e > 0.05 && g.n >= 100 ? `<span class="res-ok">ganhou</span>` : e > 0 ? `<span class="res-t">incerto</span>` : `<span class="res-no">perdeu</span>`;
      return `<tr><td>${nome}</td><td>${g.n}</td><td class="${e > 0 ? "up" : "down"}">${e == null ? "–" : signed(e) + "x"}</td><td>${res}</td></tr>`;
    }).join("") + `</tbody></table><p class="hint" style="margin-top:12px">Média por trade em múltiplos do risco: −0,20x = perdeu US$ 0,20 a cada US$ 1 arriscado. Período: ${num(st.dias, 0)} dias.</p>`;
}

/** Robôs e regras originais dos autores, medidos do mesmo jeito. */
async function loadRanking() {
  let l;
  try { l = await api("/api/ranking"); } catch { return; }
  const todos = state.rankTodos, ver = todos ? l : l.slice(0, 10);
  $("#ranking").innerHTML = `<table class="tbl"><thead><tr><th>Técnica</th><th>Gráfico</th><th>Trades</th><th class="so-largo">Desde</th><th>A cada US$ 100 arriscados</th><th></th></tr></thead><tbody>` +
    ver.map((x) => `<tr><td>${escapeHtml(x.nome)}${x.tipo === "regua" ? ` <small class="muted">sorteio, a régua</small>` : ""}</td><td>${x.tf}</td><td>${x.trades.toLocaleString("pt-BR")}</td><td class="so-largo">${x.desde}</td>
      <td class="${x.por100 > 0 ? "up" : x.por100 < 0 ? "down" : ""}">${x.por100 > 0 ? "ganhou" : x.por100 < 0 ? "perdeu" : "empatou"} ${usd(Math.abs(x.por100))}</td>
      <td>${x.passou ? `<span class="res-ok">passou, em prova ao vivo</span>` : `<span class="${x.por100 > 0.5 ? "res-t" : "res-no"}">${x.motivo}</span>`}</td></tr>`).join("") +
    `</tbody></table>${l.length > 10 ? `<button class="btn-ghost" id="rank-mais" style="margin-top:12px">${todos ? "Mostrar só os 10 primeiros" : `Mostrar todas as ${l.length}`}</button>` : ""}`;
  $("#rank-mais")?.addEventListener("click", () => { state.rankTodos = !todos; loadRanking(); });
}

async function loadPesquisas() {
  let ps;
  try { ps = await api("/api/pesquisa"); } catch { return; }
  const FAM = { "S1-1": "pullback curto", "S1-2": "pullback 2 pernas", S1F: "pullback confirmado", S2: "1º toque na média", S4: "falso rompimento",
    S4F: "2º falso rompimento", S5: "tendência forte", S7: "borda do range", S8: "H2 fiel ao livro", S9: "teste do rompimento", S10: "spike e canal" };
  const nome = (e) => {
    if (e === "D1 donchian_55_20") return "Seguir tendência no diário (Donchian)";
    if (e === "D1 ema_50_200") return "Cruzamento de médias no diário";
    const z = e.match(/^Brooks (toque|padroes) (\w+)(?: v(\d))?$/);
    if (z) return `${z[1] === "toque" ? "Zona de Toque" : "Figuras e candles de reversão"} ${z[2].toUpperCase()}${z[1] === "toque" ? `, ${z[3] || 1}ª versão` : ""}`;
    const m = e.match(/^Brooks (\w+)(?: (.*))?$/);
    if (!m) return e;
    const tf = m[1].toUpperCase();
    return m[2] ? `Brooks ${tf}: ${m[2].split(" ").map((f) => FAM[f] || f).join(", ")}` : `Brooks ${tf}: setups originais`;
  };
  $("#pesquisas").innerHTML = ps.length ? `<table class="tbl"><thead><tr><th>O que foi testado</th><th>Variações</th><th></th></tr></thead><tbody>` +
    ps.map((p) => `<tr><td>${nome(p.estudo)}</td><td>${p.variantes}</td><td>${p.aprovadas ? `<span class="res-ok">${p.aprovadas} aprovada(s)</span>` : `<span class="res-no">nenhuma passou</span>`}</td></tr>`).join("") +
    `</tbody></table>` : `<div class="empty">Nenhuma pesquisa salva.</div>`;
}

async function loadForward() {
  let f;
  try { f = await api("/api/forward"); } catch { $("#forward").innerHTML = `<div class="empty">Indisponível.</div>`; return; }
  const r = f.resumo;
  $("#forward").innerHTML = `
    <p class="hint">"Seguir tendência no diário" nos metais foi bem no histórico, mas pode ter sido só a alta do ouro. Agora é testado <b>ao vivo, no papel</b>.</p>
    <div class="grid-chips" style="margin-bottom:12px">
      <div class="chip"><small>Situação</small><b>${r.veredito.startsWith("EM TESTE") ? "em teste" : r.veredito.toLowerCase()}</b></div>
      <div class="chip"><small>Trades</small><b>${r.trades} de 30</b></div></div>
    <div class="list">${f.ativos.filter((a) => !a.erro).map((a) => {
      const n = a.niveis, dg = a.digits;
      return `<div class="row"><b>${a.ativo}</b>${a.aberta ? `<span class="${a.aberta.dir === 1 ? "up" : "down"}">${a.aberta.dir === 1 ? "comprado" : "vendido"} · ${signed(a.aberta.r_atual)}x</span>`
        : `<span class="l">compra acima de ${n.rompe_compra.toFixed(dg)} · venda abaixo de ${n.rompe_venda.toFixed(dg)}</span>`}</div>`;
    }).join("")}</div>
    <p class="hint" style="margin-top:12px">Leva cerca de 2 anos para concluir. No ouro, o lote mínimo arrisca ~US$ 177: só no papel na conta atual.</p>`;
}

// =====================================================================
// Sessões, relógio, spread
// =====================================================================
const horaEm = (tz, now) => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "numeric", weekday: "short", hour12: false }).formatToParts(now);
  const get = (t) => p.find((x) => x.type === t)?.value;
  return { h: Number(get("hour")) % 24, m: Number(get("minute")), dia: get("weekday") };
};
function calcSessao(now = new Date()) {
  const ny = horaEm("America/New_York", now), ld = horaEm("Europe/London", now), tk = horaEm("Asia/Tokyo", now);
  const nyMin = ny.h * 60 + ny.m, ldMin = ld.h * 60 + ld.m, tkMin = tk.h * 60 + tk.m;
  const fechado = ny.dia === "Sat" || (ny.dia === "Fri" && nyMin >= 1020) || (ny.dia === "Sun" && nyMin < 1020);
  const ativa = { tk: tkMin >= 540 && tkMin < 1080, ld: ldMin >= 480 && ldMin < 1020, ny: nyMin >= 480 && nyMin < 1020 };
  if (fechado) {
    const ate = ny.dia === "Sun" ? 1020 - nyMin : ny.dia === "Sat" ? 1440 - nyMin + 1020 : 1440 - nyMin + 1440 + 1020;
    return { nome: "Fechado", sub: `Abre em ${fmtDur(ate)}`, ate: fmtDur(ate), fechado: true, ativa: {} };
  }
  if (nyMin >= 1015 && nyMin < 1085) return { nome: "Virada do dia", sub: "Spread alto: evite operar", rollover: true, ativa };
  if (ativa.ld && ativa.ny) return { nome: "Londres + Nova York", sub: `Melhor janela · termina em ${fmtDur(1020 - ldMin)}`, janela: true, ativa };
  if (ativa.ld) return { nome: "Londres", sub: nyMin < 480 ? `Nova York abre em ${fmtDur(480 - nyMin)}` : "Sessão europeia", ativa };
  if (ativa.ny) return { nome: "Nova York", sub: `Fecha em ${fmtDur(1020 - nyMin)}`, ativa };
  if (ativa.tk) return { nome: "Ásia", sub: "Pouco movimento nos pares em dólar", ativa };
  return { nome: "Entre sessões", sub: "Pouco movimento", ativa };
}
$("#cal-revisao").addEventListener("click", () => { abrirAba("dia", "revisao"); revisao.abrir(state.calSel); });
$("#ver-revisao").addEventListener("click", () => { location.hash = "dia"; abrirAba("dia", "revisao"); revisao.abrir(null); });
function tick1s() {
  const now = new Date();
  horarios.tick(now); alarmes.tick(now.getTime());
  $("#relogio").textContent = now.toLocaleString("pt-BR", { weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " BRT";
  const ss = calcSessao(now);
  const mudou = !state.sessao || state.sessao.nome !== ss.nome || state.sessao.sub !== ss.sub;
  state.sessao = ss;
  $("#sessao-nome").textContent = ss.nome;
  $("#btn-sessao").title = `${ss.nome}. ${ss.sub}. Clique para ver o horário de cada bolsa`;
  $("#sessao-sub").textContent = ss.sub + (state.spread && !ss.fechado ? ` · spread ${num(state.spread.atual, 1)}` : "");
  if (mudou || now.getSeconds() === 0) renderDecisao();
}
function updateSpread(q) {
  if (!q || q.symbol !== state.symbol) return;
  const pipDiv = q.digits === 3 || q.digits === 5 || q.symbol.startsWith("XAU") ? 10 : 1;
  const atual = q.spread_pts / pipDiv;
  const sp = state.bars.slice(-500).map((b) => b.spread).filter((x) => x != null).sort((a, b) => a - b);
  const normal = sp.length ? sp[Math.floor(sp.length / 2)] / pipDiv : 0;
  const alto = !state.sessao?.fechado && atual > Math.max(2 * normal, normal + 0.8);
  const antes = state.spread?.alto;
  state.spread = { atual, normal, alto };
  if (antes !== alto) renderDecisao();
}

// =====================================================================
// Pares (barra lateral) com mini-gráficos
// =====================================================================
async function initPares() {
  try { state.symbols = await api("/api/symbols"); } catch { state.symbols = WATCH; }
  state.pares = WATCH.map((w) => state.symbols.find((s) => s === w) || state.symbols.find((s) => s.startsWith(w))).filter(Boolean);
  // faixa de cotações no topo
  $("#ticker").innerHTML = state.pares.map((s) => `<button class="tk pair" data-s="${s}">
      <span class="tk-sym">${s}</span><span class="tk-px p-px">–</span>
      <span class="tk-var p-var">–</span></button>`).join("");
  document.querySelectorAll(".pair").forEach((p) => p.addEventListener("click", () => { setSymbol(p.dataset.s); location.hash = "central"; }));
  document.querySelectorAll(".pair").forEach((p) => p.classList.toggle("sel", p.dataset.s === state.symbol));
  const tick = async () => {
    try {
      const lista = state.pares.includes(state.symbol) ? state.pares : [...state.pares, state.symbol];
      for (const q of await api(`/api/quotes?symbols=${lista.join(",")}`)) {
        updateSpread(q);
        const el = document.querySelector(`.pair[data-s="${q.symbol}"] .p-px`);
        if (el) el.textContent = q.bid.toFixed(q.digits);
      }
    } catch { /* ocupado */ }
  };
  const sparks = async () => {
    try {
      const lista = state.pares.includes(state.symbol) ? state.pares : [...state.pares, state.symbol];
      state.sparks = await api(`/api/spark?symbols=${lista.join(",")}&tf=H1&count=48`);
      for (const [s, d] of Object.entries(state.sparks)) {
        const p = document.querySelector(`.pair[data-s="${s}"]`);
        if (!p) continue;
        const v = p.querySelector(".p-var");
        v.textContent = `${signed(d.var_pct)}%`; v.className = "tk-var p-var " + (d.var_pct >= 0 ? "up" : "down");
      }
      renderPreco();
    } catch { /* ocupado */ }
  };
  tick(); sparks();
  clearInterval(state.tq); clearInterval(state.ts);
  state.tq = setInterval(tick, 2000);
  state.ts = setInterval(sparks, 60000);
}

// =====================================================================
// Abas: cada grupo lembra a última escolha. Com data-fecha, clicar na aba aberta recolhe.
// =====================================================================
function abrirAba(grupo, aba) {
  const g = document.querySelector(`.abas[data-grupo="${grupo}"]`);
  if (aba && !g.querySelector(`[data-aba="${aba}"]`)) aba = g.querySelector("[data-aba]").dataset.aba;
  g.querySelectorAll("[data-aba]").forEach((b) => { const on = b.dataset.aba === aba; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  document.querySelectorAll(`[data-painel^="${grupo}:"]`).forEach((p) => { p.hidden = p.dataset.painel !== `${grupo}:${aba}`; });
  store.set("aba." + grupo, aba);
}
document.querySelectorAll(".abas").forEach((g) => {
  const k = g.dataset.grupo, ini = store.get("aba." + k, undefined);
  abrirAba(k, ini === undefined || ini === null && g.dataset.fecha == null ? g.querySelector("[data-aba]").dataset.aba : ini);
  g.addEventListener("click", (e) => {
    const b = e.target.closest("[data-aba]"); if (!b) return;
    abrirAba(k, g.dataset.fecha != null && b.classList.contains("on") ? null : b.dataset.aba);
  });
});

// =====================================================================
document.querySelectorAll(".btabs button").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".btabs button").forEach((x) => x.classList.toggle("on", x === b));
  document.querySelectorAll(".bpane").forEach((p) => p.classList.toggle("on", p.dataset.bp === b.dataset.bt));
  store.set("btab", b.dataset.bt);
}));
{ const bt = store.get("btab", "posicoes"); document.querySelector(`.btabs [data-bt="${bt}"]`)?.click(); }

// =====================================================================
// Notícias (calendário econômico)
// =====================================================================
const moedasDo = (sym) => (sym.startsWith("XAU") || sym.startsWith("XAG") ? ["USD"] : [sym.slice(0, 3), sym.slice(3, 6)]);
async function loadCalendario() {
  try { state.eco = await api("/api/calendario"); } catch { return; }
  renderEco(); renderDecisao();
}
function noticiaPerto() {
  const ev = state.eco?.eventos || [], agora = Date.now() / 1000, ms = moedasDo(state.symbol);
  const e = ev.find((x) => x.impacto === 3 && ms.includes(x.moeda) && x.time > agora - 15 * 60 && x.time < agora + 30 * 60);
  if (!e) return null;
  const d = new Date(e.time * 1000);
  return { ...e, futura: e.time > agora, min: Math.round(Math.abs(e.time - agora) / 60), hora: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
function renderEco() {
  const r = state.eco, el = $("#eco");
  if (!r) return;
  const ms = moedasDo(state.symbol), agora = Date.now() / 1000;
  const ev = r.eventos.filter((e) => e.impacto >= 2 || ms.includes(e.moeda));
  const proximasFortes = ev.filter((e) => e.impacto === 3 && ms.includes(e.moeda) && e.time > agora && e.time < agora + 24 * 3600).length;
  const badge = $("#eco-badge"); badge.hidden = !proximasFortes; badge.textContent = proximasFortes;
  if (!ev.length) { el.innerHTML = `<div class="empty">${r.erro ? "Calendário indisponível agora." : "Sem eventos relevantes nesta semana."}</div>`; return; }
  let dia = "", html = `<table class="tbl"><thead><tr><th>Hora</th><th>Moeda</th><th>Impacto</th><th>Evento</th><th>Previsão</th><th>Anterior</th></tr></thead><tbody>`;
  for (const e of ev) {
    const d = new Date(e.time * 1000);
    const dd = d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });
    if (dd !== dia) { dia = dd; html += `<tr><td colspan="6" class="eco-dia">${dd}</td></tr>`; }
    const cls = [ms.includes(e.moeda) ? "par" : "", e.time < agora ? "passou" : ""].join(" ");
    html += `<tr class="eco-row ${cls}"><td>${pad(d.getHours())}:${pad(d.getMinutes())}</td><td>${e.moeda}</td>
      <td><span class="imp i${e.impacto}"><i></i><i></i><i></i></span></td><td style="text-align:left">${escapeHtml(e.titulo)}</td>
      <td>${escapeHtml(e.previsao || "–")}</td><td>${escapeHtml(e.anterior || "–")}</td></tr>`;
  }
  el.innerHTML = html + `</tbody></table><p class="hint" style="margin-top:8px">Destacadas: moedas do ${state.symbol}. Mostra eventos de médio e alto impacto (horário de Brasília).</p>`;
}

// =====================================================================
// Calendário de resultados (seu e de cada operador)
// =====================================================================
const chaveDia = (t) => { const d = new Date(t * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** porDia: { 'AAAA-MM-DD': { v, n, f } }; f = 1 + ganho do dia sobre o saldo do começo do dia (opcional). Semana e mês juntam os dias multiplicando, para depósito não contar como lucro. Fim de semana entra no dia útil vizinho (domingo à noite = segunda). */
function calendarioHTML(ano, mes, porDia, fmt, opts = {}) {
  const util = {};
  for (const [k, x] of Object.entries(porDia)) {
    const d = new Date(k + "T12:00:00"), wd = d.getDay();
    if (wd === 0) d.setDate(d.getDate() + 1); if (wd === 6) d.setDate(d.getDate() - 1);
    const kk = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const u = util[kk] || (util[kk] = { v: 0, n: 0, f: 1 }); u.v += x.v; u.n += x.n; u.f *= x.f ?? NaN;
  }
  const ini = new Date(ano, mes, 1), fimMes = new Date(ano, mes + 1, 0);
  const seg = new Date(ini); seg.setDate(ini.getDate() - ((ini.getDay() + 6) % 7));
  const hoje = chaveDia(Date.now() / 1000);
  let html = `<div class="cal-grid">${["seg", "ter", "qua", "qui", "sex"].map((d) => `<div class="dow">${d}</div>`).join("")}<div class="dow">semana</div>`;
  const pct = (f) => { if (!Number.isFinite(f)) return ""; const p = (f - 1) * 100, z = Math.abs(p) < 0.05; return `<span class="p">${z ? "" : p > 0 ? "+" : "−"}${num(z ? 0 : Math.abs(p), 1)}%</span>`; };
  let totalMes = 0, fMes = 1;
  for (let w = new Date(seg); w <= fimMes; w.setDate(w.getDate() + 7)) {
    let semana = 0, nSem = 0, fSem = 1;
    for (let i = 0; i < 5; i++) {
      const d = new Date(w); d.setDate(w.getDate() + i);
      const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const x = util[k], dentro = d.getMonth() === mes;
      if (x && dentro) { semana += x.v; nSem += x.n; totalMes += x.v; fSem *= x.f; fMes *= x.f; }
      const cls = [!dentro ? "fora" : "", x && dentro ? (x.v >= 0 ? "pos" : "neg") : "", k === hoje ? "hoje" : "", k === opts.sel ? "sel" : ""].join(" ");
      html += `<div class="cal-cell ${cls}" ${x && dentro ? `data-dia="${k}"` : ""}><span class="d">${d.getDate()}</span>
        ${x && dentro ? `<span class="v">${fmt(x.v)}${pct(x.f)}</span><span class="n">${x.n} trade${x.n > 1 ? "s" : ""}</span>` : ""}</div>`;
    }
    html += `<div class="cal-cell cal-week"><span class="d">semana</span>${nSem ? `<span class="v ${semana >= 0 ? "up" : "down"}">${fmt(semana)}${pct(fSem)}</span><span class="n">${nSem} trades</span>` : `<span class="n">–</span>`}</div>`;
  }
  const nome = ini.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return `<div class="cal-head"><div><h3>${nome[0].toUpperCase() + nome.slice(1)}</h3></div>
    <div style="display:flex;align-items:center;gap:14px"><span class="cal-total ${totalMes >= 0 ? "up" : "down"}">${fmt(totalMes)}${totalMes ? pct(fMes) : ""}</span>
    <div class="cal-nav"><button class="btn-ghost" data-cal="-1">‹</button><button class="btn-ghost" data-cal="0">hoje</button><button class="btn-ghost" data-cal="1">›</button></div></div></div>` + html + `</div>`;
}
function navCal(el, onNav) {
  el.querySelectorAll("[data-cal]").forEach((b) => b.addEventListener("click", () => onNav(Number(b.dataset.cal))));
}

function renderCalendarioDiario() {
  const h = state.hist;
  if (!h) return;
  const agora = new Date();
  state.calMes = state.calMes || { a: agora.getFullYear(), m: agora.getMonth() };
  const { a, m } = state.calMes;
  const porDia = {};
  for (const t of h.trades) {
    const k = chaveDia(t.fechamento);
    const x = porDia[k] || (porDia[k] = { v: 0, n: 0 }); x.v += t.resultado; x.n += 1;
  }
  for (const [k, x] of Object.entries(porDia)) x.f = h.bases?.[k] > 0 ? 1 + x.v / h.bases[k] : NaN;
  const doMes = h.trades.filter((t) => { const d = new Date(t.fechamento * 1000); return d.getFullYear() === a && d.getMonth() === m; });
  const g = doMes.filter((t) => t.resultado > 0), p = doMes.filter((t) => t.resultado < 0);
  const dias = {}; doMes.forEach((t) => { const k = chaveDia(t.fechamento); dias[k] = (dias[k] || 0) + t.resultado; });
  const melhor = Object.entries(dias).sort((x, y) => y[1] - x[1])[0];
  const hold = doMes.filter((t) => t.abertura).map((t) => (t.fechamento - t.abertura) / 60);
  const st = (l, v, cls = "") => `<div><span>${l}</span><b class="${cls}">${v}</b></div>`;
  const tot = doMes.reduce((s, t) => s + t.resultado, 0);
  $("#cal-stats").innerHTML = st("Resultado do mês", money(tot), tot >= 0 ? "up" : "down") + st("Trades", doMes.length) +
    st("Ganhos ÷ perdas", p.length ? (g.reduce((s, t) => s + t.resultado, 0) / -p.reduce((s, t) => s + t.resultado, 0)).toFixed(2) : g.length ? "∞" : "–") +
    st("Melhor dia", melhor && melhor[1] > 0 ? money(melhor[1]) : "–", "up") +
    st("Tempo médio", hold.length ? fmtDur(hold.reduce((s, x) => s + x, 0) / hold.length) : "–");
  const el = $("#cal");
  el.innerHTML = calendarioHTML(a, m, porDia, (v) => valor(v), { sel: state.calSel });
  navCal(el, (d) => {
    if (d === 0) state.calMes = { a: agora.getFullYear(), m: agora.getMonth() };
    else { const x = new Date(a, m + d, 1); state.calMes = { a: x.getFullYear(), m: x.getMonth() }; }
    renderCalendarioDiario();
  });
  el.querySelectorAll("[data-dia]").forEach((c) => c.addEventListener("click", () => { state.calSel = c.dataset.dia; renderCalendarioDiario(); }));
  const sel = state.calSel;
  const doDia = sel ? h.trades.filter((t) => chaveDia(t.fechamento) === sel) : [];
  $("#cal-revisao").hidden = $("#cal-fora").hidden = !doDia.length;
  $("#cal-fora").dataset.fora = "1"; $("#cal-fora").dataset.ids = doDia.map((t) => t.position_id).join(",");
  $("#cal-dia-h").textContent = sel ? new Date(sel + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : "Dia";
  if (state.editando == null) {
    if (sel) renderTrades($("#cal-dia"), doDia, "Sem trades neste dia.");
    else $("#cal-dia").innerHTML = `<div class="empty">Clique num dia colorido do calendário para ver os trades.${h.trades.length ? "" : "<small>Ainda não há trades na conta: os dias se preenchem sozinhos conforme você opera.</small>"}</div>`;
  }
}

function calendarioOperador(cv, vivo) {
  // o currículo e o registro cobrem os mesmos dias: cada trade conta uma vez só (vale a simulação, que tem uma banca só)
  const unicos = new Map();
  // registros feitos em outro PC podem ter a hora deslocada: no período que a simulação cobre, vale só ela
  const sim = cv?.ultimos_trades || [], de = Math.min(...sim.map((t) => t.entrada_t)), ate = cv?.calculado || 0;
  for (const t of [...(vivo || []).filter((t) => t.status === "fechado" && !(sim.length && t.entrada_t >= de && t.entrada_t <= ate)), ...sim])
    unicos.set(`${t.ativo}|${t.entrada_t}|${t.dir}`, t);
  const trades = [...unicos.values()];
  if (!trades.length) return `<div class="empty">Sem trades para mostrar no calendário.</div>`;
  const porDia = {};
  for (const t of trades) {
    if (!t.saida_t || t.lucro == null) continue;
    const k = chaveDia(t.saida_t);
    const x = porDia[k] || (porDia[k] = { v: 0, n: 0 }); x.v += t.lucro; x.n += 1;
  }
  state.calOp = state.calOp || (() => { const u = new Date(Math.max(...trades.map((t) => t.saida_t || 0)) * 1000); return { a: u.getFullYear(), m: u.getMonth() }; })();
  return calendarioHTML(state.calOp.a, state.calOp.m, porDia, (v) => `${v >= 0 ? "+" : "−"}${num(v, 2)}`);
}

// =====================================================================
// Operadores virtuais
// =====================================================================
function linhaCurva(curva, w = 300, h = 46) {
  if (!curva || curva.length < 2) return "";
  const vs = curva.map((p) => p[1]), mn = Math.min(...vs, 100), mx = Math.max(...vs, 100), k = mx - mn || 1;
  const pts = vs.map((v, i) => `${((i / (vs.length - 1)) * w).toFixed(1)},${(h - ((v - mn) / k) * (h - 4) - 2).toFixed(1)}`);
  const y0 = (h - ((100 - mn) / k) * (h - 4) - 2).toFixed(1);
  const cor = vs[vs.length - 1] >= 100 ? cssVar("--green") : cssVar("--red");
  return `<line x1="0" x2="${w}" y1="${y0}" y2="${y0}" stroke="currentColor" stroke-opacity=".15" stroke-dasharray="3 3"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="${cor}" stroke-width="1.8" stroke-linejoin="round"/>`;
}
const fLote = (v) => Number(v).toFixed(2).replace(".", ",");
/** Quanto os robôs arriscam por trade. Vale para todas as telas. */
const PERFIS = { cauteloso: ["Cauteloso", 1, 2], equilibrado: ["Equilibrado", 2, 5], agressivo: ["Agressivo", 5, 10] };
const perfil = () => (PERFIS[store.get("perfil", "equilibrado")] ? store.get("perfil", "equilibrado") : "equilibrado");
/** "0,01 a 0,04": o volume que o robô usou. */
const volumeDe = (m) => (m?.lote_de == null ? "–" : m.lote_de === m.lote_ate ? fLote(m.lote_de) : `${fLote(m.lote_de)} a ${fLote(m.lote_ate)}`);
/** Nenhum trade coube em US$ 100: o lote mínimo arriscaria mais que o teto do perfil. */
const naoCabe = (m) => !!m && !m.trades && m.sinais > 0;
const pct = (v) => (v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(v, 1)}%`);
function linhaCurva100(curva, w = 120, h = 26) {
  if (!curva || !curva.length) return "";
  const vs = [100, ...curva.map((p) => p[1])], mn = Math.min(...vs), mx = Math.max(...vs), k = mx - mn || 1;
  const pts = vs.map((v, i) => `${((i / (vs.length - 1)) * w).toFixed(1)},${(h - ((v - mn) / k) * (h - 4) - 2).toFixed(1)}`);
  const y0 = (h - ((100 - mn) / k) * (h - 4) - 2).toFixed(1);
  const cor = vs[vs.length - 1] >= 100 ? cssVar("--green") : cssVar("--red");
  return `<line x1="0" x2="${w}" y1="${y0}" y2="${y0}" stroke="currentColor" stroke-opacity=".18" stroke-dasharray="2 2"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="${cor}" stroke-width="1.6"/>`;
}
const confCls = (c) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s/g, "");

/** Lista "Ver como". Aparece na hora com a cópia guardada neste navegador e não depende do resto da página carregar. */
function listarRobos(ops) {
  const sel = $("#ver-como"), min = ops.map(({ id, nome, tf, grupo, regras, curriculo }) => ({ id, nome, tf, grupo, regras, seis: curriculo?.janelas?.["180"]?.retorno_pct ?? null, quebrou: !!curriculo?.janelas?.["180"]?.quebrou_em })), chave = JSON.stringify(min);
  if (!ops.length || sel.dataset.chave === chave) return;
  sel.dataset.chave = chave; store.set("robos", min);
  sel.querySelectorAll("optgroup").forEach((g) => g.remove());
  const G = { lendas: "Lendas (inspirado em)", sistemas: "Sistemas", quebraram: "Quebraram a banca", referencia: "Régua" };
  const nota = (o) => (o.seis == null ? -101 : o.quebrou ? -100.5 : o.seis), fim = (o) => (o.seis == null ? "" : o.quebrou ? " · quebrou" : ` · ${pct(o.seis)}`);
  for (const [g, rot] of Object.entries(G)) {
    const og = document.createElement("optgroup"); og.label = `${rot} · resultado em 6 meses`;
    for (const o of min.filter((x) => x.grupo === g).sort((a, b) => nota(b) - nota(a))) og.append(new Option(`${o.nome} · ${o.tf}${fim(o)}`, o.id));
    sel.append(og);
  }
  sel.value = state.trader || "";
}
async function buscarRobos() {
  try { listarRobos(await api(`/api/operadores?perfil=${perfil()}`)); } catch { setTimeout(buscarRobos, 2000); }
}

async function loadOperadores() {
  let ops;
  try { ops = await api(`/api/operadores?perfil=${perfil()}`); } catch { return; }
  const primeira = !state.operadores; state.operadores = ops;
  if (primeira && state.trader && state.traderView) loadTrader();     // o painel do robô abriu antes do resultado chegar
  listarRobos(ops);
  const acaso = ops.find((o) => o.id === "acaso");
  const bateAcaso = (o, campo) => {
    const a = campo === "vivo" ? acaso?.vivo.exp_r : acaso?.curriculo?.exp_r, e = campo === "vivo" ? o.vivo.exp_r : o.curriculo?.exp_r;
    if (o.id === "acaso" || a == null || e == null) return "";
    if (e > a && e > 0) return `<span class="vs-acaso sim">bate o Acaso e lucra</span>`;
    if (e > a) return `<span class="vs-acaso nao" style="background:var(--tint-orange);color:var(--orange)">melhor que o Acaso, mas perde</span>`;
    return `<span class="vs-acaso nao">perde do Acaso</span>`;
  };
  // placar: ao vivo primeiro; sem trades ao vivo, ordena pelo currículo (quem quebrou vai para o fim)
  const nota = (o) => (o.curriculo?.quebrou_em ? -99 : o.curriculo?.retorno_pct ?? -98);
  const ord = [...ops].sort((a, b) => (b.vivo.trades ? b.vivo.retorno_pct : -999) - (a.vivo.trades ? a.vivo.retorno_pct : -999) || nota(b) - nota(a));
  const GTAG = { lendas: `<span class="gtag lenda" title="Robô inspirado nas regras públicas desse trader">inspirado</span>`,
    quebraram: `<span class="gtag quebrou" title="Repete o erro que fez esse trader/fundo quebrar na vida real">lição</span>`,
    referencia: `<span class="gtag" title="Entradas sorteadas: a régua de comparação">régua</span>`, sistemas: "" };
  const cvBanca = (cv) => !cv ? "–" : cv.quebrou_em ? `<span class="gtag quebrou">quebrou</span>` : naoCabe(cv) ? "não cabe" : pct(cv.retorno_pct);
  const P = state.periodo = state.periodo || store.get("periodo", "180");
  const seletor = `<div class="segmented" id="periodo">${[["30", "30 dias"], ["60", "60 dias"], ["90", "90 dias"], ["180", "6 meses"], ["tudo", "Tudo"]]
    .map(([v, l]) => `<button data-p="${v}" class="${v === P ? "on" : ""}">${l}</button>`).join("")}</div>`;
  const selPerfil = `<div class="segmented" id="perfil" role="group" aria-label="Quanto arriscar por trade">${Object.entries(PERFIS).map(([k, [nome, alvo]]) =>
    `<button data-k="${k}" class="${k === perfil() ? "on" : ""}" title="Mira ${alvo}% da banca por trade">${nome}</button>`).join("")}</div>`;
  const [, alvoP, tetoP] = PERFIS[perfil()];
  const tudo = store.get("placarTudo", false), N = tudo ? ops.length : 5, curto = tudo ? "" : " curto", mais = `<button type="button" class="btn-ghost" id="placar-mais">${tudo ? "Ver só os 5 primeiros" : `Ver os ${ops.length} robôs e todos os números`}</button>`;
  if (P !== "tudo") {
    // "Se eu tivesse começado com US$ 100 há N dias, seguindo cada um"
    const jan = (o) => o.curriculo?.janelas?.[P];
    const val = (o) => { const j = jan(o); return !j ? -3 : naoCabe(j) ? -2 : j.quebrou_em ? -0.5 : j.banca; };
    const ordP = [...ops].sort((a, b) => val(b) - val(a));
    $("#placar").innerHTML = `<div class="placar-top">${selPerfil}${seletor}<span class="hint" style="margin:0">Começando com <b>US$ 100</b> há ${P === "180" ? "6 meses" : P + " dias"}, mirando ${alvoP}% de risco por trade</span></div>
      ${tudo ? "" : `<p class="faltam"><b>${ops.filter((o) => val(o) > 100).length} de ${ops.length}</b> terminaram com mais de US$ 100. Estes são os 5 primeiros.</p>`}
      <table class="tbl${curto}"><thead><tr><th>Operador</th><th>US$ 100 viraram</th><th class="x">Resultado</th><th class="x">Volume</th><th class="x">Arrisca por trade</th><th class="x">Trades</th><th class="x">Acerto</th><th>Pior queda</th><th>Evolução</th></tr></thead><tbody>` +
      ordP.slice(0, N).map((o, i) => {
        const j = jan(o);
        if (!j) return `<tr data-op="${o.id}" style="cursor:pointer"><td><span class="rank">${i + 1}</span><b>${o.nome}</b> ${GTAG[o.grupo] || ""}</td><td colspan="${tudo ? 8 : 3}" class="muted">sem histórico suficiente para este período</td></tr>`;
        if (naoCabe(j)) return `<tr data-op="${o.id}" style="cursor:pointer"><td><span class="rank">–</span><b>${o.nome}</b> ${GTAG[o.grupo] || ""}</td><td colspan="${tudo ? 8 : 3}" class="muted">não cabe em US$ 100: pede uns US$ ${j.banca_ideal.toLocaleString("pt-BR")}</td></tr>`;
        return `<tr data-op="${o.id}" style="cursor:pointer"><td><span class="rank">${i + 1}</span><b>${o.nome}</b> ${GTAG[o.grupo] || ""}</td>
          <td class="num-cell ${j.quebrou_em ? "down" : j.banca >= 100 ? "up" : "down"}"><b>${j.quebrou_em ? "US$ 0 · quebrou" : usd(j.banca)}</b></td>
          <td class="x ${j.retorno_pct >= 0 ? "up" : "down"}">${pct(j.retorno_pct)}</td><td class="x">${volumeDe(j)}</td>
          <td class="x">${j.risco_medio != null ? num(j.risco_medio, 1) + "%" : "–"}</td><td class="x">${j.trades}${j.fora ? ` <small class="muted" title="${j.fora} ficaram de fora">de ${j.sinais}</small>` : ""}</td>
          <td class="x">${j.acerto != null ? Math.round(j.acerto * 100) + "%" : "–"}</td>
          <td class="${j.max_dd_pct < -30 ? "down" : ""}">${pct(j.max_dd_pct)}</td>
          <td><svg class="mini-curva" viewBox="0 0 120 26" preserveAspectRatio="none">${linhaCurva100(j.curva)}</svg></td></tr>`;
      }).join("") + `</tbody></table>${mais}
      <p class="hint" style="margin-top:12px;margin-bottom:0">Simulação no histórico real, com custos. Cada robô mira ${alvoP}% de risco, mas o lote mínimo é 0,01:
        quando o stop é longo, ele arrisca mais. Se passar de ${tetoP}% da banca, o robô deixa o trade passar ("120 de 160" = 40 ficaram de fora). Ganhar no passado não garante ganhar depois.</p>`;
    $("#periodo").addEventListener("click", (e) => { const v = e.target.dataset.p; if (v) { state.periodo = v; store.set("periodo", v); loadOperadores(); } });
  } else {
  $("#placar").innerHTML = `<div class="placar-top">${selPerfil}${seletor}<span class="hint" style="margin:0">Histórico completo de cada um, começando com <b>US$ 100</b></span></div><table class="tbl${curto}"><thead><tr><th>Operador</th><th>Ao vivo: banca</th><th>Trades ao vivo</th><th class="x">Confiança</th><th class="x">Retroativo</th><th class="x">Currículo: média/trade</th><th>Currículo: banca</th><th class="x">Pior queda</th><th class="x"></th></tr></thead><tbody>` +
    ord.slice(0, N).map((o, i) => `<tr data-op="${o.id}" style="cursor:pointer"><td><span class="rank">${i + 1}</span><b>${o.nome}</b> ${GTAG[o.grupo] || ""}</td>
      <td class="${o.vivo.retorno_pct > 0 ? "up" : o.vivo.retorno_pct < 0 ? "down" : ""}">${usd(o.vivo.banca)} <small>${o.vivo.trades ? pct(o.vivo.retorno_pct) : ""}</small></td>
      <td>${o.vivo.trades}</td><td class="x"><span class="conf ${confCls(o.confianca)}">${o.confianca}</span></td>
      <td class="x muted">${o.retro?.trades ? `${pct(o.retro.retorno_pct)} <small>${o.retro.trades} trades</small>` : "–"}</td>
      <td class="x ${(o.curriculo?.exp_r ?? 0) > 0 ? "up" : "down"}">${o.curriculo ? signed(o.curriculo.exp_r) + "x" : "–"}</td>
      <td class="${(o.curriculo?.retorno_pct ?? 0) > 0 ? "up" : "down"}">${cvBanca(o.curriculo)}</td>
      <td class="x ${(o.curriculo?.max_dd_pct ?? 0) < -40 ? "down" : ""}">${o.curriculo ? pct(o.curriculo.max_dd_pct) : "–"}</td>
      <td class="x">${bateAcaso(o, o.vivo.trades >= 30 ? "vivo" : "curriculo")}</td></tr>`).join("") + `</tbody></table>${mais}
    <p class="hint" style="margin-top:12px;margin-bottom:0"><b>Retroativo</b>: trades calculados depois, pelo histórico, de quando o servidor estava desligado. Não contam no resultado ao vivo. Ordem: resultado ao vivo; enquanto ninguém operou ao vivo, vale a banca do currículo (quem quebrou vai para o fim).
      "Pior queda" é o maior tombo da banca no caminho: acima de 40%, pouca gente aguenta na vida real. Currículos de períodos diferentes não são exatamente comparáveis.</p>`;
    $("#periodo").addEventListener("click", (e) => { const v = e.target.dataset.p; if (v) { state.periodo = v; store.set("periodo", v); loadOperadores(); } });
  }

  $("#placar-mais").addEventListener("click", () => { store.set("placarTudo", !tudo); loadOperadores(); });
  $("#perfil").addEventListener("click", (e) => { const k = e.target.dataset.k; if (k) { store.set("perfil", k); loadOperadores(); if (state.trader) loadTrader(); } });

  const GRUPOS = [["lendas", "Lendas do mercado", "Robôs inspirados nas regras públicas de traders famosos. É o estilo deles, não eles."],
    ["sistemas", "Sistemas do Brooks", "Técnicas que testamos aqui (Al Brooks, sessões, reversão)."],
    ["quebraram", "Quebraram a banca", "Repetem o erro que destruiu cada um. Estão aqui como lição: veja como parecem bons até não serem."],
    ["referencia", "Régua", "O Acaso: sem técnica nenhuma."]];
  const card = (o) => {
    const usaVivo = o.vivo.curva.length >= 2;
    const curva = usaVivo ? o.vivo.curva : o.curriculo?.curva;
    const pos = o.abertos.length ? `<div class="op-status ativo">Em posição: ${o.abertos.map((t) => `${t.dir === 1 ? "▲" : "▼"} ${t.ativo}`).join(" · ")}</div>`
      : o.pendentes.length ? `<div class="op-status ativo">Ordem armada: ${o.pendentes.map((t) => `${t.dir === 1 ? "▲" : "▼"} ${t.ativo} em ${t.entrada}`).join(" · ")}</div>`
      : `<div class="op-status">Aguardando o próximo gatilho</div>`;
    return `<article class="op-card" data-op="${o.id}">
      <div class="op-top"><div><div class="op-nome">${o.nome}</div><div class="op-estilo">${o.estilo} · ${o.tf}</div></div></div>
      <div class="op-banca"><span class="num-xl">${usd(o.vivo.banca)}</span><span class="${o.vivo.retorno_pct >= 0 ? "up" : "down"}">${o.vivo.trades ? pct(o.vivo.retorno_pct) : "ao vivo desde " + new Date(o.inicio * 1000).toLocaleDateString("pt-BR")}</span></div>
      <svg class="op-spark" viewBox="0 0 300 46" preserveAspectRatio="none">${linhaCurva(curva)}</svg>
      <div class="op-linha"><span>${usaVivo ? "Curva ao vivo" : `Curva do currículo (${o.curriculo?.dias ?? 0} dias)`}</span><span class="conf ${confCls(o.confianca)}">${o.vivo.trades} trades ao vivo</span></div>
      ${o.retro?.trades ? `<div class="op-linha"><span>Retroativo (não conta)</span><b>${o.retro.trades} trades · ${signed(o.retro.exp_r)}x · ${pct(o.retro.retorno_pct)}</b></div>` : ""}
      <div class="op-linha"><span>Volume por trade</span><b>${naoCabe(o.curriculo?.janelas?.["180"] || o.curriculo) ? `não cabe, pede US$ ${(o.curriculo.janelas?.["180"] || o.curriculo).banca_ideal.toLocaleString("pt-BR")}` : `${volumeDe(o.curriculo?.janelas?.["180"] || o.curriculo)} lote`}</b></div>
      <div class="op-linha"><span>Currículo</span><b>${o.curriculo ? `${o.curriculo.trades} trades · ${signed(o.curriculo.exp_r)}x · ${cvBanca(o.curriculo)}` : "calculando…"}</b></div>
      <div class="op-linha"><span>Acerto · pior queda (currículo)</span><b>${o.curriculo?.acerto != null ? Math.round(o.curriculo.acerto * 100) + "%" : "–"} · ${o.curriculo ? pct(o.curriculo.max_dd_pct) : "–"}</b></div>
      <div class="janelas">${[["30", "30d"], ["60", "60d"], ["90", "90d"], ["180", "6m"]].map(([k, l]) => {
        const j = o.curriculo?.janelas?.[k];
        const v = !j || naoCabe(j) ? "–" : j.quebrou_em ? "quebrou" : `${Math.round(j.banca)}`;
        const cls = !j || naoCabe(j) ? "" : j.quebrou_em || j.banca < 100 ? "down" : "up";
        return `<div><small>${l}</small><b class="${cls}">${v}</b></div>`;
      }).join("")}<div class="jl"><small>US$ 100</small><b>viraram</b></div></div>
      ${o.curriculo?.quebrou_em ? `<div class="op-status" style="background:var(--tint-red);color:var(--red)">Quebrou a banca em ${new Date(o.curriculo.quebrou_em * 1000).toLocaleDateString("pt-BR")}${o.curriculo.maior_risco > 5 ? ` · chegou a arriscar ${num(o.curriculo.maior_risco, 0)}% da banca num trade` : ""}</div>` : pos}
      </article>`;
  };
  $("#op-cards").innerHTML = GRUPOS.map(([g, titulo, sub]) => {
    const lista = ord.filter((o) => o.grupo === g);
    return lista.length ? `<div data-painel="robos:${g}"><div class="grupo-h"><p class="hint">${sub}</p></div><div class="op-grid">${lista.map(card).join("")}</div></div>` : "";
  }).join("");
  abrirAba("robos", store.get("aba.robos", "placar"));

  // central: quem está entrando agora
  const ent = ops.flatMap((o) => [...o.abertos.map((t) => ({ o, t, tipo: "em posição" })), ...o.pendentes.map((t) => ({ o, t, tipo: "ordem armada" }))]);
  $("#op-entradas").innerHTML = ent.length ? ent.map(({ o, t, tipo }) => `<div class="entrada-op">
      <span><b>${o.nome}</b><br><small class="muted">${tipo} · ${t.dir === 1 ? "▲ compra" : "▼ venda"} ${t.ativo} em ${t.entrada}</small></span>
      <span class="conf ${confCls(o.confianca)}">${o.vivo.trades} ao vivo · ${o.curriculo ? signed(o.curriculo.exp_r) + "x" : "–"}</span></div>`).join("")
    : `<div class="empty">Nenhum operador em posição agora.<small>Eles operam sozinhos quando o mercado abrir.</small></div>`;
}

/** Trades simulados dos últimos 6 meses: lote, risco e banca vêm prontos do servidor. */
function tabelaTrades6m(trades) {
  if (!trades.length) return `<div class="empty">Nenhum trade nos últimos 6 meses.</div>`;
  const ver = trades.slice(0, 120);
  return `<div class="trades-scroll"><table class="tbl"><thead><tr><th>Entrada</th><th>Par</th><th>Lado</th><th>Preço</th><th>Lote</th><th>Arriscou</th><th>Resultado</th><th>Banca</th></tr></thead><tbody>` +
    ver.map((t) => {
      const ini = `<td>${fmtFull(t.entrada_t)}</td><td>${t.ativo}</td><td>${t.dir === 1 ? "▲ compra" : "▼ venda"}</td><td>${t.entrada}</td>`;
      if (!t.cabe) return `<tr class="muted">${ini}<td>–</td><td colspan="3">${t.risco ? `não entrou: ${fLote(t.lote)} arriscaria ${usd(t.risco)}` : "não entrou: banca zerada"}</td></tr>`;
      return `<tr>${ini}<td>${fLote(t.lote)}</td><td>${usd(t.risco)} <small class="muted">${num(t.risco_pct, 1)}%</small></td>
        <td class="${t.lucro > 0 ? "up" : "down"}">${t.lucro > 0 ? "+" : ""}${usd(t.lucro)}</td><td>${t.banca === 0 ? "quebrou" : usd(t.banca)}</td></tr>`;
    }).join("") + `</tbody></table></div><p class="hint" style="margin-top:8px">${ver.length < trades.length ? `Os ${ver.length} mais recentes de ${trades.length}. ` : ""}A banca é a do momento em que cada trade fechou.</p>`;
}
/** Os três perfis lado a lado, nos mesmos 6 meses. */
function htmlPerfis(c) {
  if (!c) return "";
  return `<div class="grid-chips perfis3">${Object.entries(PERFIS).map(([k, [nome, alvo]]) => { const j = c[k]; return `<div class="chip"><small>${nome}, mira ${alvo}%${k === perfil() ? " (em uso)" : ""}</small>
    <b class="${naoCabe(j) ? "" : j.quebrou_em || j.banca < 100 ? "down" : "up"}">${naoCabe(j) ? "não cabe" : j.quebrou_em ? "quebrou" : usd(j.banca)}</b>${j.trades ? `<small>pior queda ${pct(j.max_dd_pct)}</small>` : ""}</div>`; }).join("")}</div>`;
}
/** Quanto ele opera, em palavras. */
function textoVolume(m) {
  if (!m?.sinais) return "";
  const ideal = `US$ ${(m.banca_ideal ?? 0).toLocaleString("pt-BR")}`;
  if (naoCabe(m)) return `Ele não consegue operar com US$ 100. O stop é longo, e até o menor lote (0,01) arriscaria mais de ${m.teto}% da banca. Para arriscar ${m.alvo}%, precisaria de uns ${ideal}.`;
  return `Opera ${volumeDe(m)} lote, arriscando ${num(m.risco_medio, 1)}% da banca em média e ${num(m.maior_risco, 1)}% no maior.`
    + (m.fora ? ` Deixou passar ${m.fora} de ${m.sinais} trades que não cabiam na banca.` : "")
    + (m.banca_ideal > 130 ? ` Para arriscar só ${m.alvo}%, precisaria de uns ${ideal}.` : "")
    + (m.alvo === 1 && Math.abs(m.exato_pct - m.retorno_pct) >= 5 ? ` Com uma banca grande, arriscando ${m.alvo}% certinho em todos os trades, o resultado seria ${pct(m.exato_pct)}.` : "");
}

const projecaoDia = criarProjecaoDia({ api, store, usd, num, pct, fmtFull, linhaCurva100 });
async function abrirOperador(id) {
  let o;
  try { o = await api(`/api/operadores/${id}?perfil=${perfil()}`); } catch { return; }
  const cv = o.curriculo || {};
  const linhasDe = (aoVivo) => (o.trades || []).filter((t) => !!t.ao_vivo === aoVivo).slice(0, 40).map((t) => `<tr><td>${fmtFull(t.entrada_t)}</td><td>${t.dir === 1 ? "▲" : "▼"} ${t.ativo}</td>
    <td>${t.entrada}</td><td>${t.cabe ? fLote(t.lote) : "–"}</td><td>${!t.cabe ? `<span class="muted">não coube</span>` : t.status === "fechado" ? `<span class="${t.lucro > 0 ? "up" : "down"}">${t.lucro > 0 ? "+" : ""}${usd(t.lucro)}</span>` : `<span class="muted">em aberto</span>`}</td></tr>`).join("");
  const tabelaReg = (linhas) => `<table class="tbl"><thead><tr><th>Entrada</th><th>Ativo</th><th>Preço</th><th>Lote</th><th>Resultado</th></tr></thead><tbody>${linhas}</tbody></table>`;
  const linhas = linhasDe(true), linhasRetro = linhasDe(false);
  $("#op-detalhe-corpo").innerHTML = `
    <div class="op-top"><div><div class="op-nome" style="font-size:22px">${o.nome}</div><div class="op-estilo">${o.estilo} · ${o.tf} · ${o.ativos.join(", ")}</div></div></div>
    ${o.bio ? `<div class="bio"><b>Quem foi</b><p>${o.bio}</p></div>` : ""}
    <div class="bio"><b>${o.grupo === "lendas" ? "Regras deste robô (inspiradas no estilo)" : o.grupo === "quebraram" ? "O erro que este robô repete" : "Regras"}</b><p>${o.regras}</p></div>
    <div class="tile-h">Ao vivo (desde ${new Date(o.inicio * 1000).toLocaleDateString("pt-BR")})</div>
    <div class="grid-chips">
      <div class="chip"><small>Banca</small><b>${usd(o.vivo.banca)}</b></div>
      <div class="chip"><small>Trades</small><b>${o.vivo.trades}</b></div>
      <div class="chip"><small>Acerto</small><b>${o.vivo.acerto != null ? Math.round(o.vivo.acerto * 100) + "%" : "–"}</b></div>
      <div class="chip"><small>Média/trade</small><b>${o.vivo.exp_r != null ? signed(o.vivo.exp_r) + "x" : "–"}</b></div></div>
    <div class="tile-h" style="margin-top:18px">Se tivesse começado com US$ 100 (simulação)</div>
    <div class="grid-chips">${[["30", "há 30 dias"], ["60", "há 60 dias"], ["90", "há 90 dias"], ["180", "há 6 meses"]].map(([k, l]) => {
      const j = cv.janelas?.[k];
      return `<div class="chip"><small>${l}</small><b class="${!j || naoCabe(j) ? "" : j.quebrou_em || j.banca < 100 ? "down" : "up"}">${!j ? "sem dados" : naoCabe(j) ? "não cabe" : j.quebrou_em ? "quebrou" : usd(j.banca)}</b>
        ${j?.trades ? `<small>${j.trades} trades · pior queda ${pct(j.max_dd_pct)}</small>` : ""}</div>`;
    }).join("")}</div>
    <svg class="op-spark" style="height:90px" viewBox="0 0 300 90" preserveAspectRatio="none">${linhaCurva((cv.janelas?.["180"] || cv).curva, 300, 90)}</svg>
    <div class="tile-h" style="margin-top:18px">Monte a sua projeção</div>
    <div id="proj-dia"></div>
    <div class="tile-h" style="margin-top:18px">Com quanto ele opera</div>
    <p class="hint">${textoVolume(cv.janelas?.["180"] || cv)}</p>
    <div class="tile-h" style="margin-top:18px">US$ 100 há 6 meses, em cada perfil</div>
    ${htmlPerfis(cv.comparar)}
    ${o.longo ? `<div class="tile-h" style="margin-top:18px">Teste longo, desde ${o.longo.desde}</div><p class="hint">${escapeHtml(o.longo.txt)}</p>` : ""}
    <div class="tile-h" style="margin-top:18px">Como ele operou nos últimos 6 meses (simulação)</div>
    ${tabelaTrades6m(cv.ultimos_trades || [])}
    <div class="tile-h" style="margin-top:18px">Calendário (US$ por dia, na banca de US$ 100)</div>
    <div id="cal-op"></div>
    <div class="tile-h" style="margin-top:18px">Trades ao vivo</div>
    ${linhas ? tabelaReg(linhas)
      : `<div class="empty">Ainda não operou ao vivo. Ele começa sozinho quando aparecer o gatilho dele com o mercado aberto.</div>`}
    ${linhasRetro ? `<div class="tile-h" style="margin-top:18px">Trades retroativos (não contam no ao vivo)</div>
    <p class="hint">Calculados depois, pelo histórico, de quando o servidor estava desligado. ${o.retro?.trades ?? 0} fechados${o.retro?.trades ? `, média de ${signed(o.retro.exp_r)}x por trade` : ""}. Mostrando até 40.</p>
    ${tabelaReg(linhasRetro)}` : ""}`;
  projecaoDia($("#proj-dia"), id);
  state.calOp = null;
  const desenharCalOp = () => {
    const el = $("#cal-op");
    el.innerHTML = calendarioOperador(cv, o.trades);
    navCal(el, (d) => {
      if (d === 0) state.calOp = null;
      else { const x = new Date(state.calOp.a, state.calOp.m + d, 1); state.calOp = { a: x.getFullYear(), m: x.getMonth() }; }
      desenharCalOp();
    });
  };
  desenharCalOp();
  if (!$("#op-detalhe").open) $("#op-detalhe").showModal();
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-op]");
  if (el) abrirOperador(el.dataset.op);
});

// =====================================================================
// Alertas, legenda, conexão, ajustes
// =====================================================================
let audioCtx;
function beep(hz = 880) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") { if (!navigator.userActivation?.hasBeenActive) return; audioCtx.resume(); }
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    o.frequency.value = hz; g.gain.value = 0.08;
    o.start(); o.stop(audioCtx.currentTime + 0.18);
  } catch { /* sem áudio */ }
}
function alertar(titulo, corpo) {
  if (!state.alertas) return;
  beep();
  try { if (window.Notification && Notification.permission === "granted") new Notification(titulo, { body: corpo }); } catch { /* sem notificação */ }
}

const TIPO_LABEL = { alta_forte: "barra forte de alta", alta: "barra de alta", doji: "barra indecisa", baixa: "barra de baixa", baixa_forte: "barra forte de baixa" };
function updateLegend(b) {
  if (!b) { $("#legend").innerHTML = ""; return; }
  const f = state.feats.get(b.time);
  $("#legend").innerHTML = `<b>${fmtFull(b.time)}</b> · A ${b.open.toFixed(state.digits)} · M ${b.high.toFixed(state.digits)} · m ${b.low.toFixed(state.digits)} · F ${b.close.toFixed(state.digits)}${f ? ` · ${TIPO_LABEL[f.tipo]}` : ""}`;
}
chart.subscribeCrosshairMove((p) => updateLegend(p.time ? state.bars.find((x) => x.time === p.time) : null));

async function refreshStatus(path = "/api/status", opts) {
  let s;
  try { s = await api(path, opts); } catch { $("#status").textContent = "servidor offline"; $("#conn-dot").className = "dot warn"; state.conexao = null; renderDecisao(); return; }
  // outra corretora no MT5: os preços da tela são da antiga, começa de novo
  if (s.fonte === "MT5" && s.conectado && s.servidor) { if (state.servidor && state.servidor !== s.servidor) return location.reload(); state.servidor = s.servidor; }
  state.conexao = s;
  if (s.moeda) state.moeda = s.moeda;
  // conta real no Mac: o painel só analisa, então somem os botões que mexem em ordem
  document.body.classList.toggle("so-leitura", !!s.so_leitura);
  drawings.onMudar = s.so_leitura ? null : mudarNoGrafico; drawings.onFechar = s.so_leitura ? null : fecharNoGrafico;
  const casa = (s.corretora ?? "").replace(/\s*(\(.*|Ltd\.?|Limited|LLC|Inc\.?)\s*.*$/i, "").trim();
  const dot = $("#conn-dot");
  if (s.fonte === "DEMO" || !s.conectado) { dot.className = "dot warn"; $("#status").textContent = "MT5 desconectado"; }
  else if (s.tipo_conta === "REAL") { dot.className = "dot real"; $("#status").textContent = `CONTA REAL${casa ? ` · ${casa}` : ""}`; dot.parentElement.title = s.so_leitura ? "Conta real: aqui o ForexVybe só analisa, não envia ordens" : ""; }
  else { dot.className = "dot ok"; $("#status").textContent = `Conta demo${casa ? ` · ${casa}` : ""}`; dot.parentElement.title = `Conectado ao MetaTrader 5, conta demo da ${s.corretora ?? "corretora"}`; }
  $("#account").innerHTML = s.fonte === "DEMO" ? `<span>Fonte</span><span>${escapeHtml(s.mensagem)}</span>`
    : `<span>Corretora</span><span>${escapeHtml(s.corretora ?? "-")}</span><span>Conta</span><span>${s.conta ?? "-"} · ${s.tipo_conta ?? "-"}</span><span>Servidor</span><span>${escapeHtml(s.servidor ?? "-")}</span><span>Saldo</span><span>${money(s.saldo)}</span>`;
  renderDecisao();
}

async function initAjustes() {
  initTg(); refreshCopia(); setInterval(refreshCopia, 10 * 60000);
  $("#copia-baixar").addEventListener("click", () => setTimeout(refreshCopia, 1500));
  const a = await api("/api/acesso").catch(() => ({}));
  if (a.link) $("#acesso-link").textContent = a.link; else $("#acesso-sec").style.display = "none";
  const liga = (id, key, fn) => {
    const el = $(id); el.checked = state.op[key];
    el.addEventListener("change", () => { state.op[key] = el.checked; store.set("op", state.op); fn(); });
  };
  liga("#op-ctx", "ctx", loadCtx);
  liga("#op-ima", "ima", () => { drawings.magnet = state.op.ima; barra.pintar(); });
  document.querySelectorAll("#tema button").forEach((b) => b.addEventListener("click", () => {
    state.tema = b.dataset.v; store.set("tema", state.tema); aplicarTema(); treino.tema(); refreshBanca(); renderSinais();
  }));
}

// =====================================================================
// Navegação e controles
// =====================================================================
function setSymbol(s) {
  s = s.trim().toUpperCase();
  if (!s || s === state.symbol) return;
  if (abas.irPara(s)) return;
  irGrafico(s, state.tf); abas.mudou();
}
/** Mostra este par neste tempo. */
function irGrafico(s, tf) {
  const outro = s !== state.symbol;
  if (outro) { calculadora.limpar(); state.symbol = s; boleta.trocouPar(); if (state.noticia) tirarNoticia(); store.set("symbol", s); state.spread = null; }
  state.tf = tf; store.set("tf", tf); load();
}
function setTf(tf) { irGrafico(state.symbol, tf); abas.mudou(); }
$("#tfs").innerHTML = TFS.map((t) => `<button data-tf="${t}" style="--tf:${COR_TF[t]}" title="Desenhos feitos no ${t} saem nesta cor">${t}</button>`).join("");
$("#tfs").addEventListener("click", (e) => { const tf = e.target.dataset.tf; if (tf) setTf(tf); });
const busca = criarBusca({ $, escapeHtml, tempos: TFS, paginas: [["central", "Gráfico"], ["tendencias", "Tendências"], ["moedas", "Moedas"], ["noticias", "Notícias"], ["dia", "Diário"], ["projecao", "Projeção"], ["treino", "Treino"], ["operadores", "Robôs"], ["stats", "Testes"], ["ajustes", "Ajustes"]],
  pares: () => [...(state.pares || []), ...(state.symbols || []).filter((s) => !state.pares?.includes(s))],
  cotacao: (s) => { const p = document.querySelector(`.pair[data-s="${s}"]`), v = p?.querySelector(".p-var"); return p ? { preco: p.querySelector(".p-px").textContent, var: v.textContent, sobe: v.classList.contains("up") } : null; },
  irPar: (s) => { setSymbol(s); location.hash = "central"; }, irTf: (t) => { setTf(t); location.hash = "central"; }, irPagina: (p) => { location.hash = p; } });
const abas = criarAbas({ $, store, escapeHtml, money, state, indicadores, ir: irGrafico, escolherPar: (f) => busca.abrir("", f) });
$("#symbol").addEventListener("click", () => busca.abrir());
$("#btn-busca").addEventListener("click", () => busca.abrir());
const pintaLado = () => { const f = store.get("semLado", false); $(".term").classList.toggle("sem-lado", f); $("#btn-lado").setAttribute("aria-pressed", String(!f)); };
$("#btn-lado").addEventListener("click", () => { const doca = cartoes.filter((c) => !c.hidden); doca.forEach((c) => c.dispatchEvent(new Event("fechar"))); if (doca.length && store.get("semLado", false)) return; store.set("semLado", !store.get("semLado", false)); pintaLado(); });
pintaLado();
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); busca.abrir(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, select, textarea, dialog")) return;
  if (e.key === "/") { e.preventDefault(); busca.abrir(); return; }
  if (!$("#page-central").classList.contains("on")) return;
  if (TFS[+e.key - 1]) setTf(TFS[+e.key - 1]);
  else if (e.key.toLowerCase() === "f") $("#btn-lado").click();
  else if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); busca.abrir(e.key.toUpperCase()); }
});

const treino = criarTreino({ LWC, api, num, signed, escapeHtml, cssVar, pipSize, $, coresVela });
const projecao = criarProjecao({ $, money, num, store, conta: () => {
  const b = state.banca, a = b?.risco_aberto?.ativos?.find((x) => x.valor_pip && x.volume && /^[A-Z]{3}USD$/.test(x.symbol) && Math.abs(x.liquido) === x.volume);
  return { banca: b?.conta?.patrimonio, take: b?.config.stop_win_dia_pct, loss: b?.config.stop_loss_dia_pct, moeda: simbolo(), lote: ["USD", "EUR"].includes(state.moeda), pipMinimo: a ? (a.valor_pip / a.volume) * 0.01 : null };
} });
const boleta = criarBoleta({ state, $, api, num, money, store, depois: () => refreshBanca(), previa: mostrarPrevia });
function avisoOp(r) {
  const el = $("#op-aviso");
  el.textContent = r.txt; el.classList.toggle("ruim", !r.ok); el.hidden = false;
  clearTimeout(state.opAviso); state.opAviso = setTimeout(() => { el.hidden = true; }, r.ok ? 2500 : 7000);
}
// puxar o stop ou o take no gráfico: só vai para o MT5 quando você solta
async function mudarNoGrafico(p, qual, preco) { avisoOp(await boleta.mudar(p.ticket, qual, preco)); }
// o × na etiqueta da operação: um clique fecha ela inteira, sem segunda pergunta
// cursor na posição do gráfico acende a linha dela embaixo, e o contrário também
drawings.onDestaque = (ticket) => {
  marcarPos(ticket);
  const l = $("#op-posicoes .pos.viva"); let c = l?.parentElement;
  while (c && c !== document.body && !(c.scrollHeight > c.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(c).overflowY))) c = c.parentElement;
  if (!l || !c || c === document.body) return;
  const a = l.getBoundingClientRect(), b = c.getBoundingClientRect();
  if (a.top < b.top) c.scrollTop -= b.top - a.top; else if (a.bottom > b.bottom) c.scrollTop += a.bottom - b.bottom;
};
$("#op-posicoes").addEventListener("mouseover", (e) => { const l = e.target.closest(".pos"); drawings._destMouse = null; drawings.destaque = l ? +l.dataset.tk : null; marcarPos(drawings.destaque); });
$("#op-posicoes").addEventListener("mouseleave", () => { drawings.destaque = null; marcarPos(null); });
async function fecharNoGrafico(ticket) { avisoOp(await boleta.encerrar(ticket)); }
// a boleta e a conta de lote ficam ao lado do gráfico, uma de cada vez, no lugar das abas
const cartoes = [$("#boleta-card"), $("#calc-card")];
const olhaDoca = new MutationObserver((ms) => {
  for (const m of ms) if (!m.target.hidden) for (const c of cartoes) if (c !== m.target && !c.hidden) c.dispatchEvent(new Event("fechar"));
  const aberta = cartoes.some((c) => !c.hidden), antes = !$("#doca").hidden;
  $("#doca").hidden = !aberta; $(".term").classList.toggle("operando", aberta);
  if (aberta && !antes && innerWidth <= 1000) scrollTo({ top: 0 });
});
for (const c of cartoes) olhaDoca.observe(c, { attributes: true, attributeFilter: ["hidden"] });      // só os cartões: a própria #doca muda aqui dentro
const tendencias = criarTendencias({ $, api, num, store, escapeHtml, abrirPar: (s) => { location.hash = "central"; setSymbol(s); } });
const moedas = criarMoedas({ $, api, num, store, escapeHtml, abrirPar: (s) => { location.hash = "central"; setSymbol(s); } });
/** Projeção de uma notícia: até onde o preço costuma andar em 1 hora, para cima e para baixo, saindo do preço de agora. */
function verNoticia(e, r, s) {
  location.hash = "central"; setSymbol(s);
  if (["H4", "D1", "W1"].includes(state.tf)) setTf("M15");
  const medido = r?.h1 != null, pips = medido ? r.h1 : r?.normal60;
  state.noticia = pips ? { symbol: s, time: e.time, nome: e.nome, moeda: e.moeda, dist: pips * r.pip, pips, medido, lado: r.lado, efeito: e.fala ? 0 : e.efeito || 0, fala: e.fala } : null;
  const f = $("#nt-faixa"); f.hidden = false;
  f.innerHTML = pips ? `<b>${escapeHtml(e.nome)}</b> ${fmtFull(e.time).slice(-5)} · ${medido ? `costuma andar ${num(pips, 0)} pips em 1 hora` : `o normal nessa hora é ${num(pips, 0)} pips; com a notícia pode ser mais`} <button type="button" class="link">Tirar</button>`
    : `Não consegui medir essa notícia no ${s}. <button type="button" class="link">Tirar</button>`;
  atualizarSistema();
}
const tirarNoticia = () => { state.noticia = null; $("#nt-faixa").hidden = true; atualizarSistema(); };
$("#nt-faixa").addEventListener("click", (e) => { if (e.target.closest("button")) tirarNoticia(); });
const noticias = criarNoticias({ $, api, num, store, escapeHtml, verNoGrafico: verNoticia,
  // as moedas dos pares que você operou nos últimos 120 dias, mais a do gráfico aberto
  minhas: () => [...new Set([state.symbol, ...(state.hist?.trades || []).map((t) => t.symbol)].flatMap((s) => [s.slice(0, 3), s.slice(3, 6)]).filter((m) => m !== "XAU"))] });
const PAGINAS = ["central", "tendencias", "moedas", "noticias", "dia", "projecao", "treino", "operadores", "stats", "ajustes"];
function irPara(page) {
  document.querySelectorAll("[data-page]").forEach((b) => b.classList.toggle("on", b.dataset.page === page));
  document.querySelectorAll(".page").forEach((p) => p.classList.toggle("on", p.id === "page-" + page));
  store.set("page", page);
  if (page === "treino") treino.abrir(); else treino.sairDaPagina();
  if (page === "dia") refreshHistorico();
  if (page === "projecao") projecao.abrir();
  if (page === "tendencias") tendencias.abrir();
  if (page === "moedas") moedas.abrir();
  if (page === "noticias") noticias.abrir();
  $("#main").scrollTop = 0;
  if (page === "operadores") loadOperadores();
  if (page === "stats") { loadPesquisas(); loadForward(); renderStats(); }
}
document.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", () => { location.hash = b.dataset.page; }));
addEventListener("hashchange", () => { const p = location.hash.slice(1); if (PAGINAS.includes(p)) irPara(p); });

const btnAl = $("#btn-alertas");
const pintaAlertas = () => {
  btnAl.setAttribute("aria-label", state.alertas ? "Alertas sonoros ligados" : "Alertas sonoros desligados"); btnAl.setAttribute("aria-pressed", String(state.alertas)); btnAl.classList.toggle("on", state.alertas);
  btnAl.title = state.alertas ? "Alertas sonoros LIGADOS (clique para desligar)" : "Alertas sonoros desligados (clique para ligar)";
};
pintaAlertas();
btnAl.addEventListener("click", async () => {
  state.alertas = !state.alertas; store.set("alertas", state.alertas); pintaAlertas();
  if (state.alertas) { beep(); try { if (window.Notification && Notification.permission === "default") await Notification.requestPermission(); } catch { /* */ } }
});
$("#btn-ajuda").addEventListener("click", () => $("#ajuda").showModal());

barra = criarBarra({ $, drawings, store, cores: COLORS, par: () => state.symbol, ima: () => $("#op-ima").click() });
drawings.textoHora = (t) => fmtFull(t);
drawings.onLevar = (it) => boleta.preencher({ dir: it.dir, entrada: it.p1.price, stop: Math.abs(it.p1.price - it.stop) / pipSize(state.symbol, state.digits), take: Math.abs(it.p2.price - it.p1.price) / pipSize(state.symbol, state.digits) });
$("#reconnect").addEventListener("click", async () => {
  $("#status").textContent = "conectando…";
  await refreshStatus("/api/reconectar", { method: "POST" }); await initPares(); load();
});

// =====================================================================
// Início
// =====================================================================
const qs = new URLSearchParams(location.search);
if (qs.get("ver") != null) { state.trader = qs.get("ver"); store.set("trader", state.trader); }
if (qs.get("sym")) { state.symbol = qs.get("sym").toUpperCase(); store.set("symbol", state.symbol); }
abas.iniciar();
if (qs.get("camadas") === "todas") { for (const [k] of CAMADAS) state.op[k] = !["cores"].includes(k); store.set("op", state.op); montarCamadas(); }
const temaUrl = qs.get("tema");
if (["auto", "dark", "light"].includes(temaUrl)) { state.tema = temaUrl; store.set("tema", temaUrl); }
aplicarTema();
const hashOp = location.hash.startsWith("#op=") ? location.hash.slice(4) : null;
const hashPage = hashOp ? "operadores" : location.hash.replace("#", "");
irPara(PAGINAS.includes(hashPage) ? hashPage : store.get("page", "central"));
listarRobos(store.get("robos", [])); buscarRobos();
tick1s();
setInterval(tick1s, 1000);
await refreshStatus();
setInterval(refreshStatus, 15000);
await initAjustes();
await initPares();
await load();
refreshBanca();
setInterval(refreshBanca, 3000);
refreshHistorico();
loadOperadores();
setInterval(loadOperadores, 30000);
loadCalendario();
setInterval(loadCalendario, 30 * 60 * 1000);
if (hashOp) abrirOperador(hashOp);
setInterval(loadCtx, 60000);
if (!store.get("viuAjuda2", false)) { $("#ajuda").showModal(); store.set("viuAjuda2", true); }
