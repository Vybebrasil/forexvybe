// Revisão do dia: de onde veio o resultado, trade por trade.
const NOME = { lote: "Lote acima do plano", stop: "Sem stop", aumentou: "Aumentou a posição no prejuízo", perda: "Entrou logo depois de uma perda", evento: "Pegou notícia forte ou abertura de mercado", limite: "Depois do limite do dia" };

export function criarRevisao({ state, api, $, num, money, escapeHtml, fmtDur, fmtFull, chaveDia }) {
  const el = $("#revisao"), hoje = () => chaveDia(Date.now() / 1000);
  let dia = null, pedido = 0;
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : ""), n = (q, s) => `${q} ${s}${q === 1 ? "" : "s"}`;
  const nomeDia = (d) => (d === hoje() ? "Hoje" : new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }));

  function frase(r) {
    const { ganhos: g, perdas: p } = r;
    if (!p.n) return `${n(g.n, "ganho")}, nenhuma perda.`;
    if (!g.n) return `${n(p.n, "perda")}, nenhum ganho.`;
    const mg = g.soma / g.n, mp = -p.soma / p.n;
    return `Você acertou ${g.n} de ${r.fechados}. ${mp > mg ? `Mas cada perda custou em média ${money(mp)}, contra ${money(mg)} de cada ganho: uma perda apaga ${num(mp / mg, mp / mg < 10 ? 1 : 0)} ganhos.` : `Cada ganho deu em média ${money(mg)}, contra ${money(mp)} de cada perda.`}`;
  }
  /** Conselhos do dia: no máximo 3, o mais importante primeiro. */
  function conselhos(p) {
    if (!p?.conselhos?.length && !p?.bem?.length) return "";
    return `<h2>Conselhos deste dia</h2>${p.conselhos.map((c, i) => `<div class="pf-c"><b>${i + 1}. ${escapeHtml(c.titulo)}</b><p>${escapeHtml(c.fato)}${c.repete ? ` ${escapeHtml(c.repete)}` : ""}</p><p class="pf-f">${escapeHtml(c.conselho)}</p></div>`).join("")}
      ${p.bem.length ? `<div class="pf-c bom"><b>O que você fez bem</b><p>${p.bem.map(escapeHtml).join(" ")}</p></div>` : ""}`;
  }
  function perfil(p) {
    if (!p?.trades) return "";
    const chip = (l, v, s) => `<div><span>${l}</span><b>${v}</b><small>${s}</small></div>`, L = p.lados, v = L.venda.trades, c = L.compra.trades;
    const lado = v === c ? "dos dois lados" : `${v > c ? "mais vendido" : "mais comprado"}`;
    const fase = p.fase === "esboco" ? `Ainda é um esboço: são ${n(p.trades, "trade")} em ${n(p.dias, "dia")}. A partir de ${p.pouco} começa a valer; perto de ${p.bom}, dá para confiar mais.`
      : p.fase === "formando" ? `Está tomando forma: ${p.trades} trades em ${n(p.dias, "dia")}. Perto de ${p.bom} dá para confiar mais.` : `Tirado de ${p.trades} trades em ${n(p.dias, "dia")}.`;
    const conta = p.acerto_preciso == null ? "" : `<p>Já com o custo, seu ganho médio é de ${num(p.ganho_pips, 1)} pips e sua perda média, de ${num(p.perda_pips, 1)}. Com esses tamanhos, você precisa acertar mais de ${p.acerto_preciso}% para não perder dinheiro. Até aqui acertou ${num(p.ganhos / p.trades * 100, 0)}%.</p>`;
    const tempo = p.min_ganho == null || p.min_perda == null || p.trades < 10 ? "" : p.min_perda > 1.5 * p.min_ganho ? `<p>Você segura as perdas por mais tempo (${fmtDur(p.min_perda)}) do que os ganhos (${fmtDur(p.min_ganho)}).</p>`
      : p.min_ganho > 1.5 * p.min_perda ? `<p>Você deixa os ganhos correrem por mais tempo (${fmtDur(p.min_ganho)}) do que as perdas (${fmtDur(p.min_perda)}).</p>` : "";
    return `<h2>Seu perfil até aqui</h2><p class="dia-frase">Ritmo ${p.ritmo}, ${p.pares === 1 ? `só ${escapeHtml(p.par)}` : `principalmente ${escapeHtml(p.par)}`}, ${lado}, ${p.com_stop === p.trades ? "sempre com stop" : `com stop em ${p.com_stop} de ${p.trades}`}.</p>
      <p class="hint">${fase}</p><div class="fatos">${chip("Tempo no trade", fmtDur(p.min_mediana), "metade dura menos que isso")}${chip("Acerto", `${p.ganhos} de ${p.trades}`, `${num(p.ganhos / p.trades * 100, 0)}%`)}
      ${chip("Comprando", c ? money(L.compra.resultado) : "–", c ? `${L.compra.ganhos} de ${n(c, "trade")} no lucro` : "nenhum trade")}${chip("Vendendo", v ? money(L.venda.resultado) : "–", v ? `${L.venda.ganhos} de ${n(v, "trade")} no lucro` : "nenhum trade")}
      ${chip("Lote", p.lote_min === p.lote_max ? num(p.lote_min) : `${num(p.lote_min)} a ${num(p.lote_max)}`, p.lote_min === p.lote_max ? "sempre o mesmo" : `o maior é ${num(p.lote_max / p.lote_min, 0)}x o menor`)}</div>
      ${conta}${tempo}${p.habitos.length ? `<h2>Hábitos para ficar de olho</h2>${p.habitos.map((h) => `<div class="rv-g"><span>${escapeHtml(h.nome)}</span><span>${n(h.trades, "trade")} em ${n(h.dias, "dia")}</span><b class="${cls(h.resultado)}">${money(h.resultado)}</b></div>`).join("")}<p class="hint">Um hábito pode dar lucro por um tempo e ainda ser arriscado. Um trade pode estar em mais de uma linha.</p>` : ""}`;
  }
  function trade(t) {
    const h = fmtFull(t.abertura).slice(-5), f = t.fechamento ? fmtFull(t.fechamento).slice(-5) : "aberto";
    return `<div class="rv-t"><div class="rv-l"><span>${h} às ${f}</span><b>${t.tipo === "compra" ? "Compra" : "Venda"} ${escapeHtml(t.symbol)} ${num(t.volume)}</b><b class="${cls(t.resultado)}">${money(t.resultado)}</b></div>
      <p>${t.fechamento ? `Durou ${t.min < 1 ? "menos de 1 min" : fmtDur(t.min)}` : `Aberto há ${fmtDur(t.min)}`}${t.pior != null && t.pior < -0.005 ? `. No pior momento estava em cerca de ${money(t.pior)}` : ""}${t.plano != null ? `. Lote do plano: ${t.plano ? num(t.plano) : "nem o mínimo cabe"}` : ""}</p>
      ${t.marcas.length ? `<p class="rv-m">${t.marcas.map((m) => escapeHtml(m.txt)).join(" · ")}</p>` : ""}</div>`;
  }
  function pintar(r, p) {
    const dias = [...new Set([...(state.hist?.dias || []).map((d) => d.dia), hoje()])].sort(), i = dias.indexOf(r.dia);
    const nav = `<div class="rv-nav"><button type="button" class="btn-ghost" data-d="${dias[i - 1] || ""}" ${i > 0 ? "" : "disabled"} aria-label="Dia operado anterior">‹</button><h2>${nomeDia(r.dia)}</h2><button type="button" class="btn-ghost" data-d="${dias[i + 1] || ""}" ${i >= 0 && i < dias.length - 1 ? "" : "disabled"} aria-label="Próximo dia operado">›</button></div>`;
    if (!r.trades.length) { el.innerHTML = nav + `<div class="empty">Nenhum trade neste dia.</div>` + perfil(p); return; }
    const e = r.e_se, chip = (l, v, s, c = "") => `<div><span>${l}</span><b class="${c}">${v}</b><small>${s}</small></div>`;
    const lim = r.total < -r.perda_dia && r.perda_dia > 0 ? ` São ${num(-r.total / r.perda_dia, 0)} vezes o seu limite do dia.` : "";
    el.innerHTML = nav + (r.fechados ? `<div class="dia-num ${cls(r.total)}">${money(r.total)}</div><p class="dia-frase">${frase(r)}${lim}</p>
      <div class="fatos">${chip("Ganhos", money(r.ganhos.soma), n(r.ganhos.n, "trade"), "up")}${chip("Perdas", money(r.perdas.soma), n(r.perdas.n, "trade"), "down")}${chip("Custo", money(r.custo), "comissão e swap, já incluído")}</div>
      <div class="duas"><div><h2>O que pesou</h2>${r.grupos.length ? r.grupos.map((g) => `<div class="rv-g"><span>${NOME[g.id]}</span><span>${n(g.trades, "trade")}</span><b class="${cls(g.resultado)}">${money(g.resultado)}</b></div>`).join("") + `<p class="hint">Um trade pode estar em mais de uma linha, então elas não somam o total.</p>` : `<p class="hint">Nada fora do seu plano.</p>`}</div>
      <div><h2>E se fosse diferente?</h2>${e.lote_plano != null ? `<div class="rv-g"><span>Os mesmos trades, no lote do plano</span><b class="${cls(e.lote_plano)}">${money(e.lote_plano)}</b></div>` : ""}${e.stop_ref != null ? `<div class="rv-g"><span>O mesmo lote, com stop de 10 pips${r.trades.some((t) => t.symbol.startsWith("XAU")) ? " (50 no ouro)" : ""}</span><b class="${cls(e.stop_ref)}">${money(e.stop_ref)}</b></div>` : ""}<div class="rv-g"><span>O que aconteceu</span><b class="${cls(r.total)}">${money(r.total)}</b></div>
        <p class="hint">Conta aproximada, com velas de 1 minuto. Mostra o peso do lote e do stop neste dia; não diz que teria sido assim nem que será na próxima vez.</p></div></div>` + conselhos(p) : "") + perfil(p) +
      `<h2>Trade por trade</h2>${r.trades.map(trade).join("")}<p class="hint">Sem stop, o lote do plano é calculado como se o stop fosse de 10 pips (50 no ouro). Notícias só aparecem nos dias desta semana.</p>`;
  }
  async function abrir(d) {
    dia = d && d !== hoje() ? d : null;
    const p = ++pedido;
    if (!el.innerHTML) el.innerHTML = `<div class="empty">Lendo os trades…</div>`;
    const q = dia ? `?dia=${dia}` : "";
    try { const [r, pf] = await Promise.all([api(`/api/banca/revisao${q}`), api(`/api/banca/perfil${q}`).catch(() => null)]); if (p === pedido) pintar(r, pf); }
    catch { if (p === pedido) el.innerHTML = `<div class="empty">Não consegui ler os trades. Confira se o MT5 está aberto.</div>`; }
  }
  const visivel = () => !el.closest("[data-painel]").hidden && $("#page-dia").classList.contains("on");
  el.addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (b?.dataset.d) abrir(b.dataset.d); });
  document.querySelector('[data-grupo="dia"] [data-aba="revisao"]').addEventListener("click", () => abrir(dia));
  return { abrir, dias: () => { if (visivel()) abrir(dia); } };
}
