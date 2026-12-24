// Boleta: você clica, o ForexVybe manda para o MT5 deste PC. Nada é enviado sozinho.
import { risco, lotePlano } from "./calculadora.js";

export function criarBoleta({ state, $, api, num, money, store, depois, previa }) {
  const el = $("#boleta-card"), btn = $("#btn-boleta");
  let est = null, v = null, par = null, quando = store.get("bolQuando", "agora"), umClique = store.get("bolUm", false), pedido = null, mira = 0, desde = 0, trazido = null, timer = 0, ocupado = false, vez = 0;
  const abertos = new Set();      // posições com "Mudar stop e take" aberto: a lista é refeita sem fechar
  const f = { lote: store.get("bolLote", 0.01), stop: store.get("bolStop", 10), take: store.get("bolTake", 20), preco: 0 };
  el.innerHTML = `<div class="cc-t"><b data-t>Operar</b><button type="button" data-x aria-label="Fechar">×</button></div><div data-aviso></div><div data-pos></div><p class="bo-msg" data-msg role="status"></p>
    <div data-form><p class="bo-nova" data-nova hidden></p><div class="segmented" role="group" aria-label="Quando entrar"><button type="button" data-q="agora">Entrar agora</button><button type="button" data-q="espera">Esperar preço</button></div>
    <div class="bo-g"><label>Lote<input name="lote" type="number" min="0.01" step="0.01" inputmode="decimal"></label><label>Stop, pips<input name="stop" type="number" min="0.1" step="0.5" inputmode="decimal"></label><label>Take, pips<input name="take" type="number" min="0" step="0.5" inputmode="decimal"></label></div>
    <label class="bo-p" data-preco>Preço de entrada<input name="preco" type="number" step="any" inputmode="decimal"></label>
    <p class="bo-r" data-r></p>
    <p class="bo-custo" data-custo hidden></p>
    <p class="bo-dias" data-dias hidden></p>
    <div class="bo-b"><button type="button" data-dir="-1" class="bo-v">Vender<b data-bid>–</b></button><button type="button" data-dir="1" class="bo-c">Comprar<b data-ask>–</b></button></div>
    <div data-conf class="bo-conf" hidden></div>
    <label class="switch-row" data-umrow>Enviar com um clique só<input type="checkbox" data-um><span class="switch"></span></label></div>`;
  const q = (s) => el.querySelector(s), p = (x) => x.toFixed(est?.digits ?? 5), msg = (t, ruim) => { q("[data-msg]").textContent = t; q("[data-msg]").classList.toggle("down", !!ruim); };
  for (const k of ["lote", "stop", "take"]) q(`[name=${k}]`).value = f[k];
  q("[data-um]").checked = umClique;
  const mandar = (url, corpo) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-ForexLin": "1" }, body: JSON.stringify(corpo) });
  const txtPedido = (d) => `${d.dir === 1 ? "Comprar" : "Vender"} ${num(d.lote)} ${d.symbol}${d.preco ? ` em ${p(d.preco)}` : " agora"}`;
  const troca = (e, h) => { if (e.dataset.h !== h) { e.innerHTML = h; e.dataset.h = h; } };

  /** Mostra no gráfico onde ficam entrada, stop e take do lado que você está olhando ou vai confirmar. */
  function mirar() {
    const d = pedido?.dir || mira;
    if (el.hidden || !est || !d || !(f.stop > 0)) return previa(null);
    const ent = quando === "espera" && f.preco > 0 ? f.preco : d === 1 ? est.ask : est.bid;
    previa({ dir: d, entrada: ent, stop: ent - d * f.stop * est.pip, take: f.take > 0 ? ent + d * f.take * est.pip : null, ...(v && f.lote > 0 ? { txtStop: money(-risco(v, f.lote, f.stop * est.pip)), txtTake: money((f.take * est.pip / v.tick * v.tick_valor - v.comissao_lote) * f.lote) } : {}) });
  }
  async function enviar(d) {
    if (ocupado) return;
    ocupado = true; pedido = null; msg("Enviando…"); pintar();
    const ini = performance.now();
    try {
      const r = await mandar("/api/operar", { ...d, id: crypto.randomUUID(), quando: Date.now() }), j = await r.json();
      if (!r.ok) msg(typeof j.detail === "string" ? j.detail : "Não foi enviado.", true);
      else msg(j.certeza ? `${j.txt}${j.preco ? ` Preço ${p(j.preco)}.` : ""} Levou ${num((performance.now() - ini) / 1000, 2)} s.` : j.txt, !j.certeza);
    } catch { msg("Perdi o contato com o ForexVybe. Confira no MT5 se a ordem entrou antes de clicar de novo.", true); }
    ocupado = false; await ler(); depois();
  }
  async function ler() {
    const s = state.symbol;
    try { const r = await api(`/api/operar?symbol=${encodeURIComponent(s)}`); if (s !== state.symbol) return; est = r; }
    catch (e) { est = null; troca(q("[data-aviso]"), `<p>${/^403/.test(e.message) ? "A boleta só funciona no PC onde o MT5 está aberto." : "Abra o MetaTrader 5 para operar."}</p>`); q("[data-form]").hidden = true; troca(q("[data-pos]"), ""); return; }
    if (par !== s) { par = s; v = null; pedido = null; f.preco = trazido?.par === s ? trazido.preco : 0; trazido = null; q("[name=preco]").value = f.preco || ""; const x = await api(`/api/valores?symbol=${encodeURIComponent(s)}`).catch(() => null); if (s !== state.symbol) return; v = x?.tick ? x : null; }
    pintar();
  }
  function pintar() {
    mirar();
    if (!est) return;
    const pronto = !est.so_leitura && est.ligado && est.algo && est.conectado;
    q("[data-t]").textContent = `Operar ${state.symbol}`;
    troca(q("[data-aviso]"), est.so_leitura ? `<p><b>Conta real: aqui o ForexVybe só analisa.</b> Abra, mude e feche suas operações na plataforma da corretora. Elas aparecem no gráfico sozinhas.</p><p>Spread agora: <b>${num((est.ask - est.bid) / est.pip, 1)} pip</b></p>` : !est.ligado ? `<p>A boleta está desligada. Ligada, ela manda ordens para a conta <b>${est.conta}</b>, que é <b>${est.real ? "REAL, com dinheiro de verdade" : "de demonstração"}</b>.</p><button type="button" class="btn-primary" data-ligar>Ligar nesta conta</button>`
      : !est.conectado ? "<p>O MT5 está sem conexão com a corretora.</p>" : !est.algo ? `<p>Falta um passo no MT5: clique no botão <b>Algo Trading</b>, na barra de cima, até ele ficar verde.</p><button type="button" class="link" data-desligar>Desligar a boleta</button>`
      : `<p class="bo-conta">Conta ${est.conta}, ${est.real ? `<b class="down">REAL</b>` : "demonstração"} <button type="button" class="link" data-desligar>Desligar</button></p>`);
    q("[data-form]").hidden = !pronto; q("[data-umrow]").hidden = !!est.real;
    el.querySelectorAll("[data-q]").forEach((b) => { b.classList.toggle("on", b.dataset.q === quando); b.setAttribute("aria-pressed", b.dataset.q === quando); });
    q("[data-preco]").hidden = quando !== "espera";
    q("[data-bid]").textContent = p(est.bid); q("[data-ask]").textContent = p(est.ask);
    el.querySelectorAll("[data-dir]").forEach((b) => (b.disabled = ocupado));
    const s = state.banca?.conta?.saldo || 0;
    // quanto custa abrir e fechar: comissão de ida e volta mais o spread de agora
    q("[data-custo]").hidden = !(v && f.lote > 0);
    if (v && f.lote > 0) {
      const com = v.comissao_lote * f.lote, porPip = est.pip / v.tick * v.tick_valor * f.lote, spr = Math.max(0, (est.ask - est.bid) / est.pip);
      troca(q("[data-custo]"), `Custo para abrir e fechar: <b>${money(com + spr * porPip)}</b>. São ${money(com)} de comissão e ${money(spr * porPip)} de spread (${num(spr, 1)} pip). Empata quando o preço anda ${num(spr + com / porPip, 1)} pip a favor.`);
    }
    if (v && f.lote > 0 && f.stop > 0) {
      const perde = risco(v, f.lote, f.stop * est.pip), ganha = f.take > 0 ? (f.take * est.pip / v.tick * v.tick_valor - v.comissao_lote) * f.lote : 0;
      const lim = state.banca ? state.banca.dia.base * state.banca.config.risco_por_trade_pct / 100 : 0, cabe = lim ? lotePlano(v, lim, f.stop * est.pip) : 0, passa = lim && perde > lim * 1.05;
      troca(q("[data-r]"), `No stop perde <b class="${passa ? "down" : ""}">${money(perde)}</b>${s > 0 ? ` (${num(perde / s * 100, 0)}% do saldo)` : ""}. ${f.take > 0 ? `No take ganha <b>${money(ganha)}</b>.` : "Sem take."}${passa ? `<br>Seu plano: ${cabe ? `até ${num(cabe)} lote` : `${money(lim)} por trade; não cabe nem o lote mínimo`}.` : ""}`);
      // quantos dias do limite de perda este trade põe em jogo
      const varias = state.banca?.sessoes?.length > 1, hoje = state.banca?.sessao, dia = hoje?.limite_perda || 0, ja = dia > 0 ? -hoje.pl / dia : 0, n = dia > 0 ? perde / dia : 0, ruim = n >= 0.995 || ja >= 1;
      q("[data-dias]").hidden = !n; q("[data-dias]").classList.toggle("ruim", ruim);
      troca(q("[data-dias]"), !n ? "" : ja >= 1 ? `Você já passou do limite ${varias ? "desta sessão" : "de hoje"}${ja >= 1.5 ? ` (${num(ja, 0)} vezes)` : ""}. Se bater no stop, perde mais <b>${money(perde)}</b>.` : ruim ? `Se bater no stop, vão embora <b>${num(n, n < 10 && Math.abs(n - Math.round(n)) > 0.05 ? 1 : 0)} ${varias ? (n < 1.05 ? "sessão" : "sessões") : n < 1.05 ? "dia" : "dias"} do seu limite de perda</b>, num trade só.` : `Se bater no stop, gasta <b>${num(n * 100, 0)}%</b> do seu limite de perda de ${varias ? "uma sessão" : "um dia"}.`);
    } else { troca(q("[data-r]"), "Preencha o lote e o stop."); q("[data-dias]").hidden = true; }
    // com posição aberta dá para abrir outra: diz se junta ou fica separada e quanto as duas arriscam
    const ab = est.posicoes, sem = ab.some((x) => !x.sl), la = v && !sem ? ab.reduce((t, x) => t + ((x.entrada - x.sl) * x.dir > 0 ? risco(v, x.lote, (x.entrada - x.sl) * x.dir) : 0), 0) : 0;
    q("[data-nova]").hidden = !ab.length;
    troca(q("[data-nova]"), !ab.length ? "" : `<b>Abrir outra</b> ${est.separa ? "Fica separada da que já está aberta." : "Nesta conta ela se junta com a que está aberta: do mesmo lado soma, do lado contrário diminui ou inverte."}${sem ? ` <span class="down">Uma das abertas está sem stop.</span>` : v && f.lote > 0 && f.stop > 0 && est.separa ? ` Se todas baterem no stop, perde <b>${money(la + risco(v, f.lote, f.stop * est.pip))}</b> neste par.` : ""}`);
    q("[data-conf]").hidden = !pedido; q(".bo-b").hidden = !!pedido;      // a confirmação entra no lugar dos dois botões
    troca(q("[data-conf]"), pedido ? `<button type="button" class="btn-primary" data-sim>${est.real ? `Dinheiro real: ${txtPedido(pedido)[0].toLowerCase()}${txtPedido(pedido).slice(1)}` : txtPedido(pedido)}</button><button type="button" class="link" data-nao>Cancelar</button>` : "");
    const foco = document.activeElement;
    if (foco?.tagName === "INPUT" && foco.closest("#boleta-card [data-pos]")) return;      // não apaga o que você está digitando
    const dis = pronto && !ocupado ? "" : "disabled";
    // o lucro muda a cada leitura: fica fora da comparação para os botões não serem recriados no meio de um clique
    troca(q("[data-pos]"), est.posicoes.map((x) => `<div class="bo-pos" data-tk="${x.ticket}"><div class="cc-t"><b>${x.dir === 1 ? "Comprado" : "Vendido"} ${num(x.lote)}</b><b data-lucro></b></div>
      <div class="bo-a"><button type="button" class="btn-ghost" data-fechar ${dis}>Fechar</button>${x.lote / 2 >= est.lote_min - 1e-9 ? `<button type="button" class="btn-ghost" data-metade ${dis}>Fechar metade</button>` : ""}<button type="button" class="btn-ghost" data-zero ${dis}>Stop na entrada</button></div>
      <details${abertos.has(x.ticket) ? " open" : ""}><summary>Mudar stop e take</summary><div class="bo-g2"><label>Stop<input name="sl" type="number" step="any" value="${x.sl ? p(x.sl) : ""}"></label><label>Take<input name="tp" type="number" step="any" value="${x.tp ? p(x.tp) : ""}"></label><button type="button" class="btn-ghost" data-mudar ${dis}>Salvar</button></div></details></div>`).join("")
      + est.ordens.map((o) => `<div class="bo-pos" data-tk="${o.ticket}"><div class="cc-t"><span>${o.dir === 1 ? "Compra" : "Venda"} ${num(o.lote)} esperando ${p(o.preco)}</span><button type="button" class="link" data-cancelar ${dis}>Cancelar</button></div></div>`).join(""));
    for (const x of est.posicoes) { const l = q(`[data-tk="${x.ticket}"] [data-lucro]`); if (l) { l.textContent = money(x.lucro); l.className = x.lucro >= 0 ? "up" : "down"; } }
  }
  const ciclo = async (id) => { if (id !== vez || el.hidden) return; if (!document.hidden && !ocupado) await ler(); if (id === vez) timer = setTimeout(() => ciclo(id), 700); };
  const abrir = () => { el.hidden = false; btn.setAttribute("aria-expanded", "true"); msg(""); clearTimeout(timer); ciclo(++vez); };
  const fechar = () => { el.hidden = true; pedido = null; mira = 0; vez++; previa(null); btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", () => (el.hidden ? abrir() : fechar()));
  el.addEventListener("input", (e) => { const n = e.target.name; if (n in f) { f[n] = parseFloat(e.target.value) || 0; pedido = null; if (n !== "preco") store.set({ lote: "bolLote", stop: "bolStop", take: "bolTake" }[n], f[n]); pintar(); } });
  el.addEventListener("fechar", fechar);
  el.addEventListener("toggle", (e) => { const t = +e.target.closest?.("[data-tk]")?.dataset.tk; if (t && e.target.isConnected) abertos[e.target.open ? "add" : "delete"](t); }, true);
  const olhar = (e) => { const b = e.target.closest?.("[data-dir]"), m = b && e.type !== "pointerout" && e.type !== "focusout" ? +b.dataset.dir : 0; if (m !== mira) { mira = m; mirar(); } };
  for (const t of ["pointerover", "pointerout", "focusin", "focusout"]) el.addEventListener(t, olhar);
  el.addEventListener("change", (e) => { if ("um" in e.target.dataset) { umClique = e.target.checked; store.set("bolUm", umClique); } });
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
    if ("x" in d) return fechar();
    if ("ligar" in d || "desligar" in d) { const r = await mandar("/api/operar/ligar", { ligado: "ligar" in d }).catch(() => null); msg(r?.ok ? "" : "Não consegui mudar.", true); return ler(); }
    if (d.q) { quando = d.q; store.set("bolQuando", quando); pedido = null; if (quando === "espera" && !f.preco && est) { f.preco = +p(est.bid); q("[name=preco]").value = p(est.bid); } return pintar(); }
    if ("nao" in d) { pedido = null; return pintar(); }
    if ("sim" in d) return pedido && Date.now() - desde > 500 && enviar({ ...pedido, confirmado: true });      // clique duplo em Comprar não confirma sozinho
    if (d.dir) {
      const o = { acao: "abrir", symbol: state.symbol, dir: +d.dir, lote: f.lote, stop_pips: f.stop, take_pips: f.take };
      if (par !== state.symbol || !est) return msg("Espere o preço deste par aparecer.", true);
      if (!(o.lote > 0 && o.stop_pips > 0)) return msg("Preencha o lote e o stop.", true);
      if (quando === "espera") { if (!(f.preco > 0)) return msg("Escreva o preço de entrada.", true); o.preco = f.preco; }
      if (umClique && !est.real) return enviar(o);      // dinheiro de verdade: sempre confirma
      pedido = o; desde = Date.now(); msg(""); return pintar();
    }
    const c = b.closest("[data-tk]"), ticket = +c?.dataset.tk, x = est?.posicoes.find((y) => y.ticket === ticket);
    if ("cancelar" in d) return enviar({ acao: "cancelar", ticket });
    if (!x) return;
    if ("mudar" in d) return enviar({ acao: "mudar", ticket, sl: parseFloat(c.querySelector("[name=sl]").value) || 0, tp: parseFloat(c.querySelector("[name=tp]").value) || 0 });
    if ("zero" in d) { if ((x.dir === 1 ? est.bid - x.entrada : x.entrada - est.ask) <= 0) return msg("O preço ainda não passou da sua entrada.", true); return enviar({ acao: "mudar", ticket, sl: x.entrada, tp: x.tp }); }
    if ("fechar" in d) return enviar({ acao: "fechar", ticket });
    if ("metade" in d) return enviar({ acao: "fechar", ticket, lote: +(Math.floor(x.lote / 2 / est.passo + 1e-9) * est.passo).toFixed(8) });
  });
  /** Muda só o stop ou só o take; o outro vai como está no MT5 agora, não como a tela lembra. */
  async function mudar(ticket, qual, preco) {
    if (ocupado) return { ok: false, txt: "Espere a ordem anterior terminar." };
    ocupado = true; let s;
    try {
      const agora = await api(`/api/operar?symbol=${encodeURIComponent(state.symbol)}`).catch((e) => { throw new Error(/^403/.test(e.message) ? "Só dá para mudar no PC onde o MT5 está aberto." : "Abra o MetaTrader 5 para mudar."); });
      const x = agora.posicoes.find((y) => y.ticket === ticket);
      if (!agora.ligado) throw new Error("A boleta está desligada. Abra Operar e ligue para puxar as linhas.");
      if (!x) throw new Error("Essa posição já foi fechada.");
      const ref = x.dir === 1 ? agora.bid : agora.ask;
      if ((preco - ref) * x.dir * (qual === "sl" ? -1 : 1) <= 0) throw new Error(`O ${qual === "sl" ? "stop" : "take"} ficou do lado errado do preço. Nada mudou.`);
      const r = await mandar("/api/operar", { acao: "mudar", ticket, sl: x.sl || 0, tp: x.tp || 0, [qual]: preco, id: crypto.randomUUID(), quando: Date.now() }).catch(() => { throw new Error("Perdi o contato com o ForexVybe. Confira no MT5 se mudou."); });
      const j = await r.json();
      s = { ok: r.ok && j.certeza, txt: r.ok ? (j.certeza ? `${qual === "sl" ? "Stop" : "Take"} agora em ${preco.toFixed(agora.digits)}.` : j.txt) : typeof j.detail === "string" ? j.detail : "Não mudou." };
    } catch (e) { s = { ok: false, txt: e.message }; }
    ocupado = false; if (!el.hidden) await ler(); await depois(); return s;
  }
  /** Fecha uma posição inteira, de qualquer par, pela linha de "Posições abertas". */
  async function encerrar(ticket) {
    if (ocupado) return { ok: false, txt: "Espere a ordem anterior terminar." };
    ocupado = true; let s;
    try {
      const r = await mandar("/api/operar", { acao: "fechar", ticket, id: crypto.randomUUID(), quando: Date.now() }), j = await r.json();
      s = { ok: r.ok && !!j.certeza, txt: r.ok ? j.txt : typeof j.detail === "string" ? j.detail : "Não fechou." };
    } catch { s = { ok: false, txt: "Perdi o contato com o ForexVybe. Confira no MT5 se fechou antes de clicar de novo." }; }
    ocupado = false; if (!el.hidden) await ler(); await depois(); return s;
  }
  /** Recebe a caixa desenhada no gráfico. Só preenche: quem envia é você, em Comprar ou Vender. */
  function preencher(o) {
    const um = (x) => Math.round(x * 10) / 10, perto = est && par === state.symbol ? Math.abs(o.entrada - est.bid) <= est.pip : Math.abs(o.entrada - (state.bars.at(-1)?.close ?? 0)) <= (state.digits <= 3 ? 0.01 : 0.0001);
    f.stop = um(o.stop); f.take = um(o.take); store.set("bolStop", f.stop); store.set("bolTake", f.take);
    quando = perto ? "agora" : "espera"; store.set("bolQuando", quando); f.preco = perto ? 0 : o.entrada; pedido = null; trazido = { par: state.symbol, preco: f.preco };
    q("[name=stop]").value = f.stop; q("[name=take]").value = f.take; q("[name=preco]").value = f.preco || "";
    if (el.hidden) abrir(); else pintar();
    msg(`Preenchi com a sua caixa de ${o.dir === 1 ? "compra" : "venda"}. Confira o lote e clique em ${o.dir === 1 ? "Comprar" : "Vender"}.`);
  }
  return { mudar, encerrar, preencher, trocouPar: () => { pedido = null; est = null; mira = 0; previa(null); if (!el.hidden) { clearTimeout(timer); ciclo(++vez); } } };
}
