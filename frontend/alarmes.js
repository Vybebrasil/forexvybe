// =====================================================================
// Alarmes de horário: aberturas, virada do dia e horários seus. Só avisa, não mexe em ordem. Precisa do painel aberto.
// =====================================================================
import { BOLSAS, SESSOES, HORAS, periodo } from "./horarios.js";

const ANTES = [0, 5, 10, 15, 30], ATRASO = 5 * 60000, TOCA = 40000;
/** Tudo que tem hora marcada: chave, nome no aviso e quando acontece. */
const EVENTOS = new Map([
  ...BOLSAS.map((b) => [`b:${b[0]}`, { nome: `Abertura da bolsa: ${b[0]}`, m: b }]),
  ...SESSOES.map((s) => [`s:${s[0]}`, { nome: `Abertura da sessão: ${s[0]}`, m: s }]),
  ...HORAS.map(([n, tz, min]) => [`h:${n}`, { nome: n, m: [n, tz, min, min + 1] }]),
]);

/** Próximo toque de um horário marcado, já descontada a antecedência. */
export function proximoEvento(chave, antes, agora) {
  const m = EVENTOS.get(chave)?.m; if (!m) return null;
  let p = periodo(m, agora);
  if (p && p.abre - antes * 60000 <= agora) p = periodo(m, p.fecha + 1000);
  return p && { toca: p.abre - antes * 60000, quando: p.abre };
}
/** Próximo toque de um horário seu, no relógio do computador. */
export function proximoMeu(a, agora) {
  if (a.rep === "uma") return { toca: a.t, quando: a.t };
  const [h, m] = a.hora.split(":").map(Number);
  for (let d = 0; d < 8; d++) { const x = new Date(agora); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); if (+x > agora && ![0, 6].includes(x.getDay())) return { toca: +x, quando: +x }; }
  return null;
}

export function criarAlarmes({ $, store, beep, escapeHtml, pad, mudou }) {
  const ler = () => ({ ev: [], meus: [], antes: 5, ...store.get("alarmes", {}) });
  let dados = ler(), prox = new Map(), toque = null;
  const h = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function marcar(agora = Date.now()) {
    prox = new Map();
    for (const k of dados.ev) { const p = proximoEvento(k, dados.antes, agora); if (p) prox.set(k, p); }
    for (const a of dados.meus) { const p = proximoMeu(a, agora); if (p) prox.set(a.id, p); }
  }
  const salvar = () => { store.set("alarmes", dados); marcar(); mudou(); };
  function parar() { if (toque) clearInterval(toque.id); toque = null; }
  function avisar(linhas, tarde) {
    parar();
    const txt = linhas.join(" · "), el = $("#aviso");
    el.innerHTML = `<b>${escapeHtml(tarde ? `Passou enquanto o painel estava parado: ${txt}` : txt)}</b><button type="button">Parar</button>`;
    el.hidden = false; el.lastChild.onclick = () => { parar(); el.hidden = true; };
    try { if (window.Notification && Notification.permission === "granted") new Notification(txt); } catch { /* sem notificação */ }
    if (tarde) return;
    const ate = Date.now() + TOCA, som = () => { beep(880); setTimeout(() => beep(1100), 230); };
    som(); toque = { id: setInterval(() => { if (Date.now() > ate || el.hidden) parar(); else som(); }, 1600) };
  }
  function tick(agora) {
    const hora = [], tarde = [];
    for (const [k, p] of prox) {
      if (agora < p.toca) continue;
      const meu = dados.meus.find((a) => a.id === k), nome = meu ? meu.nome || "Alarme" : EVENTOS.get(k).nome, min = Math.round((p.quando - agora) / 60000);
      (agora - p.toca > ATRASO ? tarde : hora).push(`${nome} às ${h(p.quando)}${min > 0 ? `, em ${min} min` : ""}`);
      if (meu?.rep === "uma") dados.meus = dados.meus.filter((a) => a !== meu);
    }
    if (!hora.length && !tarde.length) return;
    salvar();
    if (hora.length) avisar(hora, false); else avisar(tarde, true);
  }
  const pedir = () => { beep(); try { if (window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch { /* */ } };

  const botao = (k) => { const on = dados.ev.includes(k); return `<button type="button" class="al-b${on ? " on" : ""}" data-al-ev="${escapeHtml(k)}" aria-pressed="${on}" aria-label="${on ? "Tirar o aviso" : "Avisar"}: ${escapeHtml(EVENTOS.get(k).nome)}">${on ? "Avisando" : "Avisar"}</button>`; };
  /** Quadro dos alarmes: fica num lugar próprio, para a tela não apagar o que está sendo digitado. */
  function pintar(el) {
    if (!el.firstChild) {
      el.innerHTML = `<h3>Alarmes</h3><form class="al-f"><input type="time" required aria-label="Hora do alarme"><input type="text" maxlength="60" placeholder="Para quê? (opcional)" aria-label="Nome do alarme">
        <select aria-label="Repetição"><option value="uma">uma vez</option><option value="uteis">segunda a sexta</option></select><button class="btn-primary">Criar alarme</button></form><div class="al-l"></div>
        <label class="al-a">Nos horários da lista abaixo, avisar <select aria-label="Antecedência">${ANTES.map((m) => `<option value="${m}">${m ? `${m} min antes` : "na hora"}</option>`).join("")}</select></label>
        <p class="hint">Toca por 40 segundos, com o painel aberto no navegador e o computador acordado.</p>`;
      el.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        const [hora, nome] = el.querySelectorAll("input"), rep = el.querySelector("form select").value, [a, b] = hora.value.split(":").map(Number), x = new Date(); x.setHours(a, b, 0, 0);
        if (+x <= Date.now()) x.setDate(x.getDate() + 1);
        dados.meus.push({ id: `m${Date.now()}`, hora: hora.value, nome: nome.value.trim(), rep, t: +x }); nome.value = ""; pedir(); salvar();
      });
      el.querySelector(".al-a select").addEventListener("change", (e) => { dados.antes = +e.target.value; salvar(); });
      el.addEventListener("click", (e) => { const id = e.target.closest("[data-al-x]")?.dataset.alX; if (id) { dados.meus = dados.meus.filter((a) => a.id !== id); salvar(); } });
    }
    el.querySelector(".al-a select").value = dados.antes;
    const dia = (t) => { const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return d === 0 ? "hoje" : d === 1 ? "amanhã" : new Date(t).toLocaleDateString("pt-BR", { weekday: "long" }); };
    el.querySelector(".al-l").innerHTML = [...dados.meus].sort((a, b) => a.hora.localeCompare(b.hora)).map((a) => `<div><b>${a.hora}</b><span>${escapeHtml(a.nome || "Alarme")}</span><small>${a.rep === "uma" ? dia(a.t) : "segunda a sexta"}</small><button type="button" class="link" data-al-x="${a.id}" aria-label="Apagar o alarme das ${a.hora}">Apagar</button></div>`).join("");
  }
  const clique = (e) => { const k = e.target.closest("[data-al-ev]")?.dataset.alEv; if (!k) return; const on = dados.ev.includes(k); dados.ev = on ? dados.ev.filter((x) => x !== k) : [...dados.ev, k]; if (!on) pedir(); salvar(); };
  addEventListener("storage", (e) => { if (e.key === "brooks.alarmes") { dados = ler(); marcar(); mudou(); } });
  marcar();
  return { tick, pintar, botao, clique };
}
