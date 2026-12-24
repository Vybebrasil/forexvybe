// =====================================================================
// Tendências: todos os ativos em ordem de força, quem sobe de um lado e quem cai do outro. Só mostra, não manda ordem.
// =====================================================================
const TEMPOS = [["W1", "Semanal"], ["D1", "Diário"], ["H4", "H4"]];

export function criarTendencias({ $, api, num, store, escapeHtml, abrirPar }) {
  let dados = null, erro = "", classe = store.get("teClasse", "Todos"), vivo = 0, montada = false;
  const aberta = () => $("#page-tendencias").classList.contains("on") && !document.hidden;
  const sinal = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v), 1)}`;
  const onde = (r) => (r.longe >= 2 ? "esticado" : r.longe <= -0.5 ? "voltou além da média" : r.longe <= 0.7 ? "perto da média" : "");
  const seta = (v) => (v >= 3 ? `<b class="up">▲</b>` : v <= -3 ? `<b class="down">▼</b>` : `<b class="te-lat">–</b>`);

  const linha = (r, i) => `<button type="button" class="te-l" data-par="${escapeHtml(r.symbol)}" title="Abrir ${escapeHtml(r.symbol)} no gráfico">
      <span class="te-n">${i + 1}</span>
      <span class="te-par"><b>${escapeHtml(r.symbol)}</b><small>${escapeHtml(r.nome)}</small></span>
      <span class="te-tempos">${TEMPOS.map(([k, n]) => `<span title="${n}: ${sinal(r.tempos[k])}"><small>${n}</small>${seta(r.tempos[k])}</span>`).join("")}</span>
      <span class="te-f"><span>${r.lado ? `${r.lado > 0 ? "Alta" : "Queda"}${r.forte ? " forte" : ""}` : "Sem tendência"}${onde(r) && r.lado ? `<small>${onde(r)}</small>` : ""}</span>
        <i class="te-barra"><i class="${r.nota >= 0 ? "b-sobe" : "b-desce"}" style="width:${Math.min(100, Math.abs(r.nota) * 10)}%"></i></i></span>
      <span class="te-nota ${r.lado > 0 ? "up" : r.lado < 0 ? "down" : ""}">${sinal(r.nota)}</span></button>`;
  const bloco = (t, l, vazio) => `<div><h2>${t} <small>${l.length}</small></h2>${l.length ? l.map(linha).join("") : `<p class="hint">${vazio}</p>`}</div>`;

  function pintar() {
    const todos = dados?.ativos || [], classes = ["Todos", ...new Set(todos.map((r) => r.classe))];
    if (todos.length && !dados.faltam && !classes.includes(classe)) classe = "Todos";
    $("#te-classe").innerHTML = classes.length > 2 ? `<div class="segmented" role="group" aria-label="Tipo de ativo">${classes.map((c) => `<button type="button" data-classe="${c}" class="${c === classe ? "on" : ""}" aria-pressed="${c === classe}">${c}</button>`).join("")}</div>` : "";
    $("#te-resumo").textContent = erro || (!dados ? "Buscando os ativos no MT5…" : dados.faltam ? `Lendo os ativos no MT5: ${dados.total - dados.faltam} de ${dados.total}. A ordem ainda pode mudar.` : "Do mais forte para o mais fraco. Clique em um ativo para abrir o gráfico.");
    const l = todos.filter((r) => classe === "Todos" || r.classe === classe), sem = l.filter((r) => !r.lado), aberto = $("#te-lista details")?.open;
    $("#te-lista").innerHTML = !todos.length ? "" : `<div class="te-cols">${bloco("Em alta", l.filter((r) => r.lado > 0), "Nenhum ativo em alta agora.")}${bloco("Em queda", l.filter((r) => r.lado < 0), "Nenhum ativo em queda agora.")}</div>
      ${sem.length ? `<details class="te-sem"${aberto ? " open" : ""}><summary>Sem tendência clara (${sem.length})</summary><div class="te-cols">${sem.map((r, i) => linha(r, i)).join("")}</div></details>` : ""}`;
    $("#te-nota").innerHTML = todos.length ? `<b>A nota mostra a tendência que já aconteceu, não o que vem depois.</b> Vai de −10 a +10 e junta semanal, diário e H4. Medi no histórico de 30 ativos (4.347 leituras): nos de nota forte, o preço seguiu na mesma direção nos 5 dias seguintes em 47% das vezes, perto de cara ou coroa. Use para escolher o que olhar, não como motivo de entrada.` : "";
  }
  async function ciclo(id) {
    if (id !== vivo || !aberta()) return;
    try { const r = await api("/api/tendencias"); if (id !== vivo) return; dados = r; erro = ""; }
    catch (e) { erro = /503/.test(e.message) ? "Abra o MetaTrader 5 para ver as tendências." : "Não consegui ler o MT5 agora. Tentando de novo."; }
    pintar();
    setTimeout(() => ciclo(id), erro ? 8000 : dados.faltam ? 2500 : 30000);
  }
  function abrir() {
    if (!montada) {
      montada = true;
      $("#page-tendencias").addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.par) abrirPar(b.dataset.par); else if (b.dataset.classe) { classe = b.dataset.classe; store.set("teClasse", classe); pintar(); }
      });
      document.addEventListener("visibilitychange", () => { if (aberta()) ciclo(++vivo); });
    }
    pintar(); ciclo(++vivo);
  }
  return { abrir };
}
