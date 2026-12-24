// Abas de pares: cada aba guarda o par, o tempo do gráfico e os indicadores dela. Os desenhos são do par, não da aba.
export function criarAbas({ $, store, escapeHtml, money, state, indicadores, ir, escolherPar }) {
  const el = $("#abas-pares"), novoId = () => Math.random().toString(36).slice(2, 9);
  const valida = (l) => (Array.isArray(l) ? l.filter((a) => a && a.id && a.s && a.tf) : []);
  let lista = valida(store.get("abas", [])), ativa = store.get("abaAtiva", null), pintado = "";
  const atual = () => lista.find((a) => a.id === ativa);
  const salvar = () => { store.set("abas", lista); store.set("abaAtiva", ativa); pintar(); };

  function pintar() {
    const h = lista.map((a) => {
      const on = a.id === ativa, ps = (state.banca?.posicoes || []).filter((p) => p.symbol === a.s), l = ps.reduce((t, p) => t + p.lucro, 0);
      return `<span class="ap${on ? " on" : ""}" data-aba="${a.id}"><button type="button" data-ir ${on ? 'aria-current="true"' : ""}><b>${escapeHtml(a.s)}</b> ${escapeHtml(a.tf)}${ps.length ? ` <i class="${l >= 0 ? "up" : "down"}" title="Posição aberta neste par">${money(l)}</i>` : ""}</button>${lista.length > 1 ? `<button type="button" class="ap-x" data-tira aria-label="Tirar a aba ${escapeHtml(a.s)} ${escapeHtml(a.tf)}" title="Tirar a aba">×</button>` : ""}</span>`;
    }).join("") + `<button type="button" class="ap-mais" data-nova title="Abrir outro par numa aba nova" aria-label="Abrir outro par numa aba nova">+${lista.length < 2 ? " <span>abrir outro par</span>" : ""}</button>`;
    if (h !== pintado) { el.innerHTML = h; pintado = h; }
  }
  function abrir(a) {
    if (!a || a.id === ativa) return;
    ativa = a.id; indicadores.usar(a.ind || []); salvar(); ir(a.s, a.tf);
    el.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function tirar(id) {
    const i = lista.findIndex((a) => a.id === id); if (i < 0 || lista.length < 2) return;
    const era = id === ativa; lista.splice(i, 1);
    if (era) abrir(lista[Math.min(i, lista.length - 1)]); else salvar();
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const id = b.closest("[data-aba]")?.dataset.aba;
    if ("nova" in b.dataset) return escolherPar((s) => { const a = { id: novoId(), s, tf: state.tf, ind: indicadores.copia() }; lista.splice(lista.findIndex((x) => x.id === ativa) + 1, 0, a); abrir(a); });
    if ("tira" in b.dataset) return tirar(id);
    abrir(lista.find((a) => a.id === id));
  });
  el.addEventListener("mousedown", (e) => { if (e.button === 1 && e.target.closest("[data-aba]")) e.preventDefault(); });
  el.addEventListener("auxclick", (e) => { const a = e.button === 1 && e.target.closest("[data-aba]"); if (a) tirar(a.dataset.aba); });
  // o ForexVybe aberto em duas janelas do navegador: as abas são as mesmas, cada janela fica na sua
  addEventListener("storage", (e) => {
    if (e.key !== "brooks.abas") return;
    const nova = valida(store.get("abas", [])), eu = atual(); if (!nova.length || !eu) return;
    const i = nova.findIndex((a) => a.id === ativa); if (i < 0) nova.push(eu); else nova[i] = eu;
    lista = nova; pintar();
  });

  return {
    pintar,
    /** Na abertura: acerta a aba ativa com o par que a página vai mostrar. */
    iniciar() {
      if (!lista.length) lista = [{ id: novoId(), s: state.symbol, tf: state.tf, ind: indicadores.copia() }];
      const a = [atual(), ...lista].find((x) => x && x.s === state.symbol) || atual() || lista[0];
      ativa = a.id; a.s = state.symbol; state.tf = a.tf; store.set("tf", a.tf); indicadores.usar(a.ind || []); salvar();
    },
    /** Vai para a aba desse par, se ela existir. */
    irPara(s) { const a = lista.find((x) => x.s === s); if (a) abrir(a); return !!a; },
    /** O par, o tempo ou os indicadores mudaram dentro da aba aberta. */
    mudou() { const a = atual(); if (!a) return; a.s = state.symbol; a.tf = state.tf; a.ind = indicadores.copia(); salvar(); },
  };
}
