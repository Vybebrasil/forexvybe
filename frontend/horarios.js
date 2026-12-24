// Horário de cada bolsa, das sessões do forex e das horas que costumam mexer no preço, sempre no relógio de quem abriu.
// Cada horário fica no fuso da própria cidade: o horário de verão de lá já entra na conta. Feriados não entram.

const partes = (tz, t) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
  .formatToParts(t).filter((p) => p.type !== "literal").map((p) => [p.type, +p.value]));
const fuso = (tz, t) => { const p = partes(tz, t); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000; };
/** Instante (ms) em que são `min` minutos do dia `d` (dias a partir de hoje) na cidade. */
export function instante(tz, agora, d, min) {
  const p = partes(tz, agora), alvo = Date.UTC(p.year, p.month - 1, p.day + d, 0, min);
  const t = alvo - fuso(tz, alvo);
  return alvo - fuso(tz, t);
}
const hm = (h, m = 0) => h * 60 + m;
// a B3 encerra uma hora mais cedo enquanto os EUA estão no horário de verão
const veraoEUA = (t) => fuso("America/New_York", t) === -4 * 3600e3;

export const BOLSAS = [
  ["Sydney", "Australia/Sydney", hm(10), hm(16)],
  ["Tóquio", "Asia/Tokyo", hm(9), hm(15, 30), [hm(11, 30), hm(12, 30)]],
  ["Hong Kong", "Asia/Hong_Kong", hm(9, 30), hm(16), [hm(12), hm(13)]],
  ["Frankfurt", "Europe/Berlin", hm(9), hm(17, 30)],
  ["Londres", "Europe/London", hm(8), hm(16, 30)],
  ["B3, São Paulo", "America/Sao_Paulo", hm(10), (t) => (veraoEUA(t) ? hm(16, 55) : hm(17, 55))],
  ["Nova York", "America/New_York", hm(9, 30), hm(16)],
];
export const SESSOES = [
  ["Ásia", "Asia/Tokyo", hm(9), hm(18)],
  ["Londres", "Europe/London", hm(8), hm(17)],
  ["Nova York", "America/New_York", hm(8), hm(17)],
];
export const HORAS = [
  ["Dados fortes dos EUA", "America/New_York", hm(8, 30), "inflação, payroll, PIB"],
  ["Abre a bolsa de Nova York", "America/New_York", hm(9, 30), "o movimento costuma aumentar"],
  ["Fixing de Londres", "Europe/London", hm(16), "bancos fecham o preço de referência"],
  ["Virada do dia no forex", "America/New_York", hm(17), "spread alto; evite abrir posição"],
];

/** Período aberto agora ou o próximo: {abre, fecha, aberto, pausa}. */
export function periodo([, tz, ini, fim, pausa], agora) {
  for (let d = -1; d < 9; d++) {
    const abre = instante(tz, agora, d, ini), p = partes(tz, agora);
    if ([0, 6].includes(new Date(Date.UTC(p.year, p.month - 1, p.day + d)).getUTCDay())) continue;
    const fecha = instante(tz, agora, d, typeof fim === "function" ? fim(abre) : fim);
    if (agora >= fecha) continue;
    const volta = pausa && instante(tz, agora, d, pausa[1]);
    return { abre, fecha, aberto: agora >= abre, pausa: pausa && agora >= instante(tz, agora, d, pausa[0]) && agora < volta ? volta : null };
  }
  return null;
}

const soma = (l, k) => l.reduce((a, x) => a + x[k], 0);
/** Bloco de `n` horas seguidas com a maior (ou menor) soma de `campo`. */
function bloco(hs, n, campo, sinal) {
  let m = null;
  for (let i = 0; i < 24; i++) { const l = Array.from({ length: n }, (_, j) => hs.find((x) => x.ny === (i + j) % 24)); if (l.some((x) => !x)) continue; const v = soma(l, campo) * sinal; if (!m || v > m.v) m = { v, l }; }
  return m?.l;
}

export function criarHorarios({ state, $, fmtDur, pad, api, num, pipSize, alarmes }) {
  const medidas = new Map();
  /** Busca uma vez por par; pinta de novo quando chegar. */
  function medida(s) {
    if (!medidas.has(s)) { medidas.set(s, null); api(`/api/horas?symbol=${encodeURIComponent(s)}`).then((r) => { medidas.set(s, r); ult = ""; pintar(); }).catch(() => setTimeout(() => medidas.delete(s), 30000)); }
    return medidas.get(s);
  }
  function melhor(agora) {
    const s = state.symbol, r = s && medida(s);
    if (!r) return "<h3>Melhor horário para operar</h3><p class=\"hint\">Medindo…</p>";
    const bons = bloco(r.horas, 4, "anda", 1), fracos = bloco(r.horas, 3, "volume", -1);
    if (!bons || !fracos) return "";
    const ny = (x, mais = 0) => instante("America/New_York", agora, 0, hm(x + mais)), pip = pipSize(s, r.digits), med = (l) => soma(l, "anda") / l.length / pip;
    const de = (l) => `${h(ny(l[0].ny))} às ${h(ny(l.at(-1).ny, 1))}`, resto = r.horas.filter((x) => !bons.includes(x));
    const hs = [...r.horas].sort((a, b) => pct(ny(a.ny)) - pct(ny(b.ny))), max = Math.max(...hs.map((x) => x.anda)), nyAgora = partes("America/New_York", agora).hour;
    const jaCruza = bons[0].ny >= 7 && bons[0].ny <= 9, vol = soma(bons, "volume") / 4 / (soma(resto, "volume") / resto.length);
    const porque = jaCruza ? "É quando Londres e Nova York estão abertas juntas, as duas maiores praças do câmbio, e é a hora em que saem os dados fortes dos EUA." : "Foi o trecho do dia em que este par mais andou.";
    return `<h3>Melhor horário para operar ${s}</h3>
      <p class="hr-top"><b>${de(bons)}</b> ${bons.some((x) => x.ny === nyAgora) ? "Estamos nele agora." : ""}</p>
      <p>${porque} Cada hora anda uns <b>${num(med(bons), 0)} pips</b>, contra ${num(med(resto), 0)} no resto do dia, com ${num(vol, 1)}x mais negócios.</p>
      <div class="hr-graf" role="img" aria-label="Quanto o par anda em cada hora. Mais forte: ${de(bons)}">${hs.map((x) => `<div class="${bons.includes(x) ? "bom" : ""} ${x.ny === nyAgora ? "ja" : ""}" title="${h(ny(x.ny))}: anda ${num(x.anda / pip, 0)} pips"><i style="height:${Math.max(4, x.anda / max * 100)}%"></i><span>${new Date(ny(x.ny)).getHours() % 3 ? "" : new Date(ny(x.ny)).getHours() + "h"}</span></div>`).join("")}</div>
      <p><b>Evite ${de(fracos)}.</b> Quase ninguém negocia: o spread costuma abrir e o preço anda sem direção.</p>
      <p class="hint">Medido em cerca de ${Math.round(Math.max(...hs.map((x) => x.n)) / 5)} semanas deste par. "Negócios" é quantas vezes o preço mudou no MT5; o câmbio não tem um volume total público. Mais movimento paga melhor o custo, mas também bate no stop mais rápido. No teste que fizemos aqui, operar só na hora boa não fez setup ruim virar lucro.</p>`;
  }
  const h = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const falta = (t, agora) => { const m = Math.ceil((t - agora) / 60000); return m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : fmtDur(m); };
  const pct = (t) => { const d = new Date(t); return (d.getHours() * 60 + d.getMinutes()) / 14.4; };
  function barra(x, agora) {
    const a = pct(x.abre), f = pct(x.fecha) || 100, cls = x.aberto ? "on" : "";
    const seg = (i, j) => `<i class="${cls}" style="left:${i}%;width:${j - i}%"></i>`;
    return `<span class="hr-barra" aria-hidden="true">${a < f ? seg(a, f) : seg(a, 100) + seg(0, f)}<u style="left:${pct(agora)}%"></u></span>`;
  }
  const linha = (m, agora, tipo) => {
    const x = periodo(m, agora); if (!x) return "";
    const st = x.pausa ? `almoço, volta em ${falta(x.pausa, agora)}` : x.aberto ? `<b class="up">aberta</b>, fecha em ${falta(x.fecha, agora)}` : `abre em ${falta(x.abre, agora)}`;
    return `<div class="hr-l"><b>${m[0]}</b><span>${h(x.abre)} às ${h(x.fecha)}</span>${barra(x, agora)}<span class="hr-st">${st}</span>${alarmes().botao(`${tipo}:${m[0]}`)}</div>`;
  };
  function html(agora) {
    // na ordem do seu relógio
    const ordem = (l) => [...l].sort((a, b) => pct(periodo(a, agora).abre) - pct(periodo(b, agora).abre));
    const horas = HORAS.map(([n, tz, min, sub]) => ({ n, sub, t: periodo([n, tz, min, min + 1], agora).abre })).sort((a, b) => pct(a.t) - pct(b.t));
    const srv = state.conexao?.offset_servidor_s, dif = srv == null ? null : Math.round((srv + new Date(agora).getTimezoneOffset() * 60) / 360) / 10;
    return `${melhor(agora)}<h3>Que horas cada um abre</h3><p class="hint">Tudo no seu horário.${dif ? ` No relógio do MT5, ${dif > 0 ? "some" : "tire"} ${String(Math.abs(dif)).replace(".", ",")} h.` : ""}</p>
      <h3>Bolsas</h3>${ordem(BOLSAS).map((m) => linha(m, agora, "b")).join("")}
      <h3>Sessões do forex</h3>${ordem(SESSOES).map((m) => linha(m, agora, "s")).join("")}
      <h3>Horas marcadas que mexem no preço</h3>${horas.map((x) => `<div class="hr-l hr-h"><b>${x.n}</b><span>${h(x.t)}</span><span class="hr-st">${x.sub} · ${x.t <= agora ? "agora" : `em ${falta(x.t, agora)}`}</span>${alarmes().botao(`h:${x.n}`)}</div>`).join("")}
      <p class="hint">O forex abre domingo e fecha sexta, às ${h(instante("America/New_York", agora, 0, hm(17)))}, e não para entre um dia e outro. Feriado de cada país não aparece aqui.</p>`;
  }
  const pop = $("#horas-pop"), btn = $("#btn-sessao"); let ult = "";
  function pintar(agora = Date.now()) {
    const alvo = !pop.hidden ? pop : !$("#horas-aba").closest("[data-painel]").hidden ? $("#horas-aba") : null;
    if (!alvo) { ult = ""; return; }
    const k = alvo.id + Math.floor(agora / 60000) + !!state.conexao + state.symbol; if (k === ult) return;
    ult = k;
    if (!alvo.firstChild) { alvo.innerHTML = `<div class="al-q"></div><div></div>`; alvo.lastChild.addEventListener("click", (e) => alarmes().clique(e)); }
    alarmes().pintar(alvo.firstChild); alvo.lastChild.innerHTML = html(agora);
  }
  const fechar = () => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", (e) => { e.stopPropagation(); if (!pop.hidden) return fechar(); pop.hidden = false; btn.setAttribute("aria-expanded", "true"); pintar(); });
  pop.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", fechar);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  return { tick: (now) => pintar(now.getTime()), repintar: () => { ult = ""; pintar(); } };
}
