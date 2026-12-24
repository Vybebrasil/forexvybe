// Análise da operação aberta, ao lado da lista de posições. Só regras fixas sobre o que já está no gráfico:
// descreve, faz as contas e mostra o que observar. Não manda entrar, sair nem mexer em nada.
const TFS = ["M15", "H1", "H4", "D1"];
const pct = (v) => `${Math.round(v * 100)}%`;

/** Vendas ou compras juntas viram uma operação só. Sem stop (ou take) em alguma delas, a conta daquele lado não existe. */
export function contas(ps, preco, pip) {
  const liq = ps.reduce((s, p) => s + p.volume * p.dir, 0), vol = ps.reduce((s, p) => s + p.volume, 0), porLote = ps[0].porLote;
  const misto = ps.some((p) => p.dir !== ps[0].dir), dir = Math.sign(liq);
  const soma = (k) => (porLote == null || ps.some((p) => !p[k]) ? null : ps.reduce((s, p) => s + ((p[k] - p.entrada) * p.dir / pip) * porLote * p.volume - p.com, 0));
  const dist = (k) => (ps.some((p) => !p[k]) ? null : ps.reduce((s, p) => s + Math.abs(p[k] - preco) / pip * p.volume, 0) / vol);
  const perde = soma("sl"), ganha = soma("tp"), ds = dist("sl"), dt = dist("tp"), com = ps.reduce((s, p) => s + p.com, 0);
  const media = ps.reduce((s, p) => s + p.entrada * p.volume, 0) / vol;
  return { vol, liq, misto, dir, porLote, perde, ganha, ds, dt, com, media,
    zero: porLote ? media + dir * (com / (porLote * vol)) * pip : null,
    empata: perde < 0 && ganha > 0 ? -perde / (ganha - perde) : null,       // acerto que deixa tudo no zero a zero
    acaso: ds != null && dt != null && ds + dt > 0 ? ds / (ds + dt) : null };   // preço andando ao acaso: take antes do stop
}
/** Preço parado: o maior grupo de velas fechadas (4 a 12), contando da última, que cabe em menos de duas velas normais. */
export function pausa(bars, atr) {
  const b = bars.slice(0, -1); let r = null;
  for (let n = 4; n <= 12 && n <= b.length; n++) {
    const v = b.slice(-n), hi = Math.max(...v.map((x) => x.high)), lo = Math.min(...v.map((x) => x.low));
    if (hi - lo > 1.8 * atr) break;
    r = { n, hi, lo };
  }
  return r;
}

export function criarAnaliseOp({ $, state, store, posicoes, resumo, px, num, money, pip, escapeHtml, abrir }) {
  const el = $("#op-analise"); let pintado = "";
  el.addEventListener("click", (e) => { const s = e.target.closest("[data-abre-par]")?.dataset.abrePar; if (s) abrir(s); });

  /** Guarda o stop e o take de antes da última mudança, para comparar. Ajustes seguidos em 2 minutos contam como um. */
  function mudancas(ps) {
    const g = store.get("antesOp", {}), abertas = new Set((state.banca?.posicoes || []).map((p) => String(p.ticket))); let mexeu = false;
    for (const k in g) if (!abertas.has(k)) { delete g[k]; mexeu = true; }
    for (const p of ps) {
      const x = g[p.ticket];
      if (!x) { g[p.ticket] = { sl: p.sl, tp: p.tp }; mexeu = true; continue; }
      if (x.sl === p.sl && x.tp === p.tp) continue;
      if (!x.antes || Date.now() - x.t > 120000) x.antes = { sl: x.sl, tp: x.tp };
      x.sl = p.sl; x.tp = p.tp; x.t = Date.now(); mexeu = true;
      if (x.antes.sl === x.sl && x.antes.tp === x.tp) delete x.antes;
    }
    if (mexeu) store.set("antesOp", g);
    return ps.some((p) => g[p.ticket].antes) ? ps.map((p) => ({ ...p, ...(g[p.ticket].antes || {}) })) : null;
  }

  function montar() {
    const ps = posicoes(), an = state.analise, bars = state.bars, outras = [...new Set((state.banca?.posicoes || []).map((p) => p.symbol))];
    if (!outras.length) return "";
    if (!ps.length) return `<p class="ao-n">Para ver a análise, abra o gráfico: ${outras.map((s) => `<button type="button" class="link" data-abre-par="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join(" ")}</p>`;
    if (!an || !bars.length) return `<p class="ao-n">Carregando a análise…</p>`;
    const P = pip(), preco = state.banca.posicoes.find((p) => p.symbol === state.symbol).preco_atual, c = contas(ps, preco, P), atr = an.resumo?.atr || 0;
    const saldo = state.banca.risco_aberto?.patrimonio, d1 = resumo.dados(), antes = mudancas(ps), ca = antes && contas(antes, preco, P);
    const d = c.dir, baixo = d < 0, nome = ps.length === 1 ? (baixo ? "sua venda" : "sua compra") : baixo ? "suas vendas" : "suas compras", pps = (v) => `${num(v, 1)} pips`;
    if (c.misto) return `<div class="ao-t"><b>Você está comprado e vendido em ${escapeHtml(state.symbol)} ao mesmo tempo.</b> ${Math.abs(c.liq) < 0.005 ? "Uma anula a outra: o resultado quase não muda mais, só o custo." : `Uma parte anula a outra: no fim, sobra ${num(Math.abs(c.liq))} lote ${d > 0 ? "comprado" : "vendido"}.`}</div><p class="ao-n">Com os dois lados abertos, a análise de favor e contra não vale. Quanto elas valem juntas em cada preço está no painel da direita (tecla F).</p>`;

    const favor = [], contra = [], ver = [], perto = (a, b) => Math.abs(a - b) / P;
    // direção dos tempos
    const ld = TFS.filter((t) => d1.lado[t] != null), sim = ld.filter((t) => d1.lado[t] === d), nao = ld.filter((t) => d1.lado[t] === -d);
    if (sim.length) favor.push(`${sim.join(", ")} ${sim.length > 1 ? "apontam" : "aponta"} para ${baixo ? "baixo" : "cima"}.`);
    if (nao.length) contra.push(`${nao.join(", ")} ${nao.length > 1 ? "apontam" : "aponta"} para ${baixo ? "cima" : "baixo"}.`);
    const ema = state.emaData?.at(-1)?.value;
    if (ema && perto(preco, ema) > 0.3) ((preco - ema) * d > 0 ? favor : contra).push(`O preço está ${preco > ema ? "acima" : "abaixo"} da média de 20.`);
    // padrões e canal recentes
    for (const f of (an.padroes?.candles || []).filter((x) => x.ha <= 8).slice(-2)) (f.dir === d ? favor : contra).push(`${escapeHtml(f.nome)} há ${f.ha + 1} vela${f.ha ? "s" : ""}, em ${px(f.preco)}.`);
    for (const f of (an.padroes?.figuras || []).filter((x) => x.estado === "confirmado").slice(-1)) (f.dir === d ? favor : contra).push(`${escapeHtml(f.nome)} confirmado.`);
    const cn = an.camadas?.toque?.canal;
    if (cn?.rompido) (cn.rompido === d ? favor : contra).push(`${cn.tipo === "funil" ? "O funil" : "O canal"} foi rompido para ${cn.rompido > 0 ? "cima" : "baixo"}.`);

    // lugares marcados entre o preço, o stop e o take
    const lugares = [...(an.camadas?.toque?.zonas || []).map((z) => ({ n: `${z.de > preco ? "a resistência" : "o suporte"} ${z.tfs.join("+")}`, x: z.de > preco ? z.de : z.ate, fora: z.de > preco || z.ate < preco })),
      ...resumo.todos(an.niveis).map((n) => ({ n: `a ${n.nome}`.replace(/^a (topo|fundo)/, "o $1"), x: n.preco, fora: true }))].filter((l) => l.fora);
    const stop = ps.every((p) => p.sl) ? ps.reduce((s, p) => s + p.sl * p.volume, 0) / c.vol : null, take = ps.every((p) => p.tp) ? ps.reduce((s, p) => s + p.tp * p.volume, 0) / c.vol : null;
    const alem = (x, y) => (x - y) * d;                                    // > 0: x está mais a favor que y
    if (stop == null) contra.push(`<b class="down">${ps.length > 1 ? "Há operação sem stop" : "Está sem stop"}: a perda não tem limite definido.</b>`);
    else if (alem(stop, c.media) >= 0) favor.push("O stop já está no lucro ou na entrada, antes da comissão.");
    if (stop != null && c.ds > 0) {
      const protege = lugares.filter((l) => alem(preco, l.x) > 0 && alem(l.x, stop) > 0).sort((a, b) => perto(a.x, preco) - perto(b.x, preco))[0];
      const depois = lugares.filter((l) => alem(stop, l.x) > 0 && Math.abs(l.x - stop) < 1.5 * atr).sort((a, b) => perto(a.x, stop) - perto(b.x, stop))[0];
      if (protege) favor.push(`Antes do stop ainda há ${protege.n} (${px(protege.x)}).`);
      if (atr && c.ds * P < atr) contra.push(`O stop está a ${pps(c.ds)}, menos que uma vela normal do ${state.tf} (${num(atr / P, 1)}).`);
      if (!protege && depois) contra.push(`O stop fica antes d${depois.n} (${px(depois.x)}): o preço pode te tirar e só depois virar.`);
    }
    if (take != null) {
      const meio = lugares.filter((l) => alem(l.x, preco) > 0 && alem(take, l.x) > 0).sort((a, b) => perto(a.x, preco) - perto(b.x, preco));
      if (meio.length) contra.push(`Para chegar ao take, precisa passar ${meio[0].n.replace(/^a /, "pela ").replace(/^o /, "pelo ")} (${px(meio[0].x)}).`); else favor.push("Não há nenhum lugar marcado entre o preço e o take.");
      if (d1.max != null && d1.media) { const precisa = (Math.max(d1.max, take) - Math.min(d1.min, take)) / P; if (precisa > (d1.max - d1.min) / P + 0.5 && precisa > 0.9 * d1.media) contra.push(`O take pede um dia de ${num(precisa, 0)} pips; a média é ${num(d1.media, 0)}.`); }
    }

    // o que observar
    const pa = atr ? pausa(bars, atr) : null, ult = bars.slice(-7, -1), hi = pa ? pa.hi : Math.max(...ult.map((b) => b.high)), lo = pa ? pa.lo : Math.min(...ult.map((b) => b.low));
    const bom = baixo ? lo : hi, ruim = baixo ? hi : lo, seg = lugares.filter((l) => alem(l.x, bom) > 0).sort((a, b) => perto(a.x, bom) - perto(b.x, bom))[0];
    const ate = take != null && alem(take, bom) > 0 && (!seg || alem(seg.x, take) >= 0) ? "o próximo ponto é o seu take" : seg ? `o próximo ponto é ${seg.n} (${px(seg.x)})` : "não há nada marcado adiante";
    ver.push(`<b>Fechar ${baixo ? "abaixo" : "acima"} de ${px(bom)}:</b> anda a seu favor; ${ate}.`);
    ver.push(`<b>Fechar ${baixo ? "acima" : "abaixo"} de ${px(ruim)}:</b> anda contra${stop == null ? "." : alem(stop, ruim) >= 0 ? "; seu stop vem antes disso." : `; dali ao stop são ${pps(perto(stop, ruim))}.`}`);
    const agora = Date.now() / 1000, nt = (an.marcos || []).filter((m) => m.tipo === "noticia" && m.impacto >= 3 && m.time > agora && m.time < agora + 43200).sort((a, b) => a.time - b.time)[0];
    if (nt) { const m = Math.round((nt.time - agora) / 60); ver.push(`<b>Notícia em ${m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`}:</b> ${escapeHtml(nt.nome)} (${escapeHtml(nt.moeda)}). Ela pode pular o stop e aumentar a perda.`); }

    const lado = sim.length > nao.length ? "a favor" : nao.length > sim.length ? "contra" : "", frase = !ld.length ? "Lendo os tempos maiores…" : lado ? `A tendência está ${lado} ${lado === "contra" ? "" : "d"}${ps.length > 1 ? "as" : "a"} ${nome} (${(lado === "a favor" ? sim : nao).length} de ${ld.length} tempos)` : "Os tempos discordam entre si";
    const titulo = `${frase}${ld.length ? pa ? `, mas o preço está parado há ${pa.n} velas, entre ${px(pa.lo)} e ${px(pa.hi)}.` : "." : ""}`;
    const junta = ps.length > 1 ? ` São ${ps.length} operações, mas uma aposta só, de ${num(c.vol)} lote.` : "";

    // contas, com a coluna de antes quando o stop ou o take mudou
    const din = (v) => (v == null ? "sem limite" : `<b class="${v >= 0 ? "up" : "down"}">${money(v)}</b>`), l = (n, f, dica = "") => `<tr${dica ? ` title="${dica}"` : ""}><td>${n}</td>${ca ? `<td class="ao-a">${f(ca)}</td>` : ""}<td>${f(c)}</td></tr>`;
    const tab = `<table>${ca ? `<thead><tr><th></th><th>Antes</th><th>Agora</th></tr></thead>` : ""}<tbody>
      ${l("No stop", (k) => `${din(k.perde)}`, "Se todas baterem no stop, já com a comissão. Com notícia ou salto de preço pode ser mais.")}
      ${saldo && c.perde < 0 ? l("Parte da banca", (k) => (k.perde < 0 ? `${num(-k.perde / saldo * 100, 1)}%` : "–"), "Quanto da sua banca vai embora se bater no stop.") : ""}
      ${l("No take", (k) => (k.ganha == null ? "sem take" : din(k.ganha)), "Se todas baterem no take, já com a comissão.")}
      ${l("Pips: stop / take", (k) => `${k.ds == null ? "–" : num(k.ds, 1)} / ${k.dt == null ? "–" : num(k.dt, 1)}`, "Pips do preço de agora até o stop / até o take.")}
      ${l("Para empatar", (k) => (k.empata == null ? "–" : `acertar ${pct(k.empata)}`), "De operações iguais a esta, quantas precisam dar certo para não perder dinheiro.")}
      ${l("Chance ao acaso", (k) => (k.acaso == null ? "–" : pct(k.acaso)), "Chance de o take vir antes do stop se o preço andasse ao acaso, só pela distância. Não é previsão.")}
      ${c.zero ? `<tr title="Preço em que todas juntas pagam a comissão"><td>Zero a zero</td>${ca ? "<td></td>" : ""}<td>${px(c.zero)}</td></tr>` : ""}</tbody></table>`;
    const lista = (t, cls, x, vazio) => `<div><h4 class="${cls}">${t}</h4>${x.length ? `<ul>${x.map((y) => `<li>${y}</li>`).join("")}</ul>` : `<p class="ao-n">${vazio}</p>`}</div>`;
    return `<div class="ao-t"><b>${titulo}</b>${junta}</div><div class="ao-g">${lista("A favor", "up", favor, "Nada marcado.")}${lista("Contra", "down", contra, "Nada marcado.")}${lista("O que observar", "", ver, "")}<div><h4>As contas</h4>${tab}</div></div>
      <p class="ao-n">Regras fixas sobre o gráfico de ${escapeHtml(state.symbol)} ${state.tf}. Descreve o que já aconteceu; nos testes, zonas e padrões sozinhos não deram lucro. A decisão é sua.</p>`;
  }
  function pintar() {
    let h; try { h = montar(); } catch (e) { console.error("análise da operação", e); h = `<p class="ao-n">Não consegui montar a análise agora.</p>`; }
    if (h === pintado) return;
    el.innerHTML = h; el.hidden = !h; el.parentElement.classList.toggle("tem-an", !!h); pintado = h;
  }
  return { pintar };
}
