// =====================================================================
// Projeção da banca: cada dia bate o take ou o loss. Sorteia 1.000 caminhos.
// =====================================================================
const N = 1000, MES = 21;   // caminhos e dias úteis por mês

/** Sorteio com semente fixa: os mesmos números dão sempre o mesmo resultado. */
function sorteio(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Valor numa posição da fila (0.5 = meio), pela média de quem está em volta. */
function media(v, q) { let s = 0, a = Math.round(N * (q - 0.04)), b = Math.round(N * (q + 0.04)); for (let i = a; i < b; i++) s += v[i]; return s / (b - a); }

export function simular({ banca, take, loss, p, dias, dep = 0, alvo = 0 }) {
  const rnd = sorteio(7), g = 1 + take / 100, l = 1 - loss / 100, chance = p / 10;
  const porDia = Array.from({ length: dias + 1 }, () => new Float64Array(N));
  let lucro = 0, metade = 0, chegou = 0;
  const posto = banca + dep * Math.max(0, Math.ceil(dias / MES) - 1);
  for (let i = 0; i < N; i++) {
    let b = banca, topo = banca, caiu = false, bateu = alvo > 0 && b >= alvo;
    porDia[0][i] = b;
    for (let d = 1; d <= dias; d++) {
      if (dep && d > 1 && (d - 1) % MES === 0) { b += dep; topo += dep; }
      b *= rnd() < chance ? g : l;
      if (b > topo) topo = b;
      if (b <= topo / 2) caiu = true;
      if (alvo > 0 && b >= alvo) bateu = true;
      porDia[d][i] = b;
    }
    if (b > posto) lucro++;
    if (caiu) metade++;
    if (bateu) chegou++;
  }
  const faixa = porDia.map((v) => { v.sort(); return { ruim: media(v, 0.1), meio: media(v, 0.5), bom: media(v, 0.9) }; });
  // dia par e dia ímpar caem em degraus diferentes: a média dos vizinhos tira o serrilhado, sem mudar o caminho
  const lisa = faixa.map((x, d) => {
    if (!d) return x;
    const a = d === dias ? d - 1 : d - Math.min(2, d - 1), b = d === dias ? d : Math.min(dias, d + Math.min(2, d - 1)), o = {};
    for (const k of ["ruim", "meio", "bom"]) { let s = 0; for (let i = a; i <= b; i++) s += faixa[i][k]; o[k] = s / (b - a + 1); }
    return o;
  });
  return { faixa: lisa, posto, lucro: lucro / N, metade: metade / N, chegou: chegou / N };
}

/** Em quantos de cada 10 dias o take paga exatamente os dias de loss (no longo prazo, com juros compostos). */
export function empate(take, loss) {
  const g = Math.log(1 + take / 100), l = -Math.log(1 - loss / 100);
  return (l / (g + l)) * 10;
}

export function criarProjecao({ $, money, num, store, conta }) {
  const f = $("#pj-form");
  let v = null;
  const campos = ["banca", "take", "loss", "p", "dep", "alvo"];

  function daConta() {
    const c = conta();
    return { banca: c.banca ? Math.round(c.banca * 100) / 100 : 100, take: c.take ?? 4, loss: c.loss ?? 3, p: v?.p ?? 4.5, dias: v?.dias ?? 63, dep: v?.dep ?? 0, alvo: v?.alvo ?? 0 };
  }
  function preencher() { for (const k of campos) f.elements[k].value = k === "alvo" && !v.alvo ? "" : v[k]; }
  const chance = (x) => (x > 0 && x < 0.01 ? "menos de 1%" : x < 1 && x > 0.99 ? "mais de 99%" : `${Math.round(x * 100)}%`);
  const curto = (x) => (x >= 1000 ? money(x).replace(/,\d\d$/, "") : money(x));
  const prazo = (d) => ({ 21: "1 mês", 63: "3 meses", 126: "6 meses", 252: "1 ano" }[d]);

  function desenhar() {
    const e = empate(v.take, v.loss), r = simular(v), fim = r.faixa[v.dias];
    document.querySelectorAll("#pj-prazo button").forEach((b) => { const on = Number(b.dataset.d) === v.dias; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("#pj-take").textContent = money(v.banca * v.take / 100);
    $("#pj-loss").textContent = money(-v.banca * v.loss / 100);
    $("#pj-ptxt").textContent = num(v.p, v.p % 1 ? 1 : 0);
    $("#pj-empate").style.left = `calc(8px + (100% - 16px) * ${(e / 10).toFixed(4)})`;
    $("#pj-emp-txt").textContent = `Para só empatar, precisa ser ${num(e, 1)} de cada 10.`;

    // o menor lote do forex (0,01) perde perto de 1 dólar ou euro a cada 10 pips
    const c = conta(), lossDia = v.banca * v.loss / 100, min = c.pipMinimo ? c.pipMinimo * 10 : 1;
    $("#pj-aviso").innerHTML = c.lote && lossDia < min ? `<p class="aviso">Com ${money(v.banca)}, o loss do dia é ${money(lossDia)}. O menor lote do MT5 já perde cerca de ${money(min)} em 10 pips, então um único stop estoura o dia. Este plano só cabe a partir de uns ${money(Math.ceil(min / (v.loss / 100)))}.</p>` : "";

    const subiu = fim.meio >= r.posto;
    $("#pj-titulo").innerHTML = `<p class="pj-frase">Em ${prazo(v.dias)}, o resultado do meio é</p><p class="pj-num">${money(fim.meio)}</p>
      <p class="pj-sub">${subiu ? "Lucro" : "Prejuízo"} de ${money(Math.abs(fim.meio - r.posto))} sobre ${v.dep ? `os ${money(r.posto)} que você colocou` : money(v.banca)}. De cada 10 caminhos, 8 terminam entre ${money(fim.ruim)} e ${money(fim.bom)}.</p>`;
    grafico(r);
    const todo = v.dep ? null : v.banca * (1 + v.take / 100) ** v.dias;
    const fato = (l, x, sub) => `<div><span>${l}</span><b>${x}</b><small>${sub}</small></div>`;
    $("#pj-fatos").innerHTML = fato("Chance de terminar no lucro", chance(r.lucro), `depois de ${prazo(v.dias)}`)
      + fato("Chance de perder metade no caminho", chance(r.metade), "caindo do ponto mais alto")
      + (v.alvo > 0 ? fato(`Chance de chegar em ${curto(v.alvo)}`, chance(r.chegou), `em algum momento até ${prazo(v.dias)}`)
        : todo != null ? fato("Batendo o take todo dia", todo > 1e9 ? "irreal" : curto(todo), "conta de planilha, ninguém acerta todo dia") : "");

    const passo = v.dias === 21 ? 5 : v.dias === 252 ? 42 : 21, linhas = [];
    for (let d = passo; d < v.dias; d += passo) linhas.push(d);
    linhas.push(v.dias);
    $("#pj-tab").innerHTML = `<table class="tbl"><thead><tr><th>Depois de</th><th>Se for mal</th><th>No meio</th><th>Se for bem</th></tr></thead><tbody>${linhas.map((d) => {
      const x = r.faixa[d], nome = v.dias === 21 ? `${d} dias de mercado` : `${d / MES} ${d === MES ? "mês" : "meses"}`;
      return `<tr><td>${nome}</td><td>${money(x.ruim)}</td><td><b>${money(x.meio)}</b></td><td>${money(x.bom)}</td></tr>`;
    }).join("")}</tbody></table><p class="hint">"Se for mal" e "se for bem": só 1 em cada 10 caminhos fica pior ou melhor que isso.</p>`;
  }

  function grafico(r) {
    const el = $("#pj-graf"), W = Math.max(280, el.clientWidth), H = W < 500 ? 220 : 300, dir = 78, baixo = 24, top = 12;
    const F = r.faixa, n = F.length - 1;
    let max = Math.max(...F.map((x) => x.bom), v.banca, v.alvo > 0 && v.alvo < Math.max(...F.map((x) => x.bom)) * 1.6 ? v.alvo : 0), min = Math.min(...F.map((x) => x.ruim));
    const folga = (max - min || 1) * 0.06; max += folga; min = Math.max(0, min - folga);
    const X = (d) => (d / n) * (W - dir), Y = (b) => top + (1 - (b - min) / (max - min)) * (H - top - baixo);
    const linha = (k) => F.map((x, d) => `${X(d).toFixed(1)},${Y(x[k]).toFixed(1)}`);
    const bruto = (max - min) / 4, pot = 10 ** Math.floor(Math.log10(bruto)), st = [1, 2, 5, 10].find((m) => m * pot >= bruto) * pot;
    const grades = []; for (let g = Math.ceil(min / st) * st; g <= max; g += st) grades.push(g);
    const rot = [["bom", "se for bem"], ["meio", "no meio"], ["ruim", "se for mal"]].map(([k, t]) => ({ t, y: Y(F[n][k]), k }));
    rot[1].y = Math.max(rot[1].y, rot[0].y + 15); rot[2].y = Math.max(rot[2].y, rot[1].y + 15);
    const sobra = rot[2].y - (H - baixo); if (sobra > 0) { rot[2].y -= sobra; rot[1].y = Math.min(rot[1].y, rot[2].y - 15); rot[0].y = Math.min(rot[0].y, rot[1].y - 15); }
    const marcas = n === 21 ? [5, 10, 15, 20] : n === 252 ? [42, 84, 126, 168, 210, 252] : Array.from({ length: n / MES }, (_, i) => (i + 1) * MES);
    const nomeX = (d) => (n === 21 ? `dia ${d}` : `mês ${d / MES}`);
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Projeção da banca dia a dia, com a faixa onde ficam 8 de cada 10 caminhos">
      ${grades.map((g) => `<line class="pj-grade" x1="0" x2="${W - dir}" y1="${Y(g)}" y2="${Y(g)}"/><text class="pj-eixo" x="0" y="${Y(g) - 4}">${st >= 1 ? money(g).replace(/,\d\d$/, "") : money(g)}</text>`).join("")}
      ${marcas.map((d) => `<text class="pj-eixo" x="${X(d)}" y="${H - 6}" text-anchor="${d === n ? "end" : "middle"}">${nomeX(d)}</text>`).join("")}
      <polygon class="pj-faixa" points="${linha("bom").join(" ")} ${linha("ruim").reverse().join(" ")}"/>
      <line class="pj-ini" x1="0" x2="${W - dir}" y1="${Y(v.banca)}" y2="${Y(v.banca)}"/>
      ${v.alvo > 0 && v.alvo <= max ? `<line class="pj-ini" x1="0" x2="${W - dir}" y1="${Y(v.alvo)}" y2="${Y(v.alvo)}"/><text class="pj-eixo" x="${W - dir - 4}" y="${Y(v.alvo) - 5}" text-anchor="end">sua meta</text>` : ""}
      <polyline class="pj-meio" points="${linha("meio").join(" ")}"/>
      ${rot.map((o) => `<text class="pj-rot ${o.k}" x="${W - dir + 8}" y="${o.y + 4}">${o.t}</text>`).join("")}
      <g class="pj-mira" visibility="hidden"><line y1="${top}" y2="${H - baixo}"/><circle r="4.5"/></g></svg><div class="pj-dica" hidden></div>`;
    const mira = el.querySelector(".pj-mira"), dica = el.querySelector(".pj-dica");
    el.onpointermove = (ev) => {
      const d = Math.max(0, Math.min(n, Math.round(((ev.clientX - el.getBoundingClientRect().left) / (W - dir)) * n))), x = F[d];
      mira.setAttribute("visibility", "visible"); mira.querySelector("line").setAttribute("x1", X(d)); mira.querySelector("line").setAttribute("x2", X(d));
      mira.querySelector("circle").setAttribute("cx", X(d)); mira.querySelector("circle").setAttribute("cy", Y(x.meio));
      dica.hidden = false;
      dica.innerHTML = `<b>${d ? `Dia ${d}` : "Começo"}</b><span>se for bem <i>${money(x.bom)}</i></span><span>no meio <i>${money(x.meio)}</i></span><span>se for mal <i>${money(x.ruim)}</i></span>`;
      dica.style.left = `${X(d) > W / 2 ? X(d) - dica.offsetWidth - 12 : X(d) + 12}px`;
    };
    el.onpointerleave = () => { mira.setAttribute("visibility", "hidden"); dica.hidden = true; };
  }

  const mudou = () => { store.set("projecao", v); desenhar(); };
  f.addEventListener("submit", (e) => e.preventDefault());
  f.addEventListener("input", (e) => {
    const k = e.target.name, x = Number(e.target.value), vazio = e.target.value === "";
    if (!k) return;
    const ok = k === "dep" || k === "alvo" ? x >= 0 : !vazio && e.target.checkValidity();
    e.target.setAttribute("aria-invalid", !ok);
    if (ok) { v[k] = x; mudou(); }
  });
  $("#pj-prazo").addEventListener("click", (e) => { const d = Number(e.target.dataset.d); if (d) { v.dias = d; mudou(); } });
  $("#pj-conta").addEventListener("click", () => { v = daConta(); preencher(); mudou(); });
  let larg = 0;
  new ResizeObserver(() => { const w = $("#pj-graf").clientWidth; if (v && w && Math.abs(w - larg) > 4) { larg = w; desenhar(); } }).observe($("#pj-graf"));

  return {
    /** Na primeira vez usa a conta e o plano do Diário; depois, os números que a pessoa deixou. */
    abrir() {
      if (!v) v = store.get("projecao", null);
      if (!v) { if (!conta().banca) return; v = daConta(); }
      document.querySelectorAll("#pj-form [data-m]").forEach((b) => { b.textContent = conta().moeda; });
      preencher(); desenhar();
    },
  };
}
