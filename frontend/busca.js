/** Busca única: troca de par, de tempo ou de página pelo teclado. Ctrl+K, "/", ou começar a digitar o par no gráfico. */
export function criarBusca({ $, escapeHtml, pares, cotacao, tempos, paginas, irPar, irTf, irPagina }) {
  const dlg = $("#busca"), q = $("#busca-q"), l = $("#busca-l");
  let itens = [], sel = 0, aoPar = null;      // aoPar: quem abriu a busca quer o par para outra coisa (aba nova)
  const M = "(AUD|CAD|CHF|CNH|CZK|DKK|EUR|GBP|HKD|HUF|JPY|MXN|NOK|NZD|PLN|SEK|SGD|TRY|USD|ZAR|XAU|XAG)", MOEDA = new RegExp(`^${M}${M}$`);
  const limpa = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function achar() {
    const t = limpa(q.value.trim());
    const tudo = [...(aoPar ? [] : tempos).map((x) => ({ nome: x, tipo: "tempo", faz: () => irTf(x) })), ...(aoPar ? [] : paginas).map(([id, n]) => ({ nome: n, tipo: "página", faz: () => irPagina(id) })),
      ...pares().map((s) => ({ nome: s, tipo: "par", faz: () => irPar(s) }))];
    // sem digitar: os principais e todos os outros pares de moeda da conta; ações, índices e cripto só pelo nome
    if (!t) { const p = tudo.filter((i) => i.tipo === "par"); return [...p.slice(0, 8), ...p.slice(8).filter((i) => MOEDA.test(i.nome)).sort((a, b) => a.nome.localeCompare(b.nome)).map((i, n) => (n ? i : { ...i, titulo: "Outros pares da sua conta" }))]; }
    const nota = (i) => { const n = limpa(i.nome); return n === t ? 0 : n.startsWith(t) ? 1 : n.includes(t) ? 2 : 9; };
    return tudo.map((i) => [nota(i), i]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).slice(0, 30).map(([, i]) => i);
  }
  function pintar() {
    itens = achar(); sel = Math.min(sel, Math.max(0, itens.length - 1));
    l.innerHTML = itens.length ? itens.map((i, n) => { const c = i.tipo === "par" ? cotacao(i.nome) : null;
      return `${i.titulo ? `<p class="bu-t">${i.titulo}</p>` : ""}<button role="option" aria-selected="${n === sel}" data-n="${n}"><b>${escapeHtml(i.nome)}</b><span>${c ? `${c.preco} <i class="${c.sobe ? "up" : "down"}">${c.var}</i>` : i.tipo === "par" ? "" : i.tipo}</span></button>`; }).join("")
      : `<p class="empty">Nada com esse nome.</p>`;
    l.querySelector(`[data-n="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }
  const usar = (n) => { const i = itens[n]; if (!i) return; const f = aoPar; dlg.close(); if (f && i.tipo === "par") f(i.nome); else i.faz(); };
  function abrir(txt = "", usarPar = null) { if (document.querySelector("dialog[open]")) return; aoPar = usarPar; q.value = txt; sel = 0; pintar(); dlg.showModal(); q.focus(); q.setSelectionRange(txt.length, txt.length); }
  q.addEventListener("input", () => { sel = 0; pintar(); });
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : itens.length - 1)) % Math.max(1, itens.length); pintar(); }
    else if (e.key === "Enter") { e.preventDefault(); usar(sel); }
  });
  l.addEventListener("click", (e) => { const b = e.target.closest("[data-n]"); if (b) usar(+b.dataset.n); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  return { abrir };
}
