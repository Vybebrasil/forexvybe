// Treino com replay: um trecho antigo do mercado, barra por barra, sem mostrar o futuro nem a data.
const PARES = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "XAUUSD"];
const TEMPOS = ["M5", "M15", "H1", "H4", "D1"];
const CHAVE = "brooks.treino";

export function criarTreino({ LWC, api, num, signed, escapeHtml, cssVar, pipSize, $, coresVela }) {
  let chart, serie, media, linhas = [], s = null, placar = null, auto = null, ocupado = false, msg = "";
  const fila = () => { try { return JSON.parse(localStorage.getItem(CHAVE + ".fila")) || []; } catch { return []; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } };
  const hora = (t) => { const d = new Date(t * 1000); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const rotuloT = (t) => (s?.fim ? new Date(t * 1000).toLocaleDateString("pt-BR") + (s.tf === "D1" ? "" : " " + hora(t)) : s?.tf === "D1" || s?.tf === "H4" ? "" : hora(t));
  const pip = () => pipSize(s.symbol, s.digits);
  const atual = () => s.bars[s.i];

  function montarGrafico() {
    if (chart) return;
    chart = LWC.createChart($("#tr-chart"), {
      autoSize: true, layout: { background: { color: "transparent" }, fontSize: 11 },
      crosshair: { mode: LWC.CrosshairMode.Normal }, rightPriceScale: { scaleMargins: { top: 0.1, bottom: 0.08 } },
      timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 14, tickMarkFormatter: rotuloT },
      localization: { timeFormatter: rotuloT, locale: "pt-BR" },
    });
    serie = chart.addCandlestickSeries({ priceLineVisible: false });
    media = chart.addLineSeries({ color: "#ff9f0a", lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    chart.subscribeClick((p) => {
      if (!s || s.fim || s.pos || !p.point) return;
      const preco = serie.coordinateToPrice(p.point.y), c = atual().close;
      if (preco == null || preco === c) return;
      s.lado = preco < c ? 1 : -1;
      s.stopPips = Math.max(minStop(), Math.round((Math.abs(preco - c) / pip()) * 10) / 10);
      msg = ""; salvarSessao(); pintar();
    });
    tema();
  }
  function tema() {
    if (!chart) return;
    const sep = cssVar("--sep");
    chart.applyOptions({ layout: { textColor: cssVar("--label-2") }, grid: { vertLines: { color: "transparent" }, horzLines: { color: sep } }, rightPriceScale: { borderColor: sep }, timeScale: { borderColor: sep } });
    serie.applyOptions(coresVela());
  }

  const minStop = () => Math.ceil(((2 * s.custo) / pip()) * 10) / 10;       // stop menor que 2x o custo não ensina nada
  function atr() {
    let a = 0;
    for (let k = s.i - 13; k <= s.i; k++) a += Math.max(s.bars[k].high - s.bars[k].low, Math.abs(s.bars[k].high - s.bars[k - 1].close), Math.abs(s.bars[k].low - s.bars[k - 1].close)) / 14;
    return a;
  }
  const salvarSessao = () => guardar(CHAVE, s);

  function carregarSerie() {
    const f = { priceFormat: { type: "price", precision: s.digits, minMove: 1 / 10 ** s.digits } };
    serie.applyOptions(f); media.applyOptions(f);
    let e = s.bars[0].close;
    s.ema = s.bars.map((b) => ({ time: b.time, value: (e = (b.close * 2) / 21 + e * (19 / 21)) }));
    serie.setData(s.bars.slice(0, s.i + 1));
    media.setData(s.ema.slice(0, s.i + 1));
    chart.timeScale().setVisibleLogicalRange({ from: s.i - 90, to: s.i + 14 });
  }

  async function nova() {
    if (ocupado || s?.pos) return;
    parar(); ocupado = true; msg = "Sorteando um trecho do histórico…"; pintar();
    try {
      const d = await api(`/api/treino/nova?symbol=${$("#tr-par").value}&tf=${$("#tr-tf").value}`);
      s = { ...d, i: d.antes - 1, pos: null, feitos: [], lado: 1, alvoR: s?.alvoR || 2, fim: false };
      s.stopPips = Math.max(minStop(), Math.round((1.5 * atr()) / pip()));
      msg = ""; carregarSerie(); salvarSessao();
    } catch (e) {
      let t = e.message;
      try { t = JSON.parse(t.slice(t.indexOf("{"))).detail; } catch { /* texto puro */ }
      msg = t;
    }
    ocupado = false; pintar();
  }

  function entrar(dir) {
    if (!s || s.fim || s.pos) return;
    const motivo = $("#tr-motivo").value;
    if (!motivo) { msg = "Escolha o motivo da entrada. É isso que mostra no que você é bom."; pintar(); return; }
    const dist = Math.max(minStop(), s.stopPips) * pip(), c = atual().close;
    parar();
    s.lado = dir;
    s.pos = { dir, entrada: c, stop: c - dir * dist, alvo: c + dir * dist * s.alvoR, dist, i: s.i, motivo };
    msg = ""; salvarSessao(); pintar();
  }
  function sair(preco, saida) {
    const p = s.pos, r = ((preco - p.entrada) * p.dir - s.custo) / p.dist;
    const t = { id: `${s.id}-${p.i}-${s.feitos.length}`, symbol: s.symbol, tf: s.tf, dir: p.dir, r, motivo: p.motivo, saida, barras: s.i - p.i, entrada_t: s.bars[p.i].time };
    s.feitos.push({ ...t, i: p.i, f: s.i }); s.pos = null;
    guardar(CHAVE + ".fila", [...fila(), t]);
    parar(); enviar();
    msg = `${saida === "stop" ? "Pegou o stop" : saida === "alvo" ? "Bateu o alvo" : "Trade encerrado"}: ${signed(r)}x o risco, já com custo.`;
  }
  let enviando = false;
  async function enviar() {
    if (enviando) return;
    enviando = true;
    try {
      while (fila().length) {
        placar = await api("/api/treino", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fila()[0]) });
        guardar(CHAVE + ".fila", fila().slice(1));
      }
    } catch { /* servidor fora: fica na fila e vai depois */ }
    enviando = false; pintar();
  }

  function passo() {
    if (!s || s.fim || ocupado) return;
    s.i++;
    const b = atual(), p = s.pos;
    serie.update(b); media.update(s.ema[s.i]);
    msg = "";
    if (p) {
      const L = p.dir === 1;
      // stop e alvo na mesma barra: vale o stop (não dá para saber qual veio antes)
      if (L ? b.open <= p.stop : b.open >= p.stop) sair(b.open, "stop");
      else if (L ? b.low <= p.stop : b.high >= p.stop) sair(p.stop, "stop");
      else if (L ? b.high >= p.alvo : b.low <= p.alvo) sair(p.alvo, "alvo");
    }
    if (s.i >= s.bars.length - 1) {
      if (s.pos) sair(b.close, "fim");
      s.fim = true; parar();
      serie.setData(s.bars);      // refaz o eixo, agora com as datas
    }
    salvarSessao(); pintar();
  }
  function parar() { clearInterval(auto); auto = null; }
  function tocar() { if (auto) parar(); else if (s && !s.fim) auto = setInterval(passo, 700); pintar(); }

  function desenhar() {
    for (const l of linhas) serie.removePriceLine(l);
    linhas = [];
    if (!s) return;
    const linha = (price, color, title, lineStyle) => linhas.push(serie.createPriceLine({ price, color, title, lineStyle, lineWidth: 1, axisLabelVisible: true }));
    const g = cssVar("--green"), r = cssVar("--red"), b = cssVar("--blue");
    if (s.pos) { linha(s.pos.entrada, b, "entrada", 0); linha(s.pos.stop, r, "stop", 0); linha(s.pos.alvo, g, "alvo", 0); }
    else if (!s.fim) {
      const c = atual().close, d = s.stopPips * pip();
      linha(c - s.lado * d, r, `stop se ${s.lado === 1 ? "comprar" : "vender"}`, 2);
      linha(c + s.lado * d * s.alvoR, g, "alvo", 2);
    }
    const m = [];
    for (const t of [...s.feitos, ...(s.pos ? [{ dir: s.pos.dir, i: s.pos.i }] : [])]) {
      m.push({ time: s.bars[t.i].time, position: t.dir === 1 ? "belowBar" : "aboveBar", shape: t.dir === 1 ? "arrowUp" : "arrowDown", color: b, text: t.dir === 1 ? "compra" : "venda" });
      if (t.f != null) m.push({ time: s.bars[t.f].time, position: t.dir === 1 ? "aboveBar" : "belowBar", shape: "circle", color: t.r > 0 ? g : r, text: `${signed(t.r, 1)}x` });
    }
    serie.setMarkers(m.sort((x, y) => x.time - y.time));
  }

  function pintar() {
    if (!chart) return;
    desenhar();
    const restam = s ? s.bars.length - 1 - s.i : 0, pos = s?.pos, livre = s && !s.fim && !pos;
    const dia = (b) => new Date(b.time * 1000).toLocaleDateString("pt-BR");
    $("#tr-info").innerHTML = !s ? "Escolha o par e toque em Nova sessão" : s.fim
      ? `Fim. Era <b>${s.symbol} ${s.tf}</b>, de ${dia(s.bars[s.antes])} a ${dia(atual())}`
      : `<b>${s.symbol} ${s.tf}</b> · data escondida · faltam ${restam} barras`;
    $("#tr-msg").textContent = msg;
    $("#tr-nova").disabled = ocupado || !!pos;
    $("#tr-nova").title = pos ? "Encerre o trade antes de trocar de sessão" : "";
    for (const id of ["#tr-passo", "#tr-auto"]) $(id).disabled = !s || s.fim;
    $("#tr-auto").textContent = auto ? "❚❚ Pausar" : "▶ Andar sozinho";
    for (const id of ["#tr-compra", "#tr-venda", "#tr-stop", "#tr-alvo", "#tr-motivo"]) $(id).disabled = !livre;
    $("#tr-compra").classList.toggle("sug", !!livre && s.lado === 1);
    $("#tr-venda").classList.toggle("sug", !!livre && s.lado === -1);
    $("#tr-sair").hidden = !pos;
    if (s && document.activeElement !== $("#tr-stop")) $("#tr-stop").value = s.stopPips;
    if (s) $("#tr-alvo").value = String(s.alvoR);
    if (pos) {
      const r = ((atual().close - pos.entrada) * pos.dir - s.custo) / pos.dist;
      $("#tr-pos").innerHTML = `${pos.dir === 1 ? "▲ Comprado" : "▼ Vendido"} · <b class="${r >= 0 ? "up" : "down"}">${signed(r)}x</b> o risco`;
    } else $("#tr-pos").textContent = "";
    const soma = s ? s.feitos.reduce((a, t) => a + t.r, 0) : 0;
    $("#tr-sessao").innerHTML = s?.feitos.length ? `Nesta sessão: ${s.feitos.length} trade${s.feitos.length > 1 ? "s" : ""}, <b class="${soma >= 0 ? "up" : "down"}">${signed(soma)}x</b> o risco` : "";
    pintarPlacar();
  }
  function pintarPlacar() {
    const el = $("#tr-placar"), p = placar;
    if (!p) { el.innerHTML = `<div class="empty">Carregando…</div>`; return; }
    const sel = $("#tr-motivo");
    if (sel.options.length < 2) sel.innerHTML = `<option value="">escolha…</option>` + p.motivos.map((m) => `<option>${escapeHtml(m)}</option>`).join("");
    if (!p.trades) { el.innerHTML = `<div class="empty">Nenhum trade de treino ainda.<small>Com 100 trades começa a dar para ver o que funciona.</small></div>`; return; }
    const txt = { pouco: `Faltam ${100 - p.trades} trades para uma leitura minimamente confiável.`, incerto: "Ainda não dá para separar habilidade de sorte.",
      ganha: "Até aqui você ganha mais do que a sorte costuma explicar. Confirme na conta demo.", perde: "Deste jeito, você perde de forma consistente. Mude algo antes de usar dinheiro." }[p.leitura];
    const c = [0, ...p.curva], mn = Math.min(...c), k = Math.max(...c) - mn || 1;
    const y = (v) => (58 - ((v - mn) / k) * 54).toFixed(1);
    const chip = (l, v, cls = "") => `<div class="chip"><small>${l}</small><b class="${cls}">${v}</b></div>`;
    el.innerHTML = `<div class="grid-chips">${chip("Trades", p.trades)}${chip("Acerto", (p.acerto * 100).toFixed(0) + "%")}
        ${chip("Média", signed(p.media) + "x", p.media >= 0 ? "up" : "down")}${chip("Total", signed(p.total, 1) + "x", p.total >= 0 ? "up" : "down")}</div>
      <svg class="tr-curva" viewBox="0 0 300 60" preserveAspectRatio="none"><line x1="0" x2="300" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".2"/>
        <polyline points="${c.map((v, i) => `${((i / (c.length - 1)) * 300).toFixed(1)},${y(v)}`).join(" ")}" fill="none" stroke="${p.total >= 0 ? cssVar("--green") : cssVar("--red")}" stroke-width="1.8"/></svg>
      <p class="hint">${txt} Valores em vezes o risco, já com custo.</p>
      <table class="tbl"><thead><tr><th>Motivo</th><th>Qtd.</th><th>Acerto</th><th>Média</th></tr></thead><tbody>${p.por_motivo.map((g) =>
        `<tr><td>${escapeHtml(g.motivo)}</td><td>${g.trades}</td><td>${(g.acerto * 100).toFixed(0)}%</td><td class="${g.media >= 0 ? "up" : "down"}">${signed(g.media)}x</td></tr>`).join("")}</tbody></table>`;
  }

  // ---- ligações
  $("#tr-par").innerHTML = PARES.map((p) => `<option>${p}</option>`).join("");
  $("#tr-tf").innerHTML = TEMPOS.map((t) => `<option ${t === "M15" ? "selected" : ""}>${t}</option>`).join("");
  const clique = (id, fn) => $(id).addEventListener("click", (e) => { e.currentTarget.blur(); fn(); });
  clique("#tr-nova", nova); clique("#tr-passo", passo); clique("#tr-auto", tocar);
  clique("#tr-compra", () => entrar(1)); clique("#tr-venda", () => entrar(-1));
  clique("#tr-sair", () => { if (s?.pos) { sair(atual().close, "manual"); salvarSessao(); pintar(); } });
  $("#tr-stop").addEventListener("change", (e) => {
    if (!s) return;
    s.stopPips = Math.max(minStop(), Number(e.target.value) || 0);
    e.target.value = s.stopPips; salvarSessao(); pintar();
  });
  $("#tr-alvo").addEventListener("change", (e) => { if (s) { s.alvoR = Number(e.target.value); e.target.blur(); salvarSessao(); pintar(); } });
  $("#tr-motivo").addEventListener("change", (e) => e.target.blur());
  window.addEventListener("keydown", (e) => {
    if (!$("#page-treino").classList.contains("on") || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) || document.querySelector("dialog[open]")) return;
    if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); passo(); }
  });

  return {
    tema() { tema(); pintar(); },
    sairDaPagina() { if (auto) { parar(); pintar(); } },
    async abrir() {
      const primeira = !chart;
      montarGrafico();
      if (primeira) {
        try { s = JSON.parse(localStorage.getItem(CHAVE)); } catch { s = null; }
        if (s?.bars) { $("#tr-par").value = s.symbol; $("#tr-tf").value = s.tf; carregarSerie(); } else s = null;
      }
      pintar();
      try { placar = await api("/api/treino"); } catch { /* servidor fora */ }
      pintar();
      if (fila().length) enviar();
    },
  };
}
