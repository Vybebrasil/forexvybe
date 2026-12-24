// Calculadora de lote no gráfico: você marca a entrada e o stop, ela diz o lote que cabe no seu plano. Só conta, não manda ordem.

/** Mesma regra de backend/risco.py: maior lote que arrisca até `risco` (0 = nem o lote mínimo cabe). */
export function lotePlano(v, risco, dist) {
  const porLote = dist / v.tick * v.tick_valor + v.comissao_lote;
  if (!(porLote > 0)) return 0;
  const l = Math.floor(risco / porLote / v.passo + 1e-9) * v.passo;
  return l >= v.lote_min - 1e-9 ? +l.toFixed(2) : 0;
}
export const risco = (v, lote, dist) => (dist / v.tick * v.tick_valor + v.comissao_lote) * lote;

export function criarCalculadora({ state, drawings, api, $, px, num, money, pipSize }) {
  const el = $("#calc-card"), btn = $("#btn-calc");
  let v = null, doPar = null, usar = null;
  el.innerHTML = `<div class="cc-t"><b>Calcular lote</b><button type="button" data-x aria-label="Fechar">×</button></div>
    <p class="cc-dica">Clique no gráfico na entrada e depois no stop.</p>
    <div class="cc-campos"><label>Entrada<input name="entrada" type="number" step="any" inputmode="decimal"></label><label>Stop<input name="stop" type="number" step="any" inputmode="decimal"></label></div>
    <div data-r aria-live="polite"></div>
    <label class="cc-usar">E se eu usar <input name="usar" type="number" min="0.01" step="0.01" inputmode="decimal"> lote</label><p data-u></p>
    <button type="button" class="link" data-m>Marcar de novo no gráfico</button>`;
  const i = (n) => el.querySelector(`[name="${n}"]`), dist = (c) => Math.abs(c.p1.price - c.p2.price);
  const base = () => (state.banca ? state.banca.dia.base * state.banca.config.risco_por_trade_pct / 100 : null);
  const saldo = () => state.banca?.conta?.saldo || 0;
  const pctSaldo = (x) => (saldo() > 0 ? ` · ${num(x / saldo() * 100, x / saldo() < 0.1 ? 1 : 0)}% do saldo` : "");

  async function valores() {
    const s = state.symbol;
    if (doPar === s && v) return;
    v = null; doPar = s;
    const r = await api(`/api/valores?symbol=${encodeURIComponent(s)}`).catch(() => ({}));
    if (s === state.symbol) { v = r.tick ? r : null; pintar(); }
  }
  function pintar() {
    if (el.hidden) return;
    const c = drawings.calc, r = el.querySelector("[data-r]"), u = el.querySelector("[data-u]");
    for (const [n, p] of [["entrada", c?.p1], ["stop", c?.p2]]) if (p && document.activeElement !== i(n)) i(n).value = px(p.price);
    el.querySelector(".cc-dica").hidden = !!c; el.querySelector("[data-m]").hidden = !c;
    if (document.activeElement !== i("usar")) {
      usar ??= state.banca?.posicoes?.[0]?.volume ?? state.banca?.trades_hoje?.[0]?.volume ?? 0.1;
      i("usar").value = usar;
    }
    if (!c || !v || base() == null || !dist(c)) { r.innerHTML = c && !v ? `<p class="cc-sub">Sem os dados do par. Abra o MT5.</p>` : ""; u.textContent = ""; return; }
    const d = dist(c), pips = d / pipSize(state.symbol, state.digits), l = lotePlano(v, base(), d), atr = state.analise?.resumo?.atr;
    const rl = l ? risco(v, l, d) : risco(v, v.lote_min, d);
    r.innerHTML = `<p class="cc-sub">${c.p2.price < c.p1.price ? "Compra" : "Venda"} com stop de ${num(pips, 1)} pips${atr ? `. A vela média aqui tem ${num(atr / pipSize(state.symbol, state.digits), 1)}` : ""}</p>
      <div class="cc-n"><b>${l ? num(l) : "Não cabe"}</b><span>${l ? `lote do seu plano<br>arrisca ${money(rl)}${pctSaldo(rl)}` : `nem o mínimo de ${num(v.lote_min)}:<br>arriscaria ${money(rl)}${pctSaldo(rl)}<br>caberia numa banca de ${money(Math.ceil(rl / state.banca.config.risco_por_trade_pct * 100))}`}</span></div>`;
    const x = risco(v, usar || 0, d), vez = x / base();
    u.innerHTML = usar > 0 ? `<b class="${vez > 1.05 ? "down" : ""}">Arrisca ${money(x)}</b>${pctSaldo(x)}${vez > 1.05 ? `<br>${num(vez, vez < 10 ? 1 : 0)} vezes o risco do seu plano (${money(base())})` : "<br>dentro do seu plano"}` : "";
  }
  drawings.textoCalc = (it) => {
    const d = dist(it), l = v && base() != null && d ? lotePlano(v, base(), d) : null, p = num(d / pipSize(state.symbol, state.digits), 1);
    return [`Entrada ${px(it.p1.price)}${l == null ? "" : l ? `   lote ${num(l)}` : "   não cabe no plano"}`, `Stop ${px(it.p2.price)}   ${p} pips${l ? `   −${money(risco(v, l, d))}` : ""}`];
  };
  const abrir = () => { el.hidden = false; btn.setAttribute("aria-expanded", "true"); valores(); pintar(); };
  const fechar = () => { el.hidden = true; btn.setAttribute("aria-expanded", "false"); drawings.setCalc(null); if (drawings.tool === "lote") drawings.setTool("cursor"); i("entrada").value = i("stop").value = ""; };
  drawings.onCalc = () => { if (drawings.calc) abrir(); else pintar(); };
  btn.addEventListener("click", () => { if (!el.hidden) return fechar(); abrir(); drawings.setTool("lote"); });
  el.addEventListener("fechar", fechar);
  el.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) fechar(); if (e.target.closest("[data-m]")) { drawings.setCalc(null); i("entrada").value = i("stop").value = ""; drawings.setTool("lote"); pintar(); } });
  el.addEventListener("input", (e) => {
    if (e.target.name === "usar") { usar = parseFloat(e.target.value) || 0; return pintar(); }
    const a = parseFloat(i("entrada").value), b = parseFloat(i("stop").value), bars = state.bars;
    if (!(a > 0 && b > 0) || a === b || !bars.length) return;
    const t = drawings.calc?.p1.time ?? bars[Math.max(0, bars.length - 12)].time;
    drawings.setCalc({ time: t, price: a }, { time: t, price: b });
    if (drawings.tool === "lote") drawings.setTool("cursor");
    pintar();
  });
  return { atualizar: pintar, limpar() { v = null; doPar = null; fechar(); } };
}
