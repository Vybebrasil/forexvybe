// Ferramentas de desenho sobre o gráfico (camada canvas própria).
// Pontos são guardados como {time, price} (UTC em segundos), então os desenhos
// valem para todos os tempos gráficos do mesmo ativo.

import { desenha, novaPosicao, pega, puxaPos } from "./ferramentas.js";
const TIPOS = new Set(["pos", "fib", "vwap", "perfil"]);
import { TRACOS, TRES, desenhaTraco, pegaTraco } from "./tracos.js";
const HIT = 6;      // tolerância de clique em px
const HANDLE = 5;   // raio das alças
const MAGNET = 12;  // distância de atração do ímã em px

/** Uma cor para cada tempo gráfico: o desenho mostra em que tempo foi feito, mesmo visto de outro. */
export const COR_TF = { M1: "#9c4fd6", M5: "#1e88e5", M15: "#1f9d4d", H1: "#c79a00", H4: "#ef7d00", D1: "#d93636" };

export class Drawings {
  constructor({ chart, series, container, canvas, onChange }) {
    this.chart = chart;
    this.series = series;
    this.container = container;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onChange = onChange;
    this.items = [];
    this.bars = [];
    this.sec = 300;
    this.digits = 5;
    this.tool = "cursor";
    this.color = "#3d7bfd";                                   // a cor escolhida à mão, quando corAuto está desligado
    this.tf = ""; this.corAuto = true;                       // corAuto: o desenho sai na cor do tempo gráfico
    this.magnet = true;
    this.esp = 1.5; this.trac = false;                       // espessura e tracejado dos próximos desenhos
    this.continuo = this.travado = this.oculto = false;      // não soltar a ferramenta, não deixar mexer, não mostrar
    this.antes = []; this.depois = []; this.foto = "[]";     // desfazer e refazer
    this.antesZoom = null;
    this.selected = null;
    this.pending = null;   // desenho em criação
    this.drag = null;      // {item, handle, start, orig}
    this.onToolChange = () => {};
    this.puxa = null;      // {ticket, qual: sl|tp|novo, y0, preco, mexeu, salvando}: stop ou take sendo puxado
    this.alvosOp = [];
    this.onMudar = null;
    this.xisOp = [];       // o × de fechar na etiqueta de cada operação
    this.xisBaixo = null;  // ticket cujo × está apertado; só fecha se soltar em cima do mesmo ×
    this.fechandoOp = null;
    this.onFechar = null;
    this.destaque = null;  // ticket em destaque no gráfico e na lista de baixo
    this.onDestaque = null;

    container.addEventListener("mousedown", (e) => this._down(e), true);
    window.addEventListener("mousemove", (e) => this._move(e));
    window.addEventListener("mouseup", (e) => this._up(e));
    window.addEventListener("keydown", (e) => this._key(e));
    new ResizeObserver(() => this._resize()).observe(container);
    this._resize();
    const loop = () => { this.render(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- camada do sistema (zonas, níveis, setup, cone) ----------
  /** sistema = { zonas, niveis, setup, cone, cores } — desenhado ANTES dos desenhos do usuário. */
  setSistema(s) { this.sistema = s; }

  // ================================================================
  // Desenho do sistema — estilo limpo:
  //  · todas as etiquetas passam por um organizador que evita sobreposição;
  //  · etiquetas discretas (texto colorido + barrinha), encostadas na escala;
  //  · nada de pílulas saturadas nem tracejados em excesso.
  // ================================================================
  _fonte(peso = 500, tam = 11) {
    this.ctx.font = `${peso} ${tam}px "IBM Plex Sans", "Segoe UI", sans-serif`;
  }

  /** Mantido por compatibilidade (operador, desenhos antigos): etiqueta pequena e sóbria. */
  _pill(txt, x, y, cor, _fg, align = "left") {
    const k = this.sistema?.cores || {};
    this._etiqueta(txt, x, y, cor, k, align);
  }

  /** Nome solto (vela, contagem): fica para o fim e só aparece se não cobrir outro texto. O mais novo tem preferência. */
  /** `p`: o que o quadro do mouse explica; só vale se o texto couber na tela. */
  _solto(txt, x, y, cor, alfa = 1, p = null) { this.soltos.push({ txt, x, y, cor, alfa, p }); }
  _alvo(p, cor, x1, y1, x2, y2) { this.padroesTela.push({ p, cor, x1, y1, x2, y2 }); }
  _desenharSoltos() {
    const c = this.ctx; this._fonte(500, 11); c.textAlign = "center";
    for (const s of this.soltos.sort((a, b) => b.txt.length > 3 && a.txt.length <= 3 ? 1 : a.txt.length > 3 && b.txt.length <= 3 ? -1 : b.x - a.x)) {
      const w = c.measureText(s.txt).width / 2 + 3, r = [s.x - w, s.y - 10, s.x + w, s.y + 3];
      if (this.ocupado.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1])) continue;
      this.ocupado.push(r); c.globalAlpha = s.alfa; c.fillStyle = s.cor; c.fillText(s.txt, s.x, s.y);
      if (s.p) this._alvo(s.p, s.cor, r[0] - 5, r[1] - 5, r[2] + 5, r[3] + 5);
    }
    c.globalAlpha = 1; c.textAlign = "left";
  }

  _etiqueta(txt, x, y, cor, k, align = "left") {
    const c = this.ctx;
    this._fonte(500, 11.5);
    const w = c.measureText(txt).width + 12, h = 16;
    const x0 = align === "right" ? x - w : x;
    c.globalAlpha = 0.92; c.fillStyle = k.fundo || "#111215";
    c.beginPath(); if (c.roundRect) c.roundRect(x0, y - h / 2, w, h, 4); else c.rect(x0, y - h / 2, w, h); c.fill();
    c.globalAlpha = 0.12; c.fillStyle = cor; c.fill();
    c.globalAlpha = 1; c.fillText(txt, x0 + 6, y + 4);
    this.ocupado?.push([x0, y - h / 2, x0 + w, y + h / 2]);
  }

  /** Espaço a deixar embaixo: se um ícone de notícia cairia sobre as etiquetas da direita, elas sobem para cima dele. */
  _chaoDir(itens, pane) {
    const c = this.ctx; let larg = 0;
    for (const e of itens) if (e.y != null && e.y > pane.h - 60) { this._fonte(600, 12); larg = Math.max(larg, c.measureText(e.txt).width + 24); }
    const topo = Math.min(...(this.bolinhas || []).filter((b) => b.x + 12 > pane.w - larg).map((b) => b.y));
    return larg && topo < pane.h ? pane.h - topo + 24 : 9;
  }

  /** Organiza etiquetas de um lado sem sobreposição (empurra para cima/baixo mantendo a ordem). */
  _layoutEtiquetas(itens, pane, lado, k) {
    const H = 17, chao = pane.h - (lado === "dir" ? this._chaoDir(itens, pane) : 9);
    if (pane.w < 440) for (const e of itens) e.txt = e.txt.replace(/ · (\d+) toques?/, " · $1x").replace("Resistência", "Resist.").replace(/(ontem|dia) [\d.]+$/, "$1");      // celular: nome curto não cobre as velas
    const vis = itens.filter((e) => e.y != null && e.y > -10 && e.y < pane.h + 10).sort((a, b) => a.y - b.y);
    // passe de cima para baixo
    for (let i = 1; i < vis.length; i++) if (vis[i].y < vis[i - 1].yy + H) vis[i].yy = vis[i - 1].yy + H; else vis[i].yy = vis[i].y;
    if (vis.length) vis[0].yy = vis[0].yy ?? vis[0].y;
    for (let i = 0; i < vis.length; i++) vis[i].yy = vis[i].yy ?? vis[i].y;
    // passe de baixo para cima (não sair da área)
    for (let i = vis.length - 1; i >= 0; i--) {
      const lim = i === vis.length - 1 ? chao : vis[i + 1].yy - H;
      if (vis[i].yy > lim) vis[i].yy = lim;
    }
    const c = this.ctx;
    for (const e of vis) {
      const x = lado === "dir" ? pane.w - 6 : 6;
      // conector fino quando a etiqueta foi deslocada
      if (Math.abs(e.yy - e.y) > 2) {
        c.strokeStyle = e.cor; c.globalAlpha = 0.5; c.lineWidth = 1;
        c.beginPath(); c.moveTo(lado === "dir" ? x - 2 : x + 2, e.yy); c.lineTo(lado === "dir" ? x + 4 : x - 4, e.y); c.stroke(); c.globalAlpha = 1;
      }
      if (e.cheia) {
        this._fonte(600, 12); const xis = e.fecha != null && this.posViva === e.fecha ? 24 : 0; let w = c.measureText(e.txt).width + 16;
        if (xis) { if (this.largXis?.ticket === e.fecha) w = Math.max(w, this.largXis.w); this.largXis = { ticket: e.fecha, w }; } else if (e.fecha != null && this.largXis?.ticket === e.fecha) this.largXis = null;      // com o cursor em cima a etiqueta não encolhe: o × não foge do clique
             // o × cresce para a esquerda: o texto não pula
        c.fillStyle = e.cor; c.beginPath(); c.roundRect(x - w - xis, e.yy - 10, w + xis, 20, 5); c.fill(); this.ocupado?.push([x - w - xis, e.yy - 10, x, e.yy + 10]);
        if (e.vivo) { c.strokeStyle = k.texto || (document.documentElement.dataset.theme === "light" ? "#1b1f22" : "#fff"); c.lineWidth = 2; c.stroke(); }
        c.fillStyle = "#fff"; c.fillText(e.txt, x - w + 8, e.yy + 4);
        if (e.alvo) e.alvo.caixa = [x - w, e.yy - 10, x, e.yy + 10];
        if (e.fecha != null) this.xisOp.push({ ticket: e.fecha, y: e.y, x1: e.x1, toda: [x - w - xis, e.yy - 10, x, e.yy + 7], caixa: xis ? [x - w - xis, e.yy - 10, x - w, e.yy + 7] : null });      // 7 embaixo: não invade a etiqueta do stop colada
        if (xis) {
          const m = this.xisVivo === e.fecha, cx = x - w - xis / 2;
          c.globalAlpha = m ? 0.38 : 0.18; c.fillStyle = "#fff"; c.beginPath(); c.roundRect(x - w - xis, e.yy - 10, xis, 20, [5, 0, 0, 5]); c.fill(); c.globalAlpha = 1;
          c.strokeStyle = "#fff"; c.lineWidth = 1.8; c.beginPath(); c.moveTo(cx - 4, e.yy - 4); c.lineTo(cx + 4, e.yy + 4); c.moveTo(cx + 4, e.yy - 4); c.lineTo(cx - 4, e.yy + 4); c.stroke();
        }
        continue;
      }
      this._etiqueta(e.txt, x, e.yy, e.cor, k, lado === "dir" ? "right" : "left");
    }
  }

  /** À direita da última vela: o que o método do robô fará se o preço chegar no gatilho. Não é previsão de preço. */
  _projecao(prox, { y, xLog, n, k, f, dir, p0 }) {
    if (!prox) return;
    const c = this.ctx, x0 = xLog(n - 1), y0 = y(p0);
    if (x0 == null || y0 == null) return;
    const tracejo = (x, yy, cor) => { c.strokeStyle = cor; c.lineWidth = 1.5; c.setLineDash([2, 4]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, yy); c.stroke(); c.setLineDash([]); };
    if (prox.tipo === "espera") {
      const yy = y(prox.preco), x = xLog(n + 7);
      if (yy == null || x == null) return;
      tracejo(x, yy, k.label2); c.strokeStyle = k.label2; c.beginPath(); c.arc(x, yy, 5, 0, 7); c.stroke();
      dir.push({ y: yy, cor: k.label2, txt: `Robô espera chegar aqui ${f(prox.preco)}` });
      return;
    }
    const dois = prox.planos.length > 1;
    prox.planos.forEach((p, i) => {
      const a = xLog(n - 1 + (dois ? 4 + i * 9 : prox.tipo === "aberto" ? 1 : 6)), b = xLog(n - 1 + (dois ? 12 + i * 9 : 20));
      const ye = y(p.entrada), ys = y(p.stop), R = Math.abs(p.entrada - p.stop), fim = p.alvo ?? p.entrada + p.dir * 2 * R, ya = y(fim);
      if ([a, b, ye, ys, ya].some((v) => v == null)) return;
      const cor = p.dir === 1 ? k.green : k.red, livre = p.alvo == null;
      if (prox.tipo !== "aberto") tracejo(a, ye, cor);
      c.globalAlpha = 0.12; c.fillStyle = k.red; c.fillRect(a, Math.min(ye, ys), b - a, Math.abs(ys - ye));
      if (livre) { const g = c.createLinearGradient(0, ye, 0, ya); g.addColorStop(0, k.green); g.addColorStop(1, "transparent"); c.fillStyle = g; } else c.fillStyle = k.green;
      c.fillRect(a, Math.min(ye, ya), b - a, Math.abs(ya - ye)); c.globalAlpha = 1;
      const seg = (yy, co, d = []) => { c.strokeStyle = co; c.lineWidth = 1.5; c.setLineDash(d); c.beginPath(); c.moveTo(a, yy); c.lineTo(b, yy); c.stroke(); c.setLineDash([]); };
      seg(ye, cor); seg(ys, k.red, [4, 3]); if (!livre) seg(ya, k.green, [4, 3]);
      const nome = prox.tipo === "aberto" ? (p.dir === 1 ? "Robô comprou" : "Robô vendeu") : `Robô ${p.dir === 1 ? "compra" : "vende"} se ${p.toca ? "tocar" : "fechar em"}`;
      const por = (yy, co, txt) => { if (!dir.some((d) => d.txt === txt)) dir.push({ y: yy, cor: co, txt }); };
      por(ye, cor, `${nome} ${f(p.entrada)}`); por(ys, k.red, `Stop do robô ${f(p.stop)}`); if (!livre) por(ya, k.green, `Alvo do robô ${f(p.alvo)}`);
    });
  }

  _drawSistema(pane) {
    this.tradesTela = []; this.padroesTela = []; this.soltos = []; this.ocupado = [];
    const s = this.sistema;
    if (!s || !this.bars.length) return;
    const c = this.ctx, k = s.cores, ts = this.chart.timeScale();
    const y = (p) => this.series.priceToCoordinate(p);
    const n = this.bars.length;
    const xLog = (l) => ts.logicalToCoordinate(l);
    const xt = (t) => { const l = this._timeToLogical(t); return l == null ? null : xLog(l); };
    const dg = s.digits ?? 5;
    const f = (p) => p.toFixed(dg);
    const dir = [], esq = [];          // etiquetas à direita / à esquerda
    const linhaH = (yy, cor, alpha, dash = [], larg = 1, x0 = 0) => {
      c.strokeStyle = cor; c.globalAlpha = alpha; c.lineWidth = larg; c.setLineDash(dash);
      c.beginPath(); c.moveTo(x0, yy); c.lineTo(pane.w, yy); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    };

    // ---------- início de cada dia: atrás de tudo ----------
    const xsDia = (s.dias || []).map((d) => ({ ...d, x: xt(d.time) })).filter((d) => d.x != null && d.x >= 0 && (d.x <= pane.w || d.tipo === "fim"));
    const passoDia = (ts.options().barSpacing * 86400) / this.sec;
    for (const d of xsDia) {
      const forte = d.tipo !== "noite";
      if (passoDia < (forte ? 90 : 260)) continue;        // de longe viraria uma grade
      if (d.x > pane.w) {        // ainda fora da tela: só o aviso na borda, se a última vela está à vista
        const xu = xLog(n - 1);
        if (xu != null && xu <= pane.w) { this._fonte(600, 12); c.fillStyle = k.label2; c.textAlign = "right"; c.fillText(`${d.txt} →`, pane.w - 8, pane.h - 34); c.textAlign = "left"; }
        continue;
      }
      c.strokeStyle = k.label2; c.lineWidth = 1; c.globalAlpha = forte ? 0.55 : 0.4; c.setLineDash(forte ? [] : [2, 5]);
      const x = Math.round(d.x) + 0.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, pane.h); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      { this._fonte(forte ? 600 : 400, 12); c.fillStyle = k.label2; const lg = c.measureText(d.txt).width, cabe = x + 5 + lg <= pane.w; c.fillText(d.txt, cabe ? x + 5 : x - 5 - lg, pane.h - (cabe ? 34 : 56)); }
    }

    // ---------- zonas (já filtradas/mescladas pelo app) ----------
    const pAtual = s.precoAtual;
    for (const z of s.zonas || []) {
      const y1 = y(z.ate), y2 = y(z.de);
      if (y1 == null || y2 == null) continue;
      const tipo = pAtual == null ? z.tipo : z.de > pAtual ? "resistencia" : z.ate < pAtual ? "suporte" : "no_preco";
      const cor = tipo === "resistencia" ? k.red : tipo === "suporte" ? k.green : k.orange;
      const top = Math.min(y1, y2), alt = Math.max(2, Math.abs(y2 - y1));
      c.globalAlpha = z.maior ? 0.13 : 0.07; c.fillStyle = cor; c.fillRect(0, top, pane.w, alt); c.globalAlpha = 1;
      if (z.maior) { linhaH(top, cor, 0.55); linhaH(top + alt, cor, 0.55); }
      const nome = z.extremo ? (tipo === "resistencia" ? "Máx. recente" : "Mín. recente")
        : tipo === "resistencia" ? "Resistência" : tipo === "suporte" ? "Suporte" : "Zona";
      dir.push({ y: top + alt / 2, cor, txt: `${nome} ${z.tf || ""} ${f((z.de + z.ate) / 2)}` });
    }

    // ---------- níveis do dia ----------
    for (const nv of s.niveis || []) {
      const yy = y(nv.preco);
      if (yy == null) continue;
      linhaH(yy, k.gray, 0.55, [2, 4]);
      dir.push({ y: yy, cor: k.gray, txt: `${nv.nome} ${f(nv.preco)}` });
    }

    // ---------- camadas: sessões, Fibonacci, FVG, liquidez ----------
    const cam = s.camadas || {};
    for (const se of cam.sessoes || []) {
      const x1 = xt(se.t0), x2 = xt(se.t1 + this.sec), y1 = y(se.hi), y2 = y(se.lo);
      if ([x1, x2, y1, y2].some((v) => v == null)) continue;
      const cor = se.nome === "Ásia" ? k.blue : se.nome === "Londres" ? k.purple : k.green;
      c.globalAlpha = 0.05; c.fillStyle = cor; c.fillRect(x1, y1, x2 - x1, y2 - y1);
      c.globalAlpha = 0.35; c.strokeStyle = cor; c.lineWidth = 1; c.strokeRect(x1, y1, x2 - x1, y2 - y1); c.globalAlpha = 0.8;
      this._fonte(500, 11); c.fillStyle = cor; c.fillText(se.nome, x1 + 4, y1 + 11); c.globalAlpha = 1;
    }
    if (cam.fib) {
      const x0 = xt(cam.fib.de.time) ?? 0;
      for (const nv of cam.fib.niveis) {
        const yy = y(nv.preco);
        if (yy == null) continue;
        const chave = nv.f === 0.5 || nv.f === 0.618;
        linhaH(yy, k.orange, chave ? 0.6 : 0.25, nv.f > 1 ? [4, 4] : [], 1, x0);
        if (chave || nv.f > 1) esq.push({ y: yy, cor: k.orange, txt: `${nv.f > 1 ? "ext " : "fib "}${(nv.f * 100).toFixed(1).replace(".0", "")}% ${f(nv.preco)}` });
      }
    }
    for (const z of cam.fvg || []) {
      const x1 = xt(z.t), y1 = y(z.ate), y2 = y(z.de);
      if ([x1, y1, y2].some((v) => v == null)) continue;
      const cor = z.tipo === "alta" ? k.green : k.red;
      c.globalAlpha = z.maior ? 0.12 : 0.07; c.fillStyle = cor; c.fillRect(x1, y1, pane.w - x1, Math.max(2, y2 - y1)); c.globalAlpha = 0.9;
      this._fonte(500, 11); c.fillStyle = cor; c.fillText(`FVG ${z.tf}`, Math.max(x1, 2) + 4, (y1 + y2) / 2 + 3); c.globalAlpha = 1;
    }
    for (const z of cam.toque?.zonas || []) {
      const x1 = xt(z.t0) ?? 0, y1 = y(z.ate), y2 = y(z.de);
      if (y1 == null || y2 == null) continue;
      const lado = pAtual == null ? 0 : z.de > pAtual ? 1 : z.ate < pAtual ? -1 : 0;
      const cor = lado === 1 ? k.red : lado === -1 ? k.green : k.orange;
      // zona do tempo maior é larga demais para este gráfico: só as bordas, com um fundo bem leve, para não esconder as velas
      const larga = cam.atr > 0 && z.ate - z.de > 2.5 * cam.atr;
      c.globalAlpha = larga ? 0.05 : 0.15; c.fillStyle = cor; c.fillRect(x1, y1, pane.w - x1, Math.max(3, y2 - y1)); c.globalAlpha = 1;
      if (larga) { linhaH(y1, cor, 0.55, [], 1, x1); linhaH(y2, cor, 0.55, [], 1, x1); }
      for (const p of z.pontos) {
        const xp = xt(p.time), yp = y(p.preco);
        if (xp == null || yp == null) continue;
        c.strokeStyle = c.fillStyle = k.label2; c.lineWidth = 1.5; c.globalAlpha = 0.9;
        c.beginPath(); c.arc(xp, yp, 6, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(xp, yp, 2, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      }
      // numa faixa larga o nome fica na borda que o preço encontra primeiro
      dir.push({ y: larga && lado ? (lado === 1 ? y2 : y1) : (y1 + y2) / 2, cor, txt: `${lado === 1 ? "Resistência" : lado === -1 ? "Suporte" : "Dentro da zona"} ${(z.tfs || []).join("+")} · ${z.toques} toque${z.toques === 1 ? "" : "s"}` });
    }
    const cn = cam.canal, bordas = [];
    if (cn) {
      const x1 = xt(cn.t0), x2 = xt(cn.t1), ys = [cn.cima, cn.baixo].map((b) => b.map(y));
      if (x1 != null && x2 != null && x2 > x1 && !ys.flat().some((v) => v == null)) {
        // vivo: segue um pouco à frente, sem passar do ponto em que as bordas se cruzam
        const inc = ys.map(([a, b]) => (b - a) / (x2 - x1)), fecha = inc[0] - inc[1], cruza = fecha > 0 ? x2 + (ys[1][1] - ys[0][1]) / fecha : Infinity;
        const xf = cn.rompido ? x2 : Math.min(x2 + Math.max(40, (x2 - x1) * 0.25), cruza, pane.w), em = (i, q) => ys[i][1] + inc[i] * (q - x2), cor = k.blue || k.label2;
        c.fillStyle = c.strokeStyle = cor; c.globalAlpha = cn.rompido ? 0.03 : 0.07;
        c.beginPath(); c.moveTo(x1, ys[0][0]); c.lineTo(xf, em(0, xf)); c.lineTo(xf, em(1, xf)); c.lineTo(x1, ys[1][0]); c.closePath(); c.fill();
        c.globalAlpha = cn.rompido ? 0.5 : 0.9; c.lineWidth = 1.4; c.setLineDash(cn.rompido ? [3, 5] : cn.grau < 2 ? [7, 5] : []);
        for (const i of [0, 1]) { c.beginPath(); c.moveTo(x1, ys[i][0]); c.lineTo(xf, em(i, xf)); c.stroke(); if (!cn.rompido) bordas.push(em(i, x2)); }
        c.setLineDash([]); c.globalAlpha = 1; this._fonte(600, 11);
        const tx = `${cn.nome} · ${cn.rompido ? `rompeu para ${cn.rompido > 0 ? "cima" : "baixo"}` : cn.grau === 0 ? "aproximado" : `${cn.toques} toques${cn.grau === 1 ? ", a confirmar" : ""}`}`, xl = Math.max(x1, 2) + 8, ty = Math.max(14, em(0, xl) - 8);
        c.lineWidth = 3; c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#fff"; c.strokeText(tx, xl, ty); c.fillStyle = cor; c.fillText(tx, xl, ty);
        this._alvo({ tipo: "canal", dir: cn.inclina, c: cn }, cor, xl - 4, ty - 14, xl + c.measureText(tx).width + 4, ty + 7);
      }
    }
    for (const l of cam.toque?.linhas || []) {
      const x1 = xt(l.t0), x2 = xt(l.t1), y1 = y(l.p0), y2 = y(l.p1);
      if ([x1, x2, y1, y2].some((v) => v == null) || x2 === x1) continue;
      if (!l.rompida && bordas.some((b) => Math.abs(b - y2) < 10)) continue;      // já é a borda do canal
      const cor = l.nome === "LTA" ? k.green : k.red, fraca = !l.rompida && !l.confirmada;
      c.strokeStyle = cor; c.globalAlpha = 0.85; c.lineWidth = 1.3;
      c.setLineDash(l.rompida ? [3, 5] : fraca ? [2, 4] : []); if (l.rompida || fraca) c.globalAlpha = 0.5;
      c.beginPath(); c.moveTo(x1, y1); { const xf = l.rompida ? Math.min(pane.w, x2 + 60) : pane.w; c.lineTo(xf, y1 + ((y2 - y1) / (x2 - x1)) * (xf - x1)); } c.stroke(); c.setLineDash([]);
      this._fonte(500, 11); c.fillStyle = cor; {
        // altura da linha no ponto do nome (ela pode começar fora da tela); perto do rodapé sai de cima do logo e das bolinhas
        let xl = Math.max(x1, 2) + 8; const em = (q) => y1 + ((y2 - y1) / (x2 - x1)) * (q - x1);
        const baixo = em(xl) > pane.h - 64; if (baixo) xl = Math.max(xl, 74);
        const tx = `${l.nome} ${l.tf || ""} · ${l.toques} toques${l.rompida ? " · rompida" : fraca ? ", a confirmar" : ""}`, ty = em(xl) + (l.nome === "LTA" && !baixo ? 14 : -8);
        c.lineWidth = 3; c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#fff"; c.strokeText(tx, xl, ty); c.fillText(tx, xl, ty); c.globalAlpha = 1;
        this._alvo({ tipo: "linha", dir: l.nome === "LTA" ? 1 : -1, l }, cor, xl - 4, ty - 14, xl + c.measureText(tx).width + 4, ty + 7);
      }
    }
    for (const lq of cam.liquidez || []) {
      const x1 = xt(lq.t0) ?? 0, yy = y(lq.preco);
      if (yy == null) continue;
      linhaH(yy, k.label2, 0.5, [1, 3], 1, x1);
      dir.push({ y: yy, cor: k.label2, txt: `Liquidez ${lq.tipo === "EQH" ? "topos" : "fundos"} ${f(lq.preco)}` });
    }

    // ---------- notícias e aberturas: linhas em pé, nome no rodapé ----------
    const grupos = [];
    for (const m of s.marcos || []) {
      const ig = grupos.find((g) => g.time === m.time);
      if (ig) ig.itens.push(m); else grupos.push({ time: m.time, itens: [m] });       // já vêm da mais forte para a mais fraca
    }
    this.bolinhas = [];
    for (const g of grupos) {
      const x = xt(g.time - (g.time % this.sec));
      if (x == null || x < 0 || x > pane.w) continue;
      const m = g.itens[0], noticia = m.tipo !== "abertura", cor = !noticia ? k.bolAbre : m.impacto >= 3 ? k.vermOp : k.bolMedia, viva = this.marcoVivo === g.time;
      let yb = x < 56 ? pane.h - 42 : pane.h - 14;      // o canto é do logo
      while (this.bolinhas.some((b) => Math.abs(b.x - x) < 21 && Math.abs(b.y - yb) < 20)) yb -= 22;
      if (viva || m.impacto >= 3) {
        c.strokeStyle = cor; c.lineWidth = 1; c.setLineDash([2, 4]); c.globalAlpha = viva ? 0.9 : 0.4;
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, yb - 10); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      }
      this.bolinhas.push({ x, y: yb, grupo: g, cor });
    }
    // ---------- projeção da notícia: o quanto o preço costuma andar em 1 hora, dos dois lados ----------
    const nt = s.noticia, un = this.bars[this.bars.length - 1];
    if (nt && un) {
      const t0 = Math.max(nt.time, un.time), xn = xt(nt.time - (nt.time % this.sec)) ?? xLog((this.bars.length - 1) + (t0 - un.time) / this.sec);
      const x0 = xn == null || xn > pane.w - 60 ? pane.w - 60 : Math.max(xn, 0), y0 = y(un.close);
      if (y0 != null) for (const d of [1, -1]) {
        const p = un.close + d * nt.dist, yy = y(p);
        if (yy == null) continue;
        const q = nt.efeito ? `${d * nt.lado * nt.efeito > 0 ? "acima" : "abaixo"} do previsto` : nt.fala ? (d * nt.lado > 0 ? "tom de juros altos" : "tom de corte") : d > 0 ? "se subir" : "se cair";
        c.fillStyle = k.bolAbre; c.globalAlpha = 0.09; c.fillRect(x0, Math.min(y0, yy), pane.w - x0, Math.abs(yy - y0)); c.globalAlpha = 1;
        linhaH(yy, k.bolAbre, 0.9, [5, 4], 1.2, x0);
        this._fonte(600, 12); c.fillStyle = k.bolAbre; c.textAlign = "right"; c.fillText(`${nt.moeda} ${q}: até ${f(p)}`, pane.w - 8, yy + (d > 0 ? -6 : 15)); c.textAlign = "left";
      }
    }
    // ---------- padrões de reversão ----------
    for (const f of s.padroes?.figuras || []) {
      const pts = f.pontos.map((p) => ({ x: xt(p.time), y: y(p.preco) }));
      const [a, b] = f.pescoco.map((p) => ({ x: xt(p.time), y: y(p.preco) }));
      if ([...pts, a, b].some((p) => p.x == null || p.y == null)) continue;
      const cor = f.estado === "falhou" ? k.gray : k.purple, sobe = f.dir === -1 ? -1 : 1;
      c.strokeStyle = cor; c.lineWidth = 2; c.globalAlpha = 0.9;
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke();
      c.setLineDash([5, 4]); c.lineWidth = 1.3; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      const nomes = f.tipo === "oco" ? ["ombro", "", "cabeça", "", "ombro"] : ["1", "", "2"];
      this._fonte(500, 11); c.fillStyle = cor; c.textAlign = "center";
      pts.forEach((p, i) => nomes[i] && c.fillText(nomes[i], p.x, p.y + (sobe === 1 ? 15 : -7)));
      c.textAlign = "left";
      const ext = sobe === 1 ? Math.max(...pts.map((p) => p.y)) : Math.min(...pts.map((p) => p.y));
      pts.forEach((q) => this.padroesTela.push({ p: f, figura: true, cor, x: q.x, x1: q.x - 12, x2: q.x + 12, y1: q.y - 18, y2: q.y + 18 }));
      this._etiqueta(`${f.nome} · ${{ formando: "formando", confirmado: "confirmado", falhou: "falhou", alvo: "chegou no alvo" }[f.estado]}`, Math.max(2, pts[0].x), ext + sobe * 30, cor, k);
      const rt = this.ocupado.at(-1); if (rt) this.padroesTela.push({ p: f, figura: true, cor, x: (rt[0] + rt[2]) / 2, x1: rt[0] - 3, y1: rt[1] - 4, x2: rt[2] + 3, y2: rt[3] + 4 });
      if (f.estado === "confirmado") {
        const ya = y(f.alvo);
        if (ya != null) { c.strokeStyle = cor; c.globalAlpha = 0.7; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(b.x, ya); c.lineTo(pane.w, ya); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; dir.push({ y: ya, cor, txt: `alvo do ${f.nome.toLowerCase()}` }); }
      }
    }
    for (const v of s.padroes?.candles || []) {
      const x = xt(v.time), yy = y(v.preco);
      if (x == null || yy == null) continue;
      this._fonte(500, 11); c.fillStyle = v.dir === 1 ? k.green : k.red; c.textAlign = "center";
      c.fillText(v.dir === 1 ? "▲" : "▼", x, yy + (v.dir === 1 ? 14 : -6));
      // área do mouse: o nome e a seta, e um pouco da própria vela
      const meia = Math.max(16, c.measureText(v.nome).width / 2 + 5), cima = v.dir === -1;
      this.padroesTela.push({ p: v, cor: c.fillStyle, x, x1: x - meia, x2: x + meia, y1: cima ? yy - 33 : yy - 2, y2: cima ? yy + 2 : yy + 33 }, { p: v, cor: c.fillStyle, x, x1: x - 7, x2: x + 7, y1: cima ? yy : yy - 34, y2: cima ? yy + 34 : yy });
      c.textAlign = "left"; this._solto(v.nome, x, yy + (v.dir === 1 ? 26 : -18), v.dir === 1 ? k.green : k.red);
    }

    // ---------- estrutura Brooks (leve) ----------
    const es = s.estrutura;
    if (es) {
      for (const b of es.bandeiras || []) {
        const x1 = xt(b.t0), x2 = xt(b.t1), y1 = y(b.hi), y2 = y(b.lo);
        if ([x1, x2, y1, y2].some((v) => v == null)) continue;
        const cor = b.dir === 1 ? k.green : k.red;
        c.strokeStyle = cor; c.globalAlpha = 0.6; c.lineWidth = 1; c.setLineDash([3, 3]);
        c.strokeRect(x1 - 3, y1 - 3, x2 - x1 + 6, y2 - y1 + 6); c.setLineDash([]);
        this._fonte(500, 11); c.fillStyle = cor; c.fillText("bandeira", x1 - 3, (b.dir === 1 ? y2 + 14 : y1 - 7)); c.globalAlpha = 1;
        this._alvo({ tipo: "bandeira", dir: b.dir }, cor, x1 - 4, b.dir === 1 ? y2 + 3 : y1 - 20, x1 + 52, b.dir === 1 ? y2 + 20 : y1 - 3);
      }
      const zz = (es.zigzag || []).map((p) => ({ ...p, x: xt(p.time), y: y(p.preco) })).filter((p) => p.x != null && p.y != null);
      if (zz.length > 1) {
        c.strokeStyle = k.label2; c.lineWidth = 1; c.globalAlpha = 0.3;
        c.beginPath(); zz.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); c.globalAlpha = 1;
        this._fonte(500, 11); c.textAlign = "center";
        for (const p of zz.slice(-4)) {
          if (!p.classe) continue;
          const alto = p.classe === "mais_alto";
          this._solto(`${p.tipo === "topo" ? "T" : "F"}${alto ? "↑" : "↓"}`, p.x, p.tipo === "topo" ? p.y - 7 : p.y + 14, alto ? k.green : k.red, 0.85, { tipo: "virada", dir: alto ? 1 : -1, topo: p.tipo === "topo", time: p.time, preco: p.preco });
        }
        c.globalAlpha = 1; c.textAlign = "left";
      }
      this._fonte(500, 11); c.textAlign = "center";
      for (const ct of (es.contagem || []).slice(-6)) {
        const xx = xt(ct.time), yy = y(ct.preco);
        if (xx == null || yy == null) continue;
        this._solto(ct.txt, xx, ct.dir === 1 ? yy + 24 : yy - 16, ct.dir === 1 ? k.green : k.red, ct.txt.endsWith("2") ? 0.95 : 0.5, { tipo: "h" + ct.txt[1], txt: ct.txt, dir: ct.dir, time: ct.time, preco: ct.preco });
      }
      c.globalAlpha = 1; c.textAlign = "left";
      for (const r of es.rompimentos || []) {
        const xx = xt(r.time), yy = y(r.preco);
        if (xx == null || yy == null) continue;
        const cor = r.dir === 1 ? k.green : k.red, yb = r.dir === 1 ? yy + 30 : yy - 30;
        c.fillStyle = cor; c.globalAlpha = 0.8; c.beginPath();
        if (r.dir === 1) { c.moveTo(xx, yb - 5); c.lineTo(xx - 5, yb + 4); c.lineTo(xx + 5, yb + 4); }
        else { c.moveTo(xx, yb + 5); c.lineTo(xx - 5, yb - 4); c.lineTo(xx + 5, yb - 4); }
        c.fill(); c.globalAlpha = 1;
        this._alvo({ tipo: "romp", dir: r.dir, time: r.time, preco: r.preco }, cor, xx - 11, yb - 11, xx + 11, yb + 11);
      }
    }

    // ---------- visão de um operador ----------
    const op = s.operador;
    if (op) {
      for (const cx of op.caixas || []) {
        const x1 = xt(cx.t0), x2 = (xt(cx.t1) ?? pane.w), y1 = y(cx.hi), y2 = y(cx.lo);
        if ([x1, y1, y2].some((v) => v == null)) continue;
        const cor = k[cx.cor] || k.blue;
        c.globalAlpha = 0.08; c.fillStyle = cor; c.fillRect(x1, y1, x2 - x1, y2 - y1);
        c.globalAlpha = 0.6; c.strokeStyle = cor; c.lineWidth = 1; c.strokeRect(x1, y1, x2 - x1, y2 - y1); c.globalAlpha = 0.9;
        this._fonte(500, 11); c.fillStyle = cor; c.fillText(cx.nome, x1 + 4, y1 - 4); c.globalAlpha = 1;
      }
      for (const ln of op.linhas || []) {
        const yy = y(ln.preco);
        if (yy == null) continue;
        const cor = k[ln.cor] || k.blue;
        linhaH(yy, cor, 0.85, [5, 3], 1.2);
        if (!(op.proxima?.planos || []).some((p) => [p.entrada, p.stop, p.alvo].some((v) => v != null && Math.abs(y(v) - yy) < 3))) dir.push({ y: yy, cor, txt: `${ln.nome} ${f(ln.preco)}` });
      }
      this._projecao(op.proxima, { y, xLog, n, k, f, dir, p0: this.bars[n - 1].close });
      this._fonte(500, 11); this.tradesTela = [];
      for (const t of op.trades || []) {
        const x1 = xt(t.entrada_t), x2 = t.saida_t ? xt(t.saida_t) : xLog(n - 1);
        const ye = y(t.entrada), ys = y(t.stop);
        if ([x1, x2, ye, ys].some((v) => v == null)) continue;
        const cor = t.status !== "fechado" ? k.blue : t.r > 0 ? k.green : k.red;
        c.globalAlpha = 0.08; c.fillStyle = k.red; c.fillRect(x1, Math.min(ye, ys), Math.max(3, x2 - x1), Math.abs(ys - ye));
        if (t.alvo != null) { const ya = y(t.alvo); if (ya != null) { c.fillStyle = k.green; c.fillRect(x1, Math.min(ye, ya), Math.max(3, x2 - x1), Math.abs(ya - ye)); } }
        c.globalAlpha = 1; c.strokeStyle = cor; c.lineWidth = 1.4;
        const yx = t.saida != null ? (y(t.saida) ?? ye) : ye, ys4 = [ye, ys, yx, t.alvo != null ? y(t.alvo) ?? ye : ye];
        this.tradesTela.push({ t, x1: x1 - 8, x2: Math.max(x2, x1 + 3) + 70, y1: Math.min(...ys4) - 6, y2: Math.max(...ys4) + 6, cor });
        c.beginPath(); c.moveTo(x1, ye); c.lineTo(x2, yx); c.stroke();
        c.fillStyle = cor; c.beginPath();
        if (t.dir === 1) { c.moveTo(x1, ye + 3); c.lineTo(x1 - 4, ye + 10); c.lineTo(x1 + 4, ye + 10); }
        else { c.moveTo(x1, ye - 3); c.lineTo(x1 - 4, ye - 10); c.lineTo(x1 + 4, ye - 10); }
        c.fill();
        c.fillText(t.status === "fechado" ? `${t.r > 0 ? "ganhou" : "perdeu"} ${Math.abs(t.r).toFixed(1).replace(".", ",")}x` : t.status === "pendente" ? "ordem" : "aberta", x2 + 3, yx + 3);
      }
    }

    // ---------- faixa provável: só duas linhas finas ----------
    const cone = s.cone;
    if (cone && cone.sigma > 0) {
      const l0 = n - 1;
      for (const sgn of [1, -1]) {
        c.strokeStyle = k.blue; c.globalAlpha = 0.55; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath();
        let ok = true;
        for (let i = 0; i <= cone.n; i++) {
          const xx = xLog(l0 + i), yy = y(cone.p0 + sgn * cone.sigma * Math.sqrt(Math.max(i, 0.0001)));
          if (xx == null || yy == null) { ok = false; break; }
          if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy);
        }
        if (ok) c.stroke();
        c.setLineDash([]); c.globalAlpha = 1;
        const xf = xLog(l0 + cone.n), yf = y(cone.p0 + cone.sigma * Math.sqrt(cone.n));
        if (sgn === 1 && xf != null && yf != null) { this._fonte(500, 11); c.fillStyle = k.blue; c.fillText("faixa provável", xf - 84, yf - 6); }
      }
    }

    // ---------- setup: caixas de risco e alvo à frente ----------
    const st = s.setup;
    if (st) {
      const la = this._timeToLogical(st.time);
      const x1 = xLog((la ?? n - 2) + 1), x2 = xLog(n - 1 + (cone?.n || 12));
      const ye = y(st.entrada), ys = y(st.stop), y1 = y(st.alvo1), y2 = y(st.alvo2);
      if ([x1, x2, ye, ys, y1, y2].every((v) => v != null)) {
        const w = x2 - x1, a = st.edge ? 0.16 : 0.08;
        c.globalAlpha = a; c.fillStyle = k.red; c.fillRect(x1, Math.min(ye, ys), w, Math.abs(ys - ye));
        c.fillStyle = k.green; c.fillRect(x1, Math.min(ye, y2), w, Math.abs(y2 - ye)); c.globalAlpha = 1;
        c.lineWidth = 1;
        const seg = (yy, cor, dash) => { c.strokeStyle = cor; c.setLineDash(dash); c.beginPath(); c.moveTo(x1, yy); c.lineTo(x2, yy); c.stroke(); c.setLineDash([]); };
        seg(ye, k.blue, []); seg(ys, k.red, []); seg(y1, k.green, [3, 3]); seg(y2, k.green, []);
        this._fonte(500, 11); c.fillStyle = st.dir === 1 ? k.green : k.red;
        c.fillText(`${st.dir === 1 ? "COMPRA" : "VENDA"}${st.edge ? "" : " · estudo"}`, x1 + 3, Math.min(ye, ys, y1, y2) - 5);
        dir.push({ y: ye, cor: k.blue, txt: `Entrada ${f(st.entrada)}` }, { y: ys, cor: k.red, txt: `Stop ${f(st.stop)}` },
          { y: y1, cor: k.green, txt: `Alvo 1 ${f(st.alvo1)}` }, { y: y2, cor: k.green, txt: `Alvo 2 ${f(st.alvo2)}` });
      }
    }

    // ---------- sua operação: por cima de tudo ----------
    this.alvosOp = []; this.xisOp = [];
    for (const orig of s.posicoes || []) {
      const pu = this.puxa?.ticket === orig.ticket && this.puxa.mexeu && this.puxa.qual !== "novo" ? this.puxa : null;
      const p = pu ? { ...orig, [pu.qual]: pu.preco, [pu.qual === "sl" ? "txtSl" : "txtTp"]: pu.salvando ? "salvando…" : orig.din?.(pu.preco) || "" } : orig;
      const ye = y(p.entrada), ya = pAtual == null ? null : y(pAtual), x1 = Math.max(0, xt(p.t - (p.t % (this.sec || 60))) ?? 0), x2 = xLog(n - 1);
      if (ye == null) continue;
      if (ya != null && x2 != null) { c.globalAlpha = 0.28; c.fillStyle = p.lucro >= 0 ? k.green : k.red; c.fillRect(x1, Math.min(ye, ya), Math.max(6, x2 - x1 + 6), Math.abs(ya - ye)); c.globalAlpha = 1; }
      const marca = (preco, cor, txt, dash = [], qual = null, fecha = null) => {
        const yy = y(preco); if (yy == null) return;
        const alvo = qual && { p: orig, qual, y: yy, x1 };
        if (alvo) this.alvosOp.push(alvo);
        linhaH(yy, cor, 1, dash, this.destaque === orig.ticket ? 3.5 : 2, x1);
        dir.push({ y: Math.max(12, Math.min(pane.h - 12, yy)), cor, txt, cheia: true, alvo, fecha, x1, vivo: this.destaque === orig.ticket });
      };
      marca(p.entrada, k.azulOp, `${p.nome ? p.nome[0].toUpperCase() + p.nome.slice(1) : p.dir === 1 ? "Comprei" : "Vendi"} ${p.volume}  ${f(p.entrada)}   ${this.fechandoOp === p.ticket ? "fechando…" : p.txtLucro + (p.txtCom && pane.w >= 600 ? `   comissão ${p.txtCom}` : "")}`, [], p.sl && p.tp ? null : "novo", this.onFechar ? p.ticket : null);
      if (p.sl) marca(p.sl, k.vermOp, `↕ Stop ${p.nome ? `da ${p.nome} ` : ""}${f(p.sl)}   ${p.txtSl}`, [], "sl");
      if (p.tp) marca(p.tp, k.verdeOp, `↕ Take ${p.nome ? `da ${p.nome} ` : ""}${f(p.tp)}   ${p.txtTp}`, [], "tp");
      if (p.corretora != null) marca(p.corretora, k.vermOp, `Sem stop: a corretora fecha aqui  ${f(p.corretora)}`, [5, 4]);
    }

    // ---------- ordem ainda na boleta: tracejada, porque não foi enviada ----------
    if (this.previa) {
      const o = this.previa;
      for (const [preco, cor, txt] of [[o.entrada, k.azulOp, `${o.dir === 1 ? "Comprar" : "Vender"} em ${f(o.entrada)}`], [o.stop, k.vermOp, `Stop ${f(o.stop)}   ${o.txtStop || ""}`], [o.take, k.verdeOp, `Take ${f(o.take)}   ${o.txtTake || ""}`]]) {
        const yy = preco == null ? null : y(preco); if (yy == null) continue;
        linhaH(yy, cor, 1, [5, 4], 1.5, 0);
        dir.push({ y: Math.max(12, Math.min(pane.h - 12, yy)), cor, txt: txt.trimEnd(), cheia: true });
      }
    }

    // ---------- etiquetas, sem sobreposição ----------
    this._layoutEtiquetas(this.previa ? dir.filter((e) => e.cheia) : dir, pane, "dir", k);      // montando uma ordem, só ela tem nome na direita
    this._layoutEtiquetas(esq, pane, "esq", k);
    this._desenharSoltos();

    // ---------- bolinhas de notícia (raio) e de abertura (letra) ----------
    for (const b of this.bolinhas) {
      const viva = this.marcoVivo === b.grupo.time, m = b.grupo.itens[0];
      c.fillStyle = k.fundo; c.beginPath(); c.arc(b.x, b.y, viva ? 12.5 : 11, 0, 7); c.fill();
      c.fillStyle = b.cor; c.beginPath(); c.arc(b.x, b.y, viva ? 11 : 9, 0, 7); c.fill();
      c.fillStyle = "#fff";
      if (m.tipo === "abertura") { this._fonte(600, 11); c.textAlign = "center"; c.fillText(/T.quio/.test(m.nome) ? "T" : /NY/.test(m.nome) ? "N" : /Fixing/.test(m.nome) ? "F" : "L", b.x, b.y + 4); c.textAlign = "left"; }
      else { c.beginPath(); [[1.5, -5.5], [-3.5, 1], [-0.4, 1], [-1.5, 5.5], [3.5, -1], [0.4, -1]].forEach(([dx, dy], i) => (i ? c.lineTo(b.x + dx, b.y + dy) : c.moveTo(b.x + dx, b.y + dy))); c.fill(); }
    }
  }
  // ---------- dados ----------
  setBars(bars, sec, digits) { this.bars = bars; this.sec = sec; this.digits = digits; }
  setItems(items) { this.items = items || []; this.selected = null; this.pending = null; this.drag = null; this.antesZoom = null; this.zerar(); }
  /** Esquece o desfazer: outro par, ou um aviso que já tocou e não pode voltar. */
  zerar() { this.antes = []; this.depois = []; this.foto = JSON.stringify(this.items); }
  _salva() {
    const f = JSON.stringify(this.items);
    if (f !== this.foto) { this.antes.push(this.foto); if (this.antes.length > 60) this.antes.shift(); this.depois = []; this.foto = f; }
    this.onChange(this.items);
  }
  desfazer(lado) {
    if (this.travado || this.drag || this.pending) return;
    const de = lado < 0 ? this.antes : this.depois, para = lado < 0 ? this.depois : this.antes; if (!de.length) return;
    para.push(this.foto); this.foto = de.pop(); this.items = JSON.parse(this.foto); this.selected = null; this.onChange(this.items);
  }
  _fim() { if (!this.continuo) this.setTool("cursor"); }
  get corAtual() { return (this.corAuto && COR_TF[this.tf]) || this.color; }
  _cor() { return { color: this.corAtual, ...(this.tf ? { tf: this.tf } : {}) }; }
  _estilo() { return { ...this._cor(), ...(this.esp !== 1.5 ? { esp: this.esp } : {}), ...(this.trac ? { trac: true } : {}) }; }
  setEstilo(o) { Object.assign(this, o); if (this.selected && !this.selected.alerta) { Object.assign(this.selected, o); this._salva(); } }
  desfazZoom() { if (this.antesZoom) this.chart.timeScale().setVisibleLogicalRange(this.antesZoom); this.antesZoom = null; }
  setTool(t) { this.tool = t; this.pending = null; this.onToolChange(t); }
  deleteSelected() {
    if (!this.selected) return;
    if (this.travado && this.selected !== this.calc) return;
    if (this.selected === this.calc) { this.setCalc(null); this.onCalc?.(); return; }
    this.items = this.items.filter((i) => i !== this.selected);
    this.selected = null;
    this._salva();
  }
  clear() { this.items = []; this.selected = null; this._salva(); }
  setColor(c) {
    if (this.selected && !this.selected.alerta) { this.selected.color = c; this._salva(); return; }      // muda só este desenho
    this.color = c; this.corAuto = false;
  }
  /** Cor de um tempo no desenho selecionado; sem tf, volta à cor automática nos próximos. */
  setTempo(tf) {
    const s = this.selected;
    if (s && !s.alerta) { s.tf = tf || s.tf || this.tf; s.color = COR_TF[s.tf] || s.color; this._salva(); } else this.corAuto = true;
  }

  // ---------- conversões tempo/preço <-> pixel ----------
  _timeToLogical(t) {
    const b = this.bars, n = b.length;
    if (!n) return null;
    if (t <= b[0].time) return (t - b[0].time) / this.sec;
    if (t >= b[n - 1].time) return n - 1 + (t - b[n - 1].time) / this.sec;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].time <= t) lo = m; else hi = m; }
    return lo + (t - b[lo].time) / (b[hi].time - b[lo].time);
  }
  _logicalToTime(l) {
    const b = this.bars, n = b.length;
    if (l <= 0) return b[0].time + Math.round(l) * this.sec;
    if (l >= n - 1) return b[n - 1].time + Math.round(l - (n - 1)) * this.sec;
    return b[Math.round(l)].time;
  }
  _xy(p) {
    const l = this._timeToLogical(p.time);
    const x = l == null ? null : this.chart.timeScale().logicalToCoordinate(l);
    const y = this.series.priceToCoordinate(p.price);
    return x == null || y == null ? null : { x, y };
  }
  _point(x, y) {
    const l = this.chart.timeScale().coordinateToLogical(x);
    let price = this.series.coordinateToPrice(y);
    if (l == null || price == null || !this.bars.length) return null;
    const idx = Math.round(l);
    if (this.magnet && idx >= 0 && idx < this.bars.length) {
      const b = this.bars[idx];
      let best = null, bestD = MAGNET;
      for (const v of [b.high, b.low, b.open, b.close]) {
        const d = Math.abs(this.series.priceToCoordinate(v) - y);
        if (d < bestD) { bestD = d; best = v; }
      }
      if (best != null) price = best;
    }
    return { time: this._logicalToTime(idx), price: +price.toFixed(this.digits) };
  }
  _local(e) {
    const r = this.container.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  _pane() {
    return { w: this.chart.timeScale().width(), h: this.container.clientHeight - this.chart.timeScale().height() };
  }

  // ---------- eventos ----------
  _down(e) {
    if (e.button !== 0) return;
    const { x, y } = this._local(e);
    const pane = this._pane();
    if (e.target.closest?.("#calc-card, #boleta-card, #marco-card, #ind-legenda")) return;
    if (x > pane.w || y > pane.h) return; // escalas de preço/tempo: deixa o gráfico tratar

    if (this.tool !== "cursor") {
      e.stopPropagation(); e.preventDefault();
      const p = this._point(x, y);
      if (!p) return;
      if (this.tool === "alerta") {
        this._add({ type: "hline", alerta: true, price: p.price, color: "#b26a00" }); this.setTool("cursor"); this.selected = null;
      } else if (this.tool === "hline") {
        this._add({ type: "hline", price: p.price, ...this._estilo() });
        this._fim();
      } else if (this.tool === "vline") {
        this._add({ type: "vline", p1: p, ...this._estilo() }); this._fim();
      } else if (this.tool === "pincel") {
        this.pending = { type: "pincel", pts: [this._livre(x, y)], ...this._estilo(), _sx: x, _sy: y };
      } else if (this.tool === "text") {
        const txt = window.prompt("Texto da anotação:");
        if (txt) this._add({ type: "text", p1: p, text: txt, ...this._cor() });
        this._fim();
      } else if (this.tool === "compra" || this.tool === "venda") {
        this._add(novaPosicao(this, this.tool === "compra" ? 1 : -1, p)); this._fim();
      } else if (this.tool === "vwap") {
        this._add({ type: "vwap", p1: p, ...this._cor() }); this._fim();
      } else if (!this.pending) {
        this.pending = { type: this.tool, p1: p, p2: { ...p }, ...this._estilo(), _sx: x, _sy: y };
      } else {
        this.pending[this.pending.p3 ? "p3" : "p2"] = p;
        this._avanca();
      }
      return;
    }

    const xis = e.button === 0 ? this._hitXis(x, y) : null;
    if (xis) { e.stopPropagation(); e.preventDefault(); if (this.fechandoOp == null) this.xisBaixo = xis.ticket; return; }
    const op = this._hitOp(x, y);
    if (op) {
      e.stopPropagation(); e.preventDefault();
      if (!this.puxa) this.puxa = { ticket: op.p.ticket, p: op.p, qual: op.qual, y0: y, dy: op.qual === "novo" ? 0 : op.y - y, preco: null, mexeu: false };
      return;
    }
    const hit = this._hit(x, y);
    if (hit) {
      e.stopPropagation(); e.preventDefault();
      if (hit.handle === "levar") { this.onLevar?.(hit.item); return; }
      this.selected = hit.item;
      this.drag = { item: hit.item, handle: hit.handle, start: this._point(x, y), livre: this._livre(x, y), orig: JSON.parse(JSON.stringify(hit.item)) };
    } else {
      this.selected = null; this.regua = null;
    }
  }
  _move(e) {
    const { x, y } = this._local(e);
    if (this.xisBaixo != null) return;
    if (this.puxa && !this.puxa.salvando) {
      const u = this.puxa;
      if (!u.mexeu && Math.abs(y - u.y0) < 4) return;
      const b = this.bars.at(-1), v = this.series.coordinateToPrice(Math.max(2, Math.min(this._pane().h - 2, y + (Math.abs(u.dy) > 14 ? 0 : u.dy))));
      if (v == null || !b) return;
      u.preco = +v.toFixed(this.digits); u.mexeu = true;
      // sem stop ou sem take: puxar a linha da entrada cria o que falta, conforme o lado
      if (u.novo || u.qual === "novo") { u.novo = true; const q = (u.preco - b.close) * u.p.dir < 0 ? "sl" : "tp"; u.qual = u.p[q] ? "novo" : q; }
      this.container.style.cursor = "ns-resize";
      return;
    }
    if (this.pending) {
      const p = this._point(x, y);
      if (this.pending.type === "pincel") { const u = this.pending, q = this._livre(x, y); if (q && Math.hypot(x - u._sx, y - u._sy) > 3) { u.pts.push(q); u._sx = x; u._sy = y; } }
      else if (p) this.pending[this.pending.p3 ? "p3" : "p2"] = p;
      return;
    }
    if (this.drag) {
      const p = this._point(x, y);
      if (!p || !this.drag.start) return;
      const it = this.drag.item, o = this.drag.orig, h = this.drag.handle;
      if (it.type === "pos") puxaPos(this, it, h, o, this.drag.start, p);
      else if (it.type === "lote") { it[h] = { time: o[h].time, price: p.price }; this.onCalc?.(); }
      else if (h === "p1" || h === "p2" || h === "p3") { it[h] = p; }
      else {
        const dt = p.time - this.drag.start.time, dp = p.price - this.drag.start.price;
        if (it.type === "hline") it.price = +(o.price + dp).toFixed(this.digits);
        if (o.pts) { const a = this._livre(x, y), b = this.drag.livre; if (a && b) it.pts = o.pts.map(([t, v]) => [t + a[0] - b[0], +(v + a[1] - b[1]).toFixed(this.digits + 1)]); }
        for (const k of ["p1", "p2", "p3"]) if (o[k]) it[k] = { time: o[k].time + dt, price: +(o[k].price + dp).toFixed(this.digits) };
      }
      return;
    }
    if (this.tool === "cursor") {
      const pane = this._pane();
      const inPane = x >= 0 && y >= 0 && x <= pane.w && y <= pane.h;
      this.posViva = inPane ? this._hitPos(x, y) : null;      // o × só existe com o cursor em cima da etiqueta ou da linha da entrada
      this._destacar(inPane ? this.posViva ?? this._hitOp(x, y)?.p.ticket ?? null : null);
      const xis = inPane ? this._hitXis(x, y) : null; this.xisVivo = xis?.ticket ?? null; this.container.title = xis ? "Fechar a operação agora" : "";
      this.container.style.cursor = !inPane ? "" : xis ? "pointer" : this._hitOp(x, y) ? "ns-resize" : this._hit(x, y) ? "move" : "";
    } else {
      this.container.style.cursor = "crosshair";
    }
  }
  /** O × de fechar debaixo do mouse. */
  _hitXis(x, y) { return this.onFechar ? this.xisOp.find(({ caixa: q }) => q && x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]) || null : null; }
  /** Só avisa quando muda: passar o mouse na lista de baixo também destaca, e o gráfico não pode apagar. */
  _destacar(ticket) {
    if (ticket === this._destMouse) return;
    this._destMouse = this.destaque = ticket; this.onDestaque?.(ticket);
  }
  _hitPos(x, y) {
    if (!this.onFechar) return null;
    const l = this.xisOp, a = l.find(({ toda: q }) => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]) || l.filter((o) => x >= o.x1 && Math.abs(y - o.y) < 5).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
    return a?.ticket ?? null;
  }
  async _fechar(ticket) {
    this.fechandoOp = ticket;
    try { await this.onFechar(ticket); } finally { this.fechandoOp = null; }
  }
  /** Linha (ou etiqueta) de stop, take ou entrada debaixo do mouse. */
  _hitOp(x, y) {
    if (!this.onMudar) return null;
    const na = (a) => a.caixa && x >= a.caixa[0] && x <= a.caixa[2] && y >= a.caixa[1] && y <= a.caixa[3];
    return this.alvosOp.find(na) || this.alvosOp.filter((a) => x >= a.x1 && Math.abs(y - a.y) < HIT).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0] || null;
  }
  async _soltar() {
    const u = this.puxa;
    if (u.salvando) return;
    if (!u.mexeu || u.qual === "novo" || u.preco === u.p[u.qual]) { this.puxa = null; return; }
    u.salvando = true;
    try { await this.onMudar(u.p, u.qual, u.preco); } finally { this.puxa = null; }
  }
  _up(e) {
    if (this.xisBaixo != null) {
      const { x, y } = this._local(e), tk = this.xisBaixo; this.xisBaixo = null;
      if (this._hitXis(x, y)?.ticket === tk) this._fechar(tk);      // soltou fora: desistiu
      return;
    }
    if (this.puxa) { this._soltar(); return; }
    if (this.pending) {
      const { x, y } = this._local(e);
      if (this.pending.type === "pincel") { const { _sx, _sy, ...d } = this.pending; this.pending = null; if (d.pts.length > 2) this._add(d); this._fim(); return; }
      // arrastar-e-soltar também cria (além de clique-clique)
      if (!this.pending.p3 && Math.hypot(x - this.pending._sx, y - this.pending._sy) > 6) this._avanca();
      return;
    }
    if (this.drag) { this.drag = null; this._salva(); }
  }
  _key(e) {
    if (e.key === "Escape" && this.xisBaixo != null) { this.xisBaixo = null; return; }
    if (e.key === "Escape" && this.puxa && !this.puxa.salvando) { this.puxa = null; return; }      // solta sem mudar nada
    if (e.target.closest?.("input, select, textarea, dialog")) return;
    if (e.key === "Escape") { this.pending = null; this.regua = null; this.selected = null; this.setTool("cursor"); }
    if ((e.key === "Delete" || e.key === "Backspace") && this.selected) { e.preventDefault(); this.deleteSelected(); }
  }
  /** Segundo clique: canal e projeção ainda pedem o terceiro ponto. */
  _avanca() {
    const u = this.pending;
    if (TRES.has(u.type) && !u.p3) { if (u.p1.time !== u.p2.time) u.p3 = { ...u.p2 }; return; }
    this._finishPending();
  }
  /** Ponto sem grudar na barra, para o pincel. coordinateToLogical arredonda: a fração sai da distância até o centro da barra. */
  _livre(x, y) {
    const ts = this.chart.timeScale(), l = ts.coordinateToLogical(x), v = this.series.coordinateToPrice(y), b = this.bars, n = b.length; if (l == null || v == null || !n) return null;
    const x0 = ts.logicalToCoordinate(l), larg = ts.logicalToCoordinate(l + 1) - x0, q = l + (larg ? (x - x0) / larg : 0), i = Math.floor(q);
    const t = q <= 0 ? b[0].time + q * this.sec : q >= n - 1 ? b[n - 1].time + (q - n + 1) * this.sec : b[i].time + (q - i) * (b[i + 1].time - b[i].time);
    return [Math.round(t), +v.toFixed(this.digits + 1)];
  }
  _finishPending() {
    const { _sx, _sy, ...d } = this.pending;
    this.pending = null;
    if (d.p1.time === d.p2.time && d.p1.price === d.p2.price) return;
    if (d.type === "lote") { this.setCalc(d.p1, d.p2); this.setTool("cursor"); this.onCalc?.(); return; }      // linhas arrastáveis, não ficam salvas
    if (d.type === "zoom") {
      const a = this._timeToLogical(d.p1.time), b = this._timeToLogical(d.p2.time), ts = this.chart.timeScale();
      if (Math.abs(a - b) >= 2) { this.antesZoom = ts.getVisibleLogicalRange(); ts.setVisibleLogicalRange({ from: Math.min(a, b) - 0.5, to: Math.max(a, b) + 0.5 }); }
      this.setTool("cursor"); return;
    }
    if (d.type === "medir") { this.regua = d; this.setTool("cursor"); return; }      // some no próximo clique, não fica salva
    this._add(d);
    this._fim();
  }
  setCalc(p1, p2) { this.calc = p1 ? { type: "lote", p1, p2 } : null; if (this.selected?.type === "lote") this.selected = null; }
  _add(d) {
    d.id = Math.random().toString(36).slice(2, 10);
    this.items.push(d);
    this.selected = d;
    this._salva();
  }

  // ---------- hit test ----------
  _hit(x, y) {
    const cg = this.calc && this._geom(this.calc);
    if (cg) for (const k of ["p2", "p1"]) if (Math.abs(y - cg[k].y) < HIT && x >= Math.min(cg.p1.x, cg.p2.x) - HIT) return { item: this.calc, handle: k };
    if (this.travado || this.oculto) return null;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (TRACOS.has(it.type)) { const h = pegaTraco(this, it, x, y); if (h) return { item: it, handle: h }; continue; }
      if (TIPOS.has(it.type)) { const h = pega(this, it, x, y, it === this.selected); if (h) return { item: it, handle: h }; continue; }
      const g = this._geom(it);
      if (!g) continue;
      if (it.type === "hline") { if (Math.abs(y - g.y) < HIT) return { item: it, handle: "body" }; continue; }
      for (const k of ["p1", "p2"]) if (g[k] && Math.hypot(x - g[k].x, y - g[k].y) <= HANDLE + 3) return { item: it, handle: k };
      if (it.type === "trend" || it.type === "ray") {
        if (distSeg(x, y, g.p1, g.end) < HIT) return { item: it, handle: "body" };
      } else if (it.type === "rect") {
        const [x0, x1] = [Math.min(g.p1.x, g.p2.x), Math.max(g.p1.x, g.p2.x)];
        const [y0, y1] = [Math.min(g.p1.y, g.p2.y), Math.max(g.p1.y, g.p2.y)];
        if (x >= x0 - HIT && x <= x1 + HIT && y >= y0 - HIT && y <= y1 + HIT) return { item: it, handle: "body" };
      } else if (it.type === "text") {
        if (x >= g.p1.x - 4 && x <= g.p1.x + g.w + 4 && y >= g.p1.y - 16 && y <= g.p1.y + 4) return { item: it, handle: "body" };
      }
    }
    return null;
  }
  _geom(it) {
    if (it.type === "hline") { const y = this.series.priceToCoordinate(it.price); return y == null ? null : { y }; }
    const p1 = this._xy(it.p1);
    if (!p1) return null;
    if (it.type === "text") { this.ctx.font = "13px Segoe UI, sans-serif"; return { p1, w: this.ctx.measureText(it.text).width }; }
    const p2 = this._xy(it.p2);
    if (!p2) return null;
    let end = p2;
    if (it.type === "ray" && p2.x !== p1.x) {
      const X = this._pane().w;
      end = { x: X, y: p1.y + (p2.y - p1.y) * (X - p1.x) / (p2.x - p1.x) };
      if (p2.x < p1.x) end = { x: 0, y: p1.y + (p2.y - p1.y) * (0 - p1.x) / (p2.x - p1.x) };
    }
    return { p1, p2, end };
  }

  // ---------- desenho ----------
  _resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.canvas.width = w * dpr; this.canvas.height = h * dpr;
    this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px";
    this.dpr = dpr;
  }
  render() {
    const c = this.ctx, dpr = this.dpr || 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.bars.length) return;
    const pane = this._pane();
    c.save();
    c.beginPath(); c.rect(0, 0, pane.w, pane.h); c.clip();
    this._drawSistema(pane);
    this.extra?.(this, pane);                                // estudos: Smart Money, Elliott, Ichimoku…
    const all = [...(this.oculto ? [] : this.items), ...(this.calc ? [this.calc] : []), ...(this.pending ? [this.pending] : []), ...(this.regua ? [this.regua] : [])];
    for (const it of all) this._draw(it, pane, it === this.selected || it === this.pending);
    for (const it of all) if (it.tf && it.tf !== this.tf) this._selo(it, pane);
    c.restore();
    // rótulos de preço das linhas horizontais na escala
    if (!this.oculto) for (const it of this.items) if (it.type === "hline") this._priceTag(it, pane);
  }
  _draw(it, pane, sel) {
    if (TRACOS.has(it.type)) return desenhaTraco(this, it, pane, sel);
    if (TIPOS.has(it.type)) return desenha(this, it, pane, sel);
    const c = this.ctx, g = this._geom(it);
    if (!g) return;
    c.strokeStyle = it.color; c.fillStyle = it.color; c.lineWidth = (it.esp || 1.5) + (sel ? 0.5 : 0); c.setLineDash(it.trac ? [6, 4] : []);
    if (it.type === "hline") {
      if (it.alerta) c.setLineDash([6, 4]);
      c.beginPath(); c.moveTo(0, g.y); c.lineTo(pane.w, g.y); c.stroke(); c.setLineDash([]);
      if (it.alerta) { this._fonte(600, 11.5); c.fillText("Avisar aqui", 8, g.y - 5); }
    } else if (it.type === "zoom") {
      c.setLineDash([]); c.globalAlpha = 0.12; c.fillStyle = "#3b74b8"; c.fillRect(Math.min(g.p1.x, g.p2.x), 0, Math.abs(g.p2.x - g.p1.x), pane.h); c.globalAlpha = 1; return;
    } else if (it.type === "lote") {
      const x = Math.max(0, Math.min(g.p1.x, g.p2.x)), az = "#3b74b8", vm = "#b5362e";
      c.fillStyle = vm; c.globalAlpha = 0.1; c.fillRect(x, Math.min(g.p1.y, g.p2.y), pane.w - x, Math.abs(g.p2.y - g.p1.y)); c.globalAlpha = 1;
      const t = this.textoCalc ? this.textoCalc(it) : ["", ""], ac = g.p2.y < g.p1.y; this._fonte(600, 12); c.lineWidth = 1.5;
      [[g.p1.y, az, t[0], ac ? 1 : -1], [g.p2.y, vm, t[1], ac ? -1 : 1]].forEach(([yy, cor, txt, lado]) => {
        c.strokeStyle = cor; c.setLineDash([7, 4]); c.beginPath(); c.moveTo(x, yy); c.lineTo(pane.w, yy); c.stroke(); c.setLineDash([]);
        const lw = c.measureText(txt).width + 16, by = lado > 0 ? yy + 3 : yy - 23, bx = Math.max(4, Math.min(x, pane.w - lw - 4));
        c.fillStyle = cor; c.beginPath(); c.roundRect(bx, by, lw, 20, 3); c.fill(); c.fillStyle = "#fff"; c.fillText(txt, bx + 8, by + 14);
      });
      return;
    } else if (it.type === "medir") {
      c.setLineDash([]);
      const dp = it.p2.price - it.p1.price, cor = dp >= 0 ? "#2962ff" : "#c03a31", x = Math.min(g.p1.x, g.p2.x), y = Math.min(g.p1.y, g.p2.y), w = Math.abs(g.p2.x - g.p1.x), h = Math.abs(g.p2.y - g.p1.y);
      c.fillStyle = cor; c.strokeStyle = cor; c.lineWidth = 1; c.globalAlpha = 0.14; c.fillRect(x, y, w, h); c.globalAlpha = 1;
      const my = (g.p1.y + g.p2.y) / 2, mx = (g.p1.x + g.p2.x) / 2;
      c.beginPath(); c.moveTo(mx, g.p1.y); c.lineTo(mx, g.p2.y); c.moveTo(g.p1.x, my); c.lineTo(g.p2.x, my); c.stroke();
      const l = this.textoRegua ? this.textoRegua(it) : [], ac = dp >= 0; this._fonte(600, 12);
      const lw = Math.max(...l.map((t) => c.measureText(t).width)) + 20, lh = l.length * 17 + 10;
      const bx = Math.max(4, Math.min(pane.w - lw - 4, mx - lw / 2)); let by = ac ? y - lh - 6 : y + h + 6; by = Math.max(4, Math.min(pane.h - lh - 4, by));
      c.fillStyle = cor; c.beginPath(); c.roundRect(bx, by, lw, lh, 4); c.fill(); c.fillStyle = "#fff"; c.textAlign = "center";
      l.forEach((t, i) => c.fillText(t, bx + lw / 2, by + 18 + i * 17)); c.textAlign = "left";
      return;
    } else if (it.type === "trend" || it.type === "ray") {
      c.beginPath(); c.moveTo(g.p1.x, g.p1.y); c.lineTo(g.end.x, g.end.y); c.stroke();
    } else if (it.type === "rect") {
      const x = Math.min(g.p1.x, g.p2.x), y = Math.min(g.p1.y, g.p2.y);
      const w = Math.abs(g.p2.x - g.p1.x), h = Math.abs(g.p2.y - g.p1.y);
      c.globalAlpha = 0.14; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeRect(x, y, w, h);
    } else if (it.type === "text") {
      c.font = "13px Segoe UI, sans-serif"; c.fillText(it.text, g.p1.x, g.p1.y);
    }
    c.setLineDash([]);
    if (sel && g.p1 && it.type !== "text") for (const p of [g.p1, g.p2]) {
      c.beginPath(); c.arc(p.x, p.y, HANDLE, 0, Math.PI * 2);
      c.fillStyle = "#0f1218"; c.fill(); c.stroke();
    }
  }
  /** Desenho feito em outro tempo gráfico: o nome do tempo aparece pequeno ao lado dele. */
  _selo(it, pane) {
    let x, y;
    if (it.type === "hline") { x = 8; y = this.series.priceToCoordinate(it.price); if (y != null) y -= 5; }
    else {
      const ps = [it.p1, it.p2].filter(Boolean).map((p) => this._xy(p)).filter((p) => p && p.x >= 0 && p.x < pane.w - 30 && p.y > 14 && p.y < pane.h);
      if (it.type === "pincel" && it.pts?.[0]) { const p = this._xy(it.pts[0]); if (p) ps.push(p); }
      if (!ps.length) return;
      const p = ps.reduce((a, b) => (b.x > a.x ? b : a)); x = p.x + 5; y = p.y - 6;
      if (it.type === "vline") y = 14;
      if (it.type === "text") { x = p.x; y = p.y - 15; }
    }
    if (y == null) return;
    const c = this.ctx; this._fonte(600, 10.5);
    c.lineWidth = 3; c.strokeStyle = this.sistema?.cores?.fundo || "#fff"; c.strokeText(it.tf, x, y); c.fillStyle = it.color; c.fillText(it.tf, x, y);
  }
  _priceTag(it, pane) {
    const y = this.series.priceToCoordinate(it.price);
    if (y == null || y < 0 || y > pane.h) return;
    const c = this.ctx, txt = it.price.toFixed(this.digits);
    c.font = "11px Segoe UI, sans-serif";
    const w = c.measureText(txt).width + 10;
    c.fillStyle = it.color; c.fillRect(pane.w + 1, y - 9, w, 18);
    c.fillStyle = "#fff"; c.fillText(txt, pane.w + 6, y + 4);
  }
}

function distSeg(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = dx * dx + dy * dy;
  let t = L ? ((x - a.x) * dx + (y - a.y) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}
