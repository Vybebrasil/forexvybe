// =====================================================================
// Notícias: o que vem, o que costuma causar, quanto mexeu em cada par e a projeção no gráfico.
// =====================================================================
export function criarNoticias({ $, api, num, store, escapeHtml, verNoGrafico, minhas }) {
  let ag = null, sel = null, moeda = store.get("ntMoeda2", "minhas"), nivel = store.get("ntNivel", 3), montada = false, velhas = false;
  const ef = new Map(), esc = escapeHtml;
  const hora = (t) => new Date(t * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const data = (t) => new Date(t * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
  const dia = (t) => { const d = new Date(t * 1000), dif = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return dif === 0 ? "Hoje" : dif === 1 ? "Amanhã" : dif === -1 ? "Ontem" : d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" }); };
  const imp = (i) => `<span class="imp i${i}" title="Impacto ${["", "baixo", "médio", "forte"][i]}"><i></i><i></i><i></i></span>`;
  const falta = (t) => { const m = Math.round((t - Date.now() / 1000) / 60); return m <= 0 ? `há ${m > -60 ? `${-m} min` : `${Math.floor(-m / 60)} h`}` : m < 60 ? `em ${m} min` : m < 2880 ? `em ${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `em ${Math.round(m / 1440)} dias`; };
  const seta = (d) => (d > 0 ? `<b class="up">sobe</b>` : `<b class="down">cai</b>`), ladoDe = (s, m) => (m === "CNY" ? 1 : s.slice(0, 3) === m ? 1 : -1);

  const lista = () => (ag?.eventos || []).filter((e) => (!moeda || (moeda === "minhas" ? minhas().includes(e.moeda) : e.moeda === moeda)) && e.impacto >= nivel);
  function pintarLista() {
    const l = lista(), agora = Date.now() / 1000, fut = l.filter((e) => e.time > agora - 900), pas = l.filter((e) => e.time <= agora - 900).reverse();
    $("#nt-moedas").innerHTML = ["minhas", "", "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"].map((m) => `<button type="button" data-m="${m}" class="${m === moeda ? "on" : ""}" aria-pressed="${m === moeda}" ${m === "minhas" ? `title="${minhas().join(", ")}"` : ""}>${m === "minhas" ? "Minhas moedas" : m || "Todas"}</button>`).join("");
    $("#nt-forte").innerHTML = [[3, "Fortes"], [2, "Importantes"], [1, "Tudo"]].map(([v, n]) => `<button type="button" data-f="${v}" class="${v === nivel ? "on" : ""}" aria-pressed="${v === nivel}">${n}</button>`).join("");
    const linhas = (x) => { let d = ""; return x.map((e) => { const q = dia(e.time), h = q !== d ? `<div class="mo-dia">${q}</div>` : ""; d = q; return `${h}<button type="button" class="nt-l ${e.id === sel ? "on" : ""}" data-id="${esc(e.id)}"><span>${hora(e.time)}</span><b>${e.moeda}</b>${imp(e.impacto)}<span class="nt-n">${esc(e.nome)}</span>${e.saiu ? `<b class="${e.sentido > 0 ? "up" : e.sentido < 0 ? "down" : ""}">${esc(e.saiu)}</b>` : `<small>${e.previsao ? `prev. ${esc(e.previsao)}` : ""}</small>`}</button>`; }).join(""); };
    $("#nt-lista").innerHTML = ag ? (linhas(fut) || `<p class="hint">${ag.erro || "Nada por vir nesta semana com esse filtro."}</p>`) + (pas.length ? `<h3>Já saiu</h3>${linhas(velhas ? pas : pas.slice(0, 4))}${pas.length > 4 ? `<button type="button" class="link" data-velhas>${velhas ? "Mostrar menos" : `Ver mais ${pas.length - 4}`}</button>` : ""}` : "") : `<p class="hint">Buscando…</p>`;
  }
  function cenarios(e) {
    const ps = e.pares.slice(0, 4), efeito = (d) => ps.map((s) => `${s} ${seta(d * ladoDe(s, e.moeda))}`).join(", ");
    const c = e.fala ? [["Se o tom for de juros altos por mais tempo", 1], ["Se o tom for de cortar juros ou de economia fraca", -1]]
      : e.efeito ? [[`Se vier acima d${e.previsao ? "o previsto" : "a anterior"}${e.previsao || e.anterior ? ` (${esc(e.previsao || e.anterior)})` : ""}`, e.efeito], ["Se vier abaixo", -e.efeito]] : [];
    return c.length ? `<h3>O que costuma acontecer</h3><table class="nt-c">${c.map(([t, d]) => `<tr><td>${t}</td><td>${efeito(d)}</td></tr>`).join("")}<tr><td>${e.fala ? "Se repetir o que já disse" : "Se vier igual ao previsto"}</td><td>tende a mexer pouco</td></tr></table>` : "";
  }
  function pintarEfeito(e) {
    const r = e.pares.map((s) => ef.get(`${e.id}|${s}`)), n1 = (v) => (v == null ? "–" : num(v, v < 10 ? 1 : 0)), el = $("#nt-efeito");
    if (!el) return;
    const tem = r.some((x) => x?.h1 != null), carregando = r.some((x) => x === undefined);
    el.innerHTML = `<h3>${tem ? "Quanto costuma mexer, em pips" : "O normal nesse horário, em pips"}</h3><table class="tbl"><thead><tr><th>Gráfico</th>${tem ? `<th>15 min</th><th>1 hora</th><th class="so-largo">Normal em 1 h</th><th>Seguiu o resultado</th>` : "<th>15 min</th><th>1 hora</th>"}<th></th></tr></thead><tbody>${e.pares.map((s, i) => {
      const x = r[i], ver = `<button type="button" class="link" data-ver="${s}">Ver no gráfico</button>`;
      return `<tr><td><b>${s}</b></td>${x === undefined ? `<td colspan="${tem ? 4 : 2}">medindo…</td>` : tem ? `<td>${n1(x?.m15)}</td><td>${n1(x?.h1)}${x?.h1 && x.normal60 ? ` <small>${num(x.h1 / x.normal60, 1)}x</small>` : ""}</td><td class="so-largo">${n1(x?.normal60)}</td><td>${x?.surpresas >= 6 ? `${x.seguiu} de ${x.surpresas}` : "–"}</td>` : `<td>${n1(x?.normal15)}</td><td>${n1(x?.normal60)}</td>`}<td>${ver}</td></tr>`; }).join("")}</tbody></table>
      <p class="hint">${tem ? `Metade das vezes andou mais que isso, metade menos. ${Math.max(...r.map((x) => x?.n || 0))} casos em até 2 anos. "Seguiu o resultado": uma hora depois, o preço estava do lado que o número indicava. Metade é o mesmo que cara ou coroa.`
        : carregando ? "" : ag.medido ? "Esta notícia tem poucos casos guardados para medir." : "Para eu medir quanto esta notícia mexe, o MT5 precisa estar com o indicador ForexLin novo: troque o tempo do gráfico lá e volte."}</p>`;
    const p = r.find((x) => x?.ultimos?.length);
    $("#nt-ult").innerHTML = p ? `<h3>Últimas vezes no ${p.symbol}</h3><table class="tbl"><thead><tr><th>Data</th><th>Previsto</th><th>Saiu</th><th>Depois de 1 hora</th></tr></thead><tbody>${p.ultimos.map((c) => `<tr><td>${data(c.time)}</td><td>${esc(c.previsao || "–")}</td><td>${esc(c.saiu || "–")}</td><td>${c.foi > 0 ? "subiu" : "caiu"} ${num(c.foi, 1)}</td></tr>`).join("")}</tbody></table>` : "";
  }
  function pintarDetalhe() {
    const e = ag?.eventos.find((x) => x.id === sel), el = $("#nt-det");
    if (!e) { el.innerHTML = ""; return; }
    el.innerHTML = `<h2>${esc(e.nome)}</h2><p class="nt-q">${e.moeda}, ${dia(e.time).toLowerCase()} às ${hora(e.time)}, <span id="nt-falta">${falta(e.time)}</span> ${imp(e.impacto)}</p><p>${esc(e.oque)}</p>
      <div class="mo-numeros">${[["Previsto", e.previsao], ["Anterior", e.anterior], ["Saiu", e.saiu]].filter((x) => x[1]).map(([n, v]) => `<div><span>${n}</span><b>${esc(v)}</b></div>`).join("")}</div>
      ${e.saiu ? "" : cenarios(e)}<div id="nt-efeito"></div><div id="nt-ult"></div><p class="hint">${e.original !== e.nome ? `Nome no calendário: ${esc(e.original)}. ` : ""}O efeito é o mais comum, por regra fixa. O mercado pode já esperar o número e reagir ao contrário.</p>`;
    pintarEfeito(e);
  }
  async function medir(e) {
    for (const s of e.pares) {
      if (sel !== e.id) return;
      const k = `${e.id}|${s}`;
      if (ef.get(k)) continue;
      ef.set(k, await pedir(e, s)); if (sel === e.id) pintarEfeito(e);
    }
  }
  const pedir = (e, s) => api(`/api/noticias/efeito?${new URLSearchParams({ moeda: e.moeda, codigo: e.codigo, symbol: s, quando: e.time })}`).catch(() => null);
  function escolher(id) { sel = id; pintarLista(); pintarDetalhe(); const e = ag?.eventos.find((x) => x.id === id); if (e) medir(e); }
  async function ler() {
    try { const r = await api("/api/noticias"); if (ag && r.medido !== ag.medido) ef.clear(); ag = r; } catch { if (!ag) ag = { eventos: [], erro: "Não consegui buscar as notícias agora." }; }
  }
  const padrao = () => { const l = lista().filter((e) => e.time > Date.now() / 1000 - 900); return (l.filter((e) => e.time < Date.now() / 1000 + 86400).sort((a, b) => b.impacto - a.impacto || a.time - b.time)[0] || l[0] || lista()[0])?.id; };
  const ver = async (e, s) => verNoGrafico(e, ef.get(`${e.id}|${s}`) || await pedir(e, s), s);
  async function abrir() {
    if (!montada) {
      montada = true;
      $("#page-noticias").addEventListener("click", (ev) => {
        const b = ev.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.id) { escolher(d.id); if (innerWidth < 700) $("#nt-det").scrollIntoView({ behavior: "smooth" }); }
        else if ("velhas" in d) { velhas = !velhas; pintarLista(); }
        else if ("m" in d || "f" in d) { if ("m" in d) { moeda = d.m; store.set("ntMoeda2", moeda); } else { nivel = +d.f; store.set("ntNivel", nivel); } if (!lista().some((e) => e.id === sel)) escolher(padrao()); else pintarLista(); }
        else if (d.ver) ver(ag.eventos.find((e) => e.id === sel), d.ver);
      });
      setInterval(() => { const e = ag?.eventos.find((x) => x.id === sel), f = $("#nt-falta"); if (e && f) f.textContent = falta(e.time); }, 20000);
      setInterval(async () => { if (!$("#page-noticias").classList.contains("on") || document.hidden) return; const antes = JSON.stringify(ag); await ler(); if (JSON.stringify(ag) !== antes) escolher(ag.eventos.some((e) => e.id === sel) ? sel : padrao()); }, 60000);
    }
    pintarLista(); await ler();
    escolher(ag.eventos.some((e) => e.id === sel) ? sel : padrao());
  }
  return {
    abrir,
    /** Da bolinha do gráfico: acha a notícia pelo horário e pela moeda e projeta no par aberto. */
    async projetar(time, m, s) { if (!ag) await ler(); const l = (ag?.eventos || []).filter((x) => x.moeda === m && Math.abs(x.time - time) < 60).sort((a, b) => b.impacto - a.impacto); if (l[0]) await ver(l[0], s); return !!l[0]; },
    mostrar(time, m) { const e = ag?.eventos.find((x) => x.moeda === m && Math.abs(x.time - time) < 60); if (e) sel = e.id; },
  };
}
