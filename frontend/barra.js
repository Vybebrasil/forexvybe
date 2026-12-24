// Barra de desenho à esquerda do gráfico. Ferramentas parecidas moram no mesmo botão, que guarda a última usada.
const OLHO = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/>', LUPA = '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M8 10.5h5"/>', CAD = '<rect x="5" y="11" width="14" height="9" rx="1.5"/>';
const I = {
  cursor: '<path d="M5 3l14 8-6 2-3 6z"/>',
  trend: '<path d="M5 18L19 6"/><circle cx="4" cy="19" r="1.7"/><circle cx="20" cy="5" r="1.7"/>',
  ray: '<path d="M6 17L22 6"/><circle cx="4.5" cy="18" r="1.7"/>',
  reta: '<path d="M2 20L22 4"/><circle cx="8" cy="15.2" r="1.7"/><circle cx="16" cy="8.8" r="1.7"/>',
  hline: '<path d="M2 12h20"/><circle cx="12" cy="12" r="1.7"/>',
  vline: '<path d="M12 2v20"/><circle cx="12" cy="12" r="1.7"/>',
  seta: '<path d="M4 20L19 5M11 5h8v8"/>',
  canal: '<path d="M3 15L16 4M8 20L21 9"/>',
  fib: '<path d="M4 5h16M4 10h16M4 14h16M4 19h16"/>',
  fibext: '<path d="M3 18l5-9 4 5M13 5h8M13 10h8M13 14h8"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  elipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
  pincel: '<path d="M4 20c4 0 5-1.5 5-4a2.5 2.5 0 015 0c0 3-4 4-10 4zM13 13.5L20 4"/>',
  text: '<path d="M5 6h14M12 6v13"/>',
  compra: '<path d="M4 4h16v10H4zM4 17h16v3H4z"/><path d="M12 11V7M10 8.5l2-2 2 2"/>',
  venda: '<path d="M4 4h16v3H4zM4 10h16v10H4z"/><path d="M12 13v4M10 15.5l2 2 2-2"/>',
  vwap: '<path d="M4 18c5-1 5-9 9-9s4 3 7-4"/><circle cx="4" cy="18" r="1.7"/>',
  perfil: '<path d="M5 4v16M5 6h6M5 10h13M5 14h9M5 18h4"/>',
  medir: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2"/>',
  zoom: LUPA + '<path d="M10.5 8v5"/>', volta: LUPA,
  alerta: '<path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15zM10 21h4"/>',
  ima: '<path d="M5 4v8a7 7 0 0014 0V4h-4.5v8a2.5 2.5 0 01-5 0V4zM5 8h4.5M14.5 8H19"/>',
  manter: '<path d="M4 20l1-4L15 6l3 3L8 19zM14 20h7"/>',
  cadeado: CAD + '<path d="M8 11V8a4 4 0 018 0v3"/>', aberto: CAD + '<path d="M8 11V8a4 4 0 017.5-2"/>',
  olho: OLHO + '<circle cx="12" cy="12" r="2.8"/>', fechado: OLHO + '<path d="M4 4l16 16"/>',
  lixo: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
};
import { COR_TF } from "./drawings.js";
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
// [ferramenta, nome, explicação, atalho]
const GRUPOS = [
  ["linhas", "Linhas", [["trend", "Linha de tendência", "de um ponto a outro", "Alt+T"], ["ray", "Linha estendida", "segue para um lado"], ["reta", "Reta", "segue para os dois lados"], ["hline", "Linha horizontal", "marca um preço", "Alt+H"], ["vline", "Linha vertical", "marca uma hora", "Alt+V"], ["seta", "Seta"], ["canal", "Canal paralelo", "três cliques: a linha e a largura"]]],
  ["fibo", "Fibonacci", [["fib", "Retração", "do começo ao fim de um movimento", "Alt+F"], ["fibext", "Projeção", "três cliques: repete o tamanho do movimento a partir do terceiro"]]],
  ["formas", "Formas", [["rect", "Zona", "retângulo"], ["elipse", "Elipse"], ["pincel", "Pincel", "segure e desenhe à mão"]]],
  ["texto", "", [["text", "Texto"]]],
  ["plano", "Planejar e volume", [["compra", "Posição de compra", "entrada, stop e alvo numa caixa"], ["venda", "Posição de venda", "a mesma caixa, para baixo"], ["vwap", "VWAP ancorada", "preço médio desde a vela que você clicar"], ["perfil", "Perfil de volume", "em que preço mais se negociou no trecho"]]],
  ["regua", "", [["medir", "Medir", "pips, porcentagem e tempo"]]],
  ["lupa", "", [["zoom", "Aproximar um trecho", "arraste sobre as velas"]]],
  ["aviso", "", [["alerta", "Avisar quando o preço chegar aqui"]]],
];
const COM_COR = new Set(["trend", "ray", "reta", "hline", "vline", "seta", "canal", "fib", "fibext", "rect", "elipse", "pincel", "text", "vwap", "perfil"]);
const SEM_TRACO = new Set(["text", "vwap", "perfil", "fib", "fibext"]);

export function criarBarra({ $, drawings, store, cores, ima, par }) {
  const nav = $("#tools"), menu = $("#tools-menu"), ult = store.get("ferrUlt", {}) || {};
  const atual = (g) => (g[2].some(([t]) => t === ult[g[0]]) ? ult[g[0]] : g[2][0][0]);
  let aberto = null;
  nav.innerHTML = `<button type="button" data-tool="cursor" title="Mover e selecionar (Esc)" aria-label="Mover e selecionar">${svg("cursor")}</button>`
    + GRUPOS.map((g) => `<div class="tg" data-g="${g[0]}"><button type="button" data-tool></button>${g[2].length > 1 ? `<button type="button" class="tg-seta" data-abre="${g[0]}" aria-expanded="false" aria-label="Mais: ${g[1]}" title="Mais: ${g[1]}"><svg viewBox="0 0 6 10" aria-hidden="true"><path d="M1 1l4 4-4 4"/></svg></button>` : ""}</div>`).join("")
    + `<hr>${["ima", "manter", "travar", "esconder"].map((k) => `<button type="button" data-liga="${k}"></button>`).join("")}<hr>
    <button type="button" id="ferr-cor" data-abre="cor" aria-expanded="false" title="Cor e espessura" aria-label="Cor e espessura"><i></i></button><button type="button" data-apaga></button>`;
  const por = (b, ic, txt) => { if (b.dataset.ic !== ic) { b.innerHTML = svg(ic); b.dataset.ic = ic; } b.title = txt; b.setAttribute("aria-label", txt); };

  function pintar() {
    const t = drawings.tool, sel = drawings.selected, n = drawings.items.length;
    nav.querySelector(':scope > [data-tool="cursor"]').classList.toggle("on", t === "cursor");
    for (const g of GRUPOS) {
      const b = nav.querySelector(`[data-g="${g[0]}"] > button`), f = g[2].find(([k]) => k === t) || g[2].find(([k]) => k === atual(g));
      b.dataset.tool = f[0]; b.classList.toggle("on", f[0] === t);
      if (f[0] === "zoom" && drawings.antesZoom) por(b, "volta", "Voltar ao zoom de antes"); else por(b, f[0], `${f[1]}${f[2] ? `: ${f[2]}` : ""}${f[3] ? ` (${f[3]})` : ""}`);
    }
    const liga = (k, on, ic, txt) => { const b = nav.querySelector(`[data-liga="${k}"]`); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); por(b, ic, txt); };
    liga("ima", drawings.magnet, "ima", drawings.magnet ? "Ímã ligado: o desenho gruda na máxima, mínima, abertura ou fechamento" : "Ímã desligado");
    liga("manter", drawings.continuo, "manter", drawings.continuo ? "A ferramenta continua na mão (Esc solta)" : "Desenhar vários seguidos");
    liga("travar", drawings.travado, drawings.travado ? "cadeado" : "aberto", drawings.travado ? "Desenhos travados: clique para soltar" : "Travar os desenhos no lugar");
    liga("esconder", drawings.oculto, drawings.oculto ? "fechado" : "olho", drawings.oculto ? "Desenhos escondidos: clique para mostrar" : "Esconder os desenhos");
    const cor = $("#ferr-cor"); cor.hidden = !((sel && COM_COR.has(sel.type) && !sel.alerta) || COM_COR.has(t)); cor.firstChild.style.background = sel?.color || drawings.corAtual;
    const ap = nav.querySelector("[data-apaga]"); por(ap, "lixo", sel ? "Apagar o selecionado (Delete)" : n ? `Apagar todos os desenhos de ${par()} (${n})` : "Nenhum desenho para apagar"); ap.disabled = (!sel && !n) || drawings.travado;
    if (aberto === "cor" && cor.hidden) fechar();
  }
  function fechar() { if (!aberto) return; nav.querySelector(`[data-abre="${aberto}"]`)?.setAttribute("aria-expanded", "false"); aberto = null; menu.hidden = true; }
  function abrir(k, b) {
    fechar(); aberto = k; b.setAttribute("aria-expanded", "true");
    if (k === "cor") {
      const s = drawings.selected, e = s ? s.esp || 1.5 : drawings.esp, c = s?.color || drawings.corAtual, tr = s ? !!s.trac : drawings.trac, tipo = s?.type || drawings.tool;
      const doTempo = s ? Object.keys(COR_TF).find((t) => COR_TF[t] === c) : drawings.corAuto ? drawings.tf : "";
      menu.innerHTML = `<b>${s ? "Cor do tempo" : "Cor automática"}</b>` + (s
        ? `<div class="tm-tempos">${Object.entries(COR_TF).map(([t, x]) => `<button type="button" data-tempo="${t}" class="${t === doTempo ? "on" : ""}" style="--c:${x}">${t}</button>`).join("")}</div>`
        : `<label class="switch-row"><span>Usar a cor do tempo<small>${drawings.tf || "cada tempo"} tem a sua: dá para saber onde foi feito</small></span><input type="checkbox" data-auto${drawings.corAuto ? " checked" : ""}><span class="switch"></span></label>`)
        + `<div class="tm-cores">${cores.map((x) => `<button type="button" data-cor="${x}" class="${x === c ? "on" : ""}" style="--c:${x}" aria-label="Cor ${x}"></button>`).join("")}<label title="Outra cor"><input type="color" value="${c}" aria-label="Outra cor"></label></div>
        ${SEM_TRACO.has(tipo) ? "" : `<div class="segmented">${[[1.5, "Fina"], [2.5, "Média"], [4, "Grossa"]].map(([v, n]) => `<button type="button" data-esp="${v}" class="${v === e ? "on" : ""}">${n}</button>`).join("")}</div>
        <label class="switch-row">Tracejada<input type="checkbox" data-trac${tr ? " checked" : ""}><span class="switch"></span></label>`}`;
    } else {
      const g = GRUPOS.find((x) => x[0] === k);
      menu.innerHTML = `<b>${g[1]}</b>` + g[2].map(([t, n, sub, at]) => `<button type="button" data-pega="${t}" class="${t === drawings.tool ? "on" : ""}">${svg(t)}<span>${n}${sub ? `<small>${sub}</small>` : ""}</span>${at ? `<kbd>${at}</kbd>` : ""}</button>`).join("");
    }
    menu.hidden = false;
    const r = b.getBoundingClientRect(), n = nav.getBoundingClientRect();
    menu.style.left = `${n.right + 6}px`; menu.style.top = `${Math.max(8, Math.min(innerHeight - menu.offsetHeight - 8, r.top - 8))}px`;
  }
  const guarda = () => { store.set("corAuto", drawings.corAuto); store.set("corMao", drawings.color); };
  function pegar(t) {
    fechar();
    for (const g of GRUPOS) if (g[2].some(([k]) => k === t)) { ult[g[0]] = t; store.set("ferrUlt", ult); }
    if (t === "zoom" && drawings.antesZoom) { drawings.desfazZoom(); return pintar(); }
    if (drawings.oculto && COM_COR.has(t)) drawings.oculto = false;
    drawings.setTool(drawings.tool === t ? "cursor" : t);
  }
  nav.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.abre) return aberto === d.abre ? fechar() : abrir(d.abre, b);
    if (d.tool) return pegar(d.tool);
    if (d.liga === "ima") ima();
    if (d.liga === "manter") { drawings.continuo = !drawings.continuo; store.set("ferrManter", drawings.continuo); }
    if (d.liga === "travar") { drawings.travado = !drawings.travado; drawings.selected = null; store.set("ferrTravado", drawings.travado); }
    if (d.liga === "esconder") { drawings.oculto = !drawings.oculto; drawings.selected = null; }
    if ("apaga" in d) { if (drawings.selected) drawings.deleteSelected(); else if (confirm(`Apagar todos os desenhos de ${par()}? Ctrl+Z traz de volta.`)) drawings.clear(); }
    pintar();
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pega) return pegar(b.dataset.pega);
    if (b.dataset.cor) { drawings.setColor(b.dataset.cor); guarda(); }
    if (b.dataset.tempo) drawings.setTempo(b.dataset.tempo);
    if (b.dataset.esp) drawings.setEstilo({ esp: +b.dataset.esp });
    pintar(); abrir("cor", $("#ferr-cor"));
  });
  menu.addEventListener("change", (e) => { if (e.target.type === "color") { drawings.setColor(e.target.value); guarda(); } else if ("auto" in e.target.dataset) { drawings.corAuto = e.target.checked; guarda(); pintar(); return abrir("cor", $("#ferr-cor")); } else if ("trac" in e.target.dataset) drawings.setEstilo({ trac: e.target.checked }); pintar(); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#tools, #tools-menu")) fechar(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fechar();
    if (e.target.closest?.("input, select, textarea, dialog") || !$("#page-central").classList.contains("on")) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === "z" || k === "y")) { e.preventDefault(); drawings.desfazer(k === "y" || e.shiftKey ? 1 : -1); return pintar(); }
    if (e.altKey && !e.ctrlKey) { const t = { t: "trend", h: "hline", v: "vline", f: "fib" }[k]; if (t) { e.preventDefault(); pegar(t); } }
  });
  for (const t of ["pointerup", "keyup"]) document.addEventListener(t, () => setTimeout(pintar));
  drawings.corAuto = store.get("corAuto", true); drawings.color = store.get("corMao", drawings.color);
  drawings.continuo = store.get("ferrManter", false); drawings.travado = store.get("ferrTravado", false);
  drawings.onToolChange = pintar; pintar();
  return { pintar };
}
