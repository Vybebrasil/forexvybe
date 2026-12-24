// Projeção na página do robô: mesmas entradas dele, com o take, o loss do dia e o lote que você escolher. Só simula.
const PADRAO = { take: 20, loss: 10, trades: 1, lote: 0, proteger: 0, dias: 180 };
const PRAZOS = { 30: "30 dias", 60: "60 dias", 90: "90 dias", 180: "6 meses" };
const FIM = { take: "bateu o take", loss: "bateu o loss", zero: "voltou à entrada", "18h": "fechou às 18h" };

export function criarProjecaoDia({ api, store, usd, num, pct, fmtFull, linhaCurva100 }) {
  let vez = 0;
  return function montar(el, id) {
    const f = { ...PADRAO, ...store.get("projDia", {}) };
    let timer = 0;
    el.innerHTML = `<p class="hint">Usa as entradas e o stop dele, mas sai no take ou no loss que você escolher. O que sobrar aberto fecha às 18h.</p>
      <div class="pd-g">
        <label>Take do dia, %<input name="take" type="number" min="0.1" max="500" step="1" inputmode="decimal" value="${f.take}"></label>
        <label>Loss do dia, %<input name="loss" type="number" min="0.1" max="100" step="1" inputmode="decimal" value="${f.loss}"></label>
        <label>Operações por dia<input name="trades" type="number" min="1" max="10" step="1" inputmode="numeric" value="${f.trades}"></label>
        <label>Lote<input name="lote" type="number" min="0" max="100" step="0.01" inputmode="decimal" placeholder="automático" value="${f.lote || ""}"></label>
        <label>Proteger após, %<input name="proteger" type="number" min="1" max="99" step="5" inputmode="decimal" placeholder="não proteger" value="${f.proteger || ""}"></label>
        <label>Período<select name="dias">${Object.entries(PRAZOS).map(([k, t]) => `<option value="${k}"${+k === f.dias ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      </div>
      <p class="hint" data-regra></p><div data-res aria-live="polite"></div>`;
    const res = el.querySelector("[data-res]"), regra = el.querySelector("[data-regra]");

    function ler() {
      for (const i of el.querySelectorAll(".pd-g [name]")) {
        const v = parseFloat(i.value), vazio = i.name === "lote" || i.name === "proteger", ok = vazio && i.value === "" ? true : i.name === "lote" ? v >= 0.01 && v <= 100 : v >= +(i.min || 0) && (!i.max || v <= +i.max);
        i.setAttribute("aria-invalid", String(!ok));
        if (!ok) return false;
        f[i.name] = vazio ? v || 0 : i.name === "trades" ? Math.round(v) : v;
      }
      store.set("projDia", f);
      const n = f.trades, parte = n > 1 ? ` Cada operação busca ${num(f.take / n, 1)}% e arrisca ${num(f.loss / n, 1)}%.` : "";
      regra.textContent = (f.lote ? `Lote fixo de ${num(f.lote)}. Se o stop do robô custar mais que o loss, a operação sai antes, no loss.` : "Lote automático: calculado para o stop do robô custar o loss que você escolheu, arredondado para baixo.") + parte + (f.proteger ? ` Ao andar ${num(f.proteger, 0)}% do caminho até o take, o stop vai para a entrada; se voltar, perde só o custo.` : "");
      return true;
    }
    async function buscar() {
      if (!ler()) { res.innerHTML = `<p class="hint">Confira o campo em vermelho.</p>`; return; }
      const eu = ++vez;
      res.style.opacity = ".5";
      if (!res.innerHTML) res.innerHTML = `<p class="hint">Calculando…</p>`;
      let r;
      try { r = await api(`/api/operadores/${id}/projecao?take=${f.take}&loss=${f.loss}&trades=${f.trades}&lote=${f.lote}&dias=${f.dias}&proteger=${f.proteger}`); }
      catch (e) { if (eu === vez) { res.style.opacity = ""; res.innerHTML = `<p class="hint">${/^503/.test(e.message) ? "Abra o MetaTrader 5 para calcular." : "Não consegui calcular agora. Mude um campo para tentar de novo."}</p>`; } return; }
      if (eu !== vez || !el.isConnected) return;
      res.style.opacity = "";
      pintar(r);
    }
    function pintar(r) {
      const n = r.dias.length, s = r.sorteio, cor = (b) => (b < 100 ? "down" : "up"), chip = (t, v, c = "", p = "") => `<div class="chip"><small>${t}</small><b class="${c}">${v}</b>${p ? `<small>${p}</small>` : ""}</div>`;
      if (!n) {
        res.innerHTML = `<p class="hint">${r.sinais ? `Nenhuma das ${r.sinais} operações coube: com US$ 100, ${f.lote ? "esse lote não cabe nesse loss ou na margem" : "até o menor lote (0,01) arrisca mais que o loss escolhido"}.` : "Ele não operou nesse período."}</p>`;
        return;
      }
      const lotes = r.lote_de === r.lote_ate ? num(r.lote_de) : `${num(r.lote_de)} a ${num(r.lote_ate)}`;
      res.innerHTML = `<div class="grid-chips">
          ${chip("US$ 100 viram", r.quebrou_em ? "quebrou" : usd(r.banca), r.quebrou_em ? "down" : cor(r.banca), `${r.trades.length < 120 ? r.trades.length : "mais de 120"} operações`)}
          ${chip("Pior queda", pct(r.max_dd_pct), "", `até ${r.seguidos} dias seguidos no vermelho`)}
          ${chip("Dias no take", r.dias_take, "", `de ${n} dias`)}
          ${chip("Dias no loss", r.dias_loss, "", `outros ${r.dias_meio} no meio`)}
          ${chip("Lote", lotes)}</div>
        <svg class="op-spark" style="height:90px" viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="Banca dia a dia, de US$ 100 a ${usd(r.banca)}">${linhaCurva100(r.dias.map((d) => [d.t, d.banca]), 300, 90)}</svg>
        ${r.sem ? `<p class="hint">Sem proteger: <b class="${cor(r.sem.banca)}">${r.sem.quebrou_em ? "quebrou" : usd(r.sem.banca)}</b>, pior queda ${pct(r.sem.max_dd_pct)}. A proteção tirou ${r.zeros} ${r.zeros === 1 ? "operação" : "operações"} na entrada.</p>` : ""}
        <p class="hint">Com ${f.lote ? "o mesmo lote" : "o mesmo risco"}, mas saindo do jeito original do robô: <b class="${cor(r.robo.banca)}">${r.robo.quebrou_em ? "quebrou" : usd(r.robo.banca)}</b>, pior queda ${pct(r.robo.max_dd_pct)}.${r.fora ? ` ${r.fora} operações não couberam na banca.` : ""}</p>
        ${s ? `<p class="hint"><b>E para a frente?</b> Sorteando esses mesmos dias 1.000 vezes, o resultado típico foi ${usd(s.meio)}. Nos 10% piores, ${usd(s.ruim)} ou menos; nos 10% melhores, ${usd(s.bom)} ou mais. Terminou com prejuízo em ${s.perde_pct}% dos sorteios e chegou a perder metade da banca em ${s.metade_pct}%. Só vale se o mercado seguir parecido com esse período.</p>` : `<p class="hint">Poucos dias para projetar para a frente.</p>`}
        <details class="saiba"><summary>Ver operação por operação</summary><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Entrada</th><th>Par</th><th>Lado</th><th>Lote</th><th>Arriscou</th><th>Saída</th><th>Resultado</th><th>Banca no fim do dia</th></tr></thead><tbody>
          ${r.trades.map((t) => `<tr><td>${fmtFull(t.entrada_t)}</td><td>${t.ativo}</td><td>${t.dir === 1 ? "▲ compra" : "▼ venda"}</td><td>${num(t.lote)}</td><td>${usd(t.risco)}</td><td>${FIM[t.motivo] || t.motivo}</td><td><span class="${t.lucro > 0 ? "up" : "down"}">${t.lucro > 0 ? "+" : ""}${usd(t.lucro)}</span></td><td>${usd(t.banca)}</td></tr>`).join("")}</tbody></table></div></details>`;
    }
    el.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(buscar, 450); });
    ler(); buscar();
  };
}
