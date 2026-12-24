// =====================================================================
// Moedas: os pares de cada moeda, a força das 8 principais, a agenda explicada e as manchetes.
// =====================================================================
const NOMES = { USD: "Dólar", EUR: "Euro", GBP: "Libra", JPY: "Iene", CHF: "Franco", CAD: "Dólar can.", AUD: "Dólar aus.", NZD: "Dólar neo." };
const ABAS = [["preco", "Preço"], ["desempenho", "Desempenho"], ["tecnica", "Técnica"]];
const PER = [["hoje", "Hoje"], ["semana", "Semana"], ["mes", "Mês"]];

export function criarMoedas({ $, api, num, store, escapeHtml, abrirPar }) {
  let moeda = store.get("moeda", "USD"), aba = store.get("moedaAba", "preco"), per = store.get("moedaPer", "hoje"), todos = false, forca = null, dados = null, vivo = 0, montada = false;
  if (!NOMES[moeda]) moeda = "USD";
  const aberta = () => $("#page-moedas").classList.contains("on") && !document.hidden;
  const pct = (v, d = 2) => (v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(v, d)}%`), cor = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const hora = (t) => new Date(t * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const dia = (t) => { const d = new Date(t * 1000), h = new Date(), dif = Math.round((new Date(d).setHours(0, 0, 0, 0) - h.setHours(0, 0, 0, 0)) / 864e5); return dif === 0 ? "Hoje" : dif === 1 ? "Amanhã" : dif === -1 ? "Ontem" : d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" }); };
  const seg = (lista, v, attr, nome) => `<div class="segmented" role="group" aria-label="${nome}">${lista.map(([k, n]) => `<button type="button" data-${attr}="${k}" class="${k === v ? "on" : ""}" aria-pressed="${k === v}">${n}</button>`).join("")}</div>`;

  function pintarForca() {
    $("#mo-per").innerHTML = seg(PER, per, "per", "Período da força");
    const l = forca?.moedas?.length ? [...forca.moedas].sort((a, b) => b[per] - a[per]) : Object.keys(NOMES).map((id) => ({ id }));
    const mx = Math.max(...l.map((m) => Math.abs(m[per] || 0)), 0.01);
    $("#mo-forca").innerHTML = l.map((m) => `<button type="button" data-moeda="${m.id}" class="${m.id === moeda ? "on" : ""}" aria-pressed="${m.id === moeda}"><b>${m.id}</b><span class="mo-nome">${NOMES[m.id]}</span>
      <i class="mo-barra"><i class="${m[per] >= 0 ? "b-sobe" : "b-desce"}" style="width:${(Math.abs(m[per] || 0) / mx * 50).toFixed(1)}%"></i></i><span class="${cor(m[per])}">${pct(m[per])}</span></button>`).join("");
  }
  const TEC = { 1: `<span class="up">Alta</span>`, "-1": `<span class="down">Queda</span>`, 0: "Sem lado" };
  function pintarPares() {
    $("#mo-abas").innerHTML = seg(ABAS, aba, "vista", "O que mostrar");
    const l = dados?.pares || [], p = (x, r) => x.toFixed(r.digits);
    if (!l.length) { $("#mo-pares").innerHTML = `<div class="empty">${dados?.erro ? escapeHtml(dados.erro) : "Buscando os pares no MT5…"}</div>`; $("#mo-resumo").textContent = ""; return; }
    const pr = l.filter((r) => r.principal && r.hoje != null), ganha = pr.filter((r) => r.hoje * r.lado > 0).length;
    $("#mo-resumo").textContent = `Hoje o ${moeda} sobe contra ${ganha} das ${pr.length} principais.`;
    const cab = { preco: ["Par", "Venda", "Compra", "Máxima", "Mínima", "Hoje", "Pips", "Spread", "Hora"], desempenho: ["Par", "Hoje", "Semana", "Mês", "3 meses", "1 ano"], tecnica: ["Par", "H1", "H4", "D1", "RSI do dia", "Andou hoje"] }[aba];
    const some = { preco: [3, 4, 6, 7, 8], desempenho: [], tecnica: [] }[aba];
    const linha = (r) => ({
      preco: [p(r.bid, r), p(r.ask, r), p(r.max, r), p(r.min, r), `<span class="${cor(r.hoje)}">${pct(r.hoje)}</span>`, `${r.pips > 0 ? "+" : r.pips < 0 ? "−" : ""}${num(r.pips, 1)}`, num(r.spread, 1), hora(r.hora)],
      desempenho: ["hoje", "semana", "mes", "tri", "ano"].map((k) => `<span class="${cor(r[k])}">${pct(r[k])}</span>`),
      tecnica: [...["H1", "H4", "D1"].map((k) => TEC[r.tec[k]] || "–"), r.rsi == null ? "–" : `${r.rsi}${r.rsi >= 70 ? " · esticado" : r.rsi <= 30 ? " · caiu demais" : ""}`, r.andou == null ? "–" : `${r.andou}% do normal`],
    }[aba]);
    $("#mo-pares").innerHTML = `<table class="tbl mo-tbl"><thead><tr>${cab.map((c, i) => `<th class="${some.includes(i) ? "so-largo" : ""}">${c}</th>`).join("")}</tr></thead><tbody>${l.map((r) =>
      `<tr><td><button type="button" class="link" data-par="${escapeHtml(r.symbol)}" title="Abrir no gráfico">${escapeHtml(r.symbol)}</button></td>${linha(r).map((c, i) => `<td class="${some.includes(i + 1) ? "so-largo" : ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <p class="hint">${{ preco: "Os preços são os da sua corretora. Clique no par para abrir no gráfico.", desempenho: "Variação do par. Quando a moeda aparece em segundo no nome, par subindo quer dizer que ela caiu.", tecnica: "Alta: preço acima da média de 20, e ela acima da de 50. Queda: o contrário. Andou hoje: tamanho do dia comparado com a média de 14 dias. Descreve o que já aconteceu." }[aba]}</p>
      <button type="button" class="link" data-todos>${todos ? "Mostrar só os principais" : "Mostrar também as moedas menores"}</button>`;
  }
  function explicar(e) {
    if (e.fala) return `<li><b>Se falar em juros altos por mais tempo</b> ou preocupação com a inflação, o ${moeda} costuma subir.</li><li><b>Se falar em cortar juros</b> ou economia fraca, o ${moeda} costuma cair.</li><li><b>Se repetir o que já disse</b>, tende a mexer pouco.</li>`;
    if (!e.efeito) return "";
    const [a, b] = e.efeito === 1 ? ["subir", "cair"] : ["cair", "subir"], ref = e.previsao || e.anterior;
    return `<li><b>Acima d${e.previsao ? "o previsto" : "a anterior"}${ref ? ` (${escapeHtml(ref)})` : ""}</b>, o ${moeda} costuma ${a}.</li><li><b>Abaixo</b>, costuma ${b}.</li>`;
  }
  function pintarAgenda(a) {
    $("#mo-titulo").textContent = `${a.nome} (${moeda})`;
    $("#mo-perfil").innerHTML = `${escapeHtml(a.banco)}. <b>O que costuma mexer:</b> ${escapeHtml(a.mexe)}`;
    $("#mo-numeros").innerHTML = a.numeros.map((n) => `<div><span>${n.nome}</span><b>${escapeHtml(n.valor)}</b><small>antes ${escapeHtml(n.anterior || "–")}</small></div>`).join("");
    const agora = Date.now() / 1000, fut = a.eventos.filter((e) => e.time > agora - 600), pas = a.eventos.filter((e) => e.time <= agora - 600).reverse();
    const prox = [...fut].sort((x, y) => y.impacto - x.impacto || x.time - y.time)[0];
    const imp = (e) => `<span class="imp i${e.impacto}" title="Impacto ${["", "baixo", "médio", "forte"][e.impacto]}"><i></i><i></i><i></i></span>`;
    const falta = prox && Math.round((prox.time - agora) / 60);
    const item = (e) => `<details><summary><span class="mo-h">${hora(e.time)}</span>${imp(e)}<span>${escapeHtml(e.nome)}</span>${e.saiu ? `<b class="${e.sentido > 0 ? "up" : e.sentido < 0 ? "down" : ""}">${escapeHtml(e.saiu)}</b>` : ""}</summary>
      <p>${escapeHtml(e.oque)} ${e.saiu ? `Saiu ${escapeHtml(e.saiu)}. ` : ""}${e.previsao ? `Previsto ${escapeHtml(e.previsao)}. ` : ""}${e.anterior ? `Anterior ${escapeHtml(e.anterior)}.` : ""}${e.original !== e.nome ? `<small>${escapeHtml(e.original)}</small>` : ""}</p>${e.saiu ? "" : `<ul>${explicar(e)}</ul>`}</details>`;
    const lista = (l) => { let d = ""; return l.map((e) => { const x = dia(e.time), h = x !== d ? `<div class="mo-dia">${x}</div>` : ""; d = x; return h + item(e); }).join(""); };
    $("#mo-agenda").innerHTML = (prox ? `<div class="mo-prox"><div class="mo-dia">O mais importante que vem aí</div><b>${escapeHtml(prox.nome)}</b><div>${dia(prox.time)} às ${hora(prox.time)}${falta > 0 && falta < 1440 ? `, em ${falta >= 60 ? `${Math.floor(falta / 60)}h${String(falta % 60).padStart(2, "0")}` : `${falta} min`}` : ""} ${imp(prox)}</div><p>${escapeHtml(prox.oque)}</p><ul>${explicar(prox)}</ul></div>` : "")
      + (fut.length ? lista(fut) : `<p class="hint">Nada marcado para o ${moeda} nos próximos dias.</p>`) + (pas.length ? `<h3>Já saiu</h3>${lista(pas.slice(0, 8))}` : "")
      + `<p class="hint">O efeito é o mais comum, por regra fixa. O mercado pode já esperar o número e reagir ao contrário.</p>`;
  }
  function pintarNews(n) {
    $("#mo-news").innerHTML = n.manchetes.length ? n.manchetes.map((m) => `<a href="${escapeHtml(m.link)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(m.titulo)}</span><small>${dia(m.time)} ${hora(m.time)} · ${m.fonte}${m.lingua === "en" ? " · em inglês" : ""}</small></a>`).join("")
      : `<p class="hint">${n.erro ? "Não consegui buscar as manchetes agora." : `Nenhuma manchete recente sobre o ${moeda}.`}</p>`;
  }
  async function precos() {
    const m = moeda, t = todos;
    try { const r = await api(`/api/moedas/${m}/pares?todos=${t}`); if (m === moeda && t === todos) { dados = r; pintarPares(); } return r.falta; }
    catch (e) { if (m === moeda) { dados = { pares: [], erro: /503/.test(e.message) ? "Abra o MetaTrader 5 para ver os preços." : "Não consegui ler os preços agora." }; pintarPares(); } return 0; }
  }
  async function ciclo(id) {
    if (id !== vivo || !aberta()) return;
    const falta = await precos(), f = await api("/api/moedas").catch(() => null);
    if (f?.moedas.length) { forca = f; pintarForca(); }
    if (id === vivo) setTimeout(() => ciclo(id), falta || f?.falta ? 1200 : 4000);
  }
  function textos() {
    const m = moeda;
    api(`/api/moedas/${m}/agenda`).then((a) => m === moeda && pintarAgenda(a)).catch(() => { $("#mo-agenda").innerHTML = `<p class="hint">Agenda indisponível agora.</p>`; });
    api(`/api/moedas/${m}/manchetes`).then((n) => m === moeda && pintarNews(n)).catch(() => pintarNews({ manchetes: [], erro: true }));
  }
  function trocar(m) {
    moeda = m; store.set("moeda", m); dados = null; pintarForca(); pintarPares();
    $("#mo-titulo").textContent = m; $("#mo-perfil").textContent = $("#mo-numeros").textContent = ""; $("#mo-agenda").innerHTML = $("#mo-news").innerHTML = `<p class="hint">Buscando…</p>`;
    textos(); ciclo(++vivo);
  }
  function abrir() {
    if (!montada) {
      montada = true;
      $("#page-moedas").addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.moeda) trocar(d.moeda); else if (d.per) { per = d.per; store.set("moedaPer", per); pintarForca(); } else if (d.vista) { aba = d.vista; store.set("moedaAba", aba); pintarPares(); }
        else if (d.par) abrirPar(d.par); else if ("todos" in d) { todos = !todos; ciclo(++vivo); }
      });
      document.addEventListener("visibilitychange", () => { if (aberta()) ciclo(++vivo); });
      setInterval(() => aberta() && !$("#mo-agenda details[open]") && textos(), 120000);
    }
    trocar(moeda);
  }
  return { abrir };
}
