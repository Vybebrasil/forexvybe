"""Motor Brooks: leitura de price action ao estilo Al Brooks.

Ver conhecimento/05_playbook_al_brooks.md.

Regras de honestidade do motor:
- Um sinal só nasce no FECHAMENTO da barra de sinal e só usa dados até ela (sem olhar o futuro).
- A barra em formação (a última) nunca gera sinal.
- O contexto do tempo maior usa apenas barras do tempo maior JÁ FECHADAS.
- O resultado de cada sinal é simulado com custos (spread + comissão + slippage).
  Barra ambígua (toca stop e alvo) conta como STOP (conservador).

Implementado: anatomia das barras, EMA20, ATR, estado de mercado, always-in,
contagem H/L, setups S1 (H1/H2 e L1/L2), S2 (primeiro toque na EMA após gap) e
S4 (falha de rompimento em range). S3, S5, S6 e S7 virão nas próximas etapas.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field

SETUP_NOMES = {
    "S1-H1": "Pullback H1 (canal estreito)",
    "S1-H2": "Pullback H2 (2 pernas)",
    "S1-L1": "Pullback L1 (canal estreito)",
    "S1-L2": "Pullback L2 (2 pernas)",
    "S2-C": "1º toque na EMA após 20+ barras (compra)",
    "S2-V": "1º toque na EMA após 20+ barras (venda)",
    "S4-C": "Falha de rompimento do fundo do range (compra)",
    "S4-V": "Falha de rompimento do topo do range (venda)",
    # versões mais fiéis ao Brooks (pesquisa de 2026-11-15)
    "S1F-H2": "H2 fiel: barra de reversão de alta no toque da EMA, stop na barra de sinal",
    "S1F-L2": "L2 fiel: barra de reversão de baixa no toque da EMA, stop na barra de sinal",
    "S4F-C": "2ª falha de rompimento do fundo do range (compra)",
    "S4F-V": "2ª falha de rompimento do topo do range (venda)",
    # livros Trends (cap. 19) e Trading Ranges (caps. 2 e 21) — rodada de 2026-11-15
    "S5-H1": "1º pullback em tendência FORTE (compra)",
    "S5-L1": "1º pullback em tendência FORTE (venda)",
    "S7-C": "2ª tentativa no fundo do range (compra)",
    "S7-V": "2ª tentativa no topo do range (venda)",
    "S8-H2": "H2 fiel ao livro (compra), alvo de movimento medido",
    "S8-L2": "L2 fiel ao livro (venda), alvo de movimento medido",
    "S9-C": "Teste do rompimento de alta (compra)",
    "S9-V": "Teste do rompimento de baixa (venda)",
    "S10-C": "Fim do spike e canal de baixa (compra até o início do canal)",
    "S10-V": "Fim do spike e canal de alta (venda até o início do canal)",
}


def forca_tendencia(bars, feats, e, i, d, n=10) -> int:
    """Pontuação 0–6 dos 'sinais de força' do Brooks nas últimas n barras, no sentido d:
    1) maioria de barras de tendência a favor; 2) sombras pequenas contra; 3) micro gap
    (barra depois de uma barra forte não volta até a máxima/mínima da barra anterior a ela);
    4) nenhuma barra forte contra; 5) preço sempre do lado certo da EMA20; 6) novo extremo recente."""
    if i < n + 2 or e[i] is None:
        return 0
    jan = range(i - n + 1, i + 1)
    favor = ("alta", "alta_forte") if d == 1 else ("baixa", "baixa_forte")
    forte_contra = "baixa_forte" if d == 1 else "alta_forte"
    pts = 0
    if sum(1 for k in jan if feats[k]["tipo"] in favor) >= 0.6 * n:
        pts += 1
    caudas = [(1 - feats[k]["pos_fech"]) if d == 1 else feats[k]["pos_fech"] for k in jan if feats[k]["tipo"] in favor]
    if caudas and sum(caudas) / len(caudas) < 0.25:
        pts += 1
    forte = ("alta_forte",) if d == 1 else ("baixa_forte",)
    if any(feats[k]["tipo"] in forte and k + 1 <= i and
           ((bars[k + 1]["low"] >= bars[k - 1]["high"]) if d == 1 else (bars[k + 1]["high"] <= bars[k - 1]["low"])) for k in jan):
        pts += 1
    if not any(feats[k]["tipo"] == forte_contra for k in jan):
        pts += 1
    if all(e[k] is not None and ((bars[k]["close"] > e[k]) if d == 1 else (bars[k]["close"] < e[k])) for k in jan):
        pts += 1
    ext = max(b["high"] for b in bars[i - n + 1 : i + 1]) if d == 1 else min(b["low"] for b in bars[i - n + 1 : i + 1])
    ext_ant = max(b["high"] for b in bars[i - 3 * n : i - n + 1]) if d == 1 else min(b["low"] for b in bars[i - 3 * n : i - n + 1])
    if (ext > ext_ant) if d == 1 else (ext < ext_ant):
        pts += 1
    return pts

MAX_BARRAS_TRADE = 60   # tempo máximo de um trade (em barras) antes de sair no fechamento
# Barra que toca stop E alvo: sem dados intrabarra não dá para saber a ordem.
# "stop" = conservador (padrão). "alvo" = otimista (só para medir o tamanho do viés).
AMBIGUO = "stop"
JANELA_RANGE = 20


# ---------------------------------------------------------------- indicadores
def ema(values: list[float], period: int = 20) -> list[float | None]:
    out: list[float | None] = []
    k = 2 / (period + 1)
    cur = None
    for i, v in enumerate(values):
        if i < period - 1:
            out.append(None)
            continue
        cur = sum(values[i - period + 1 : i + 1]) / period if cur is None else v * k + cur * (1 - k)
        out.append(cur)
    return out


def atr(bars: list[dict], period: int = 14) -> list[float]:
    out, cur = [], None
    for i, b in enumerate(bars):
        tr = b["high"] - b["low"]
        if i:
            pc = bars[i - 1]["close"]
            tr = max(tr, abs(b["high"] - pc), abs(b["low"] - pc))
        cur = tr if cur is None else cur + (tr - cur) / period
        out.append(cur)
    return out


def bar_features(b: dict, prev: dict | None) -> dict:
    rng = b["high"] - b["low"]
    if rng <= 0:
        return {"tipo": "doji", "corpo_pct": 0.0, "pos_fech": 0.5, "sobrep": 1.0}
    corpo_pct = abs(b["close"] - b["open"]) / rng
    pos_fech = (b["close"] - b["low"]) / rng
    sobrep = 0.0
    if prev:
        sobrep = max(0.0, min(b["high"], prev["high"]) - max(b["low"], prev["low"])) / rng
    if corpo_pct < 0.3:
        tipo = "doji"
    elif b["close"] > b["open"]:
        tipo = "alta_forte" if corpo_pct >= 0.5 and pos_fech >= 0.66 else "alta"
    else:
        tipo = "baixa_forte" if corpo_pct >= 0.5 and pos_fech <= 0.34 else "baixa"
    return {"tipo": tipo, "corpo_pct": round(corpo_pct, 3), "pos_fech": round(pos_fech, 3),
            "sobrep": round(sobrep, 3)}


# ---------------------------------------------------------------- contexto
def market_state(bars, e, a, feats) -> tuple[list[str], list[int]]:
    """Estado no espectro de Brooks + direção (1 alta, -1 baixa, 0 sem direção)."""
    n = len(bars)
    estados, dirs = ["indefinido"] * n, [0] * n
    for i in range(40, n):  # EMA20 válida desde a barra 19; janela olha 21 barras atrás
        if e[i] is None or e[i - 10] is None or a[i] <= 0:
            continue
        slope = (e[i] - e[i - 10]) / a[i]
        side = [1 if bars[j]["close"] > e[j] else -1 for j in range(i - 20, i + 1)]
        crosses = sum(1 for s0, s1 in zip(side, side[1:]) if s0 != s1)
        touches = sum(1 for j in range(i - 19, i + 1) if bars[j]["low"] <= e[j] <= bars[j]["high"])
        ult3 = [feats[j]["tipo"] for j in range(i - 2, i + 1)]
        ampl3 = max(b["high"] for b in bars[i - 2 : i + 1]) - min(b["low"] for b in bars[i - 2 : i + 1])
        ult6 = range(i - 5, i + 1)
        sob6 = sum(feats[j]["sobrep"] for j in ult6) / 6
        dojis6 = sum(1 for j in ult6 if feats[j]["tipo"] == "doji")
        ampl6 = max(bars[j]["high"] for j in ult6) - min(bars[j]["low"] for j in ult6)

        if all(t == "alta_forte" for t in ult3) and ampl3 > 2.5 * a[i]:
            estados[i], dirs[i] = "spike", 1
        elif all(t == "baixa_forte" for t in ult3) and ampl3 > 2.5 * a[i]:
            estados[i], dirs[i] = "spike", -1
        elif sob6 >= 0.6 and dojis6 >= 3 and ampl6 < 2.5 * a[i]:
            estados[i] = "barbwire"
        elif abs(slope) >= 1.2 and crosses <= 2:
            estados[i] = "canal_estreito" if touches <= 3 else "canal_amplo"
            dirs[i] = 1 if slope > 0 else -1
        elif abs(slope) >= 0.6 and crosses <= 4:
            estados[i], dirs[i] = "canal_amplo", 1 if slope > 0 else -1
        else:
            estados[i] = "range"
    return estados, dirs


def always_in(estados: list[str], dirs: list[int]) -> list[int]:
    """Lado que controla o mercado. Mantém o lado durante pullbacks curtos;
    zera após 20 barras seguidas de range/barbwire."""
    out, ai, parado = [], 0, 0
    for est, d in zip(estados, dirs):
        if d != 0:
            ai, parado = d, 0
        elif est in ("range", "barbwire"):
            parado += 1
            if parado >= 20:
                ai = 0
        out.append(ai)
    return out


def leg_counts(bars, ai) -> list[dict]:
    """Contagem H1/H2.. (alta) e L1/L2.. (baixa) no sentido do always-in.

    H{n}: barra cuja máxima supera a máxima da barra anterior durante um pullback.
    Depois de uma contagem, só conta de novo após o pullback voltar (máxima menor).
    Zera quando o preço faz novo extremo da tendência."""
    out = [{"rotulo": None, "cnt": 0, "armado": False, "pb_ext": None, "ext": None}]
    d, ext, cnt, armado, pb_ext = 0, None, 0, False, None
    for i in range(1, len(bars)):
        b, p = bars[i], bars[i - 1]
        rotulo = None
        if ai[i] != d:
            d = ai[i]
            ext = b["high"] if d == 1 else b["low"]
            cnt, armado, pb_ext = 0, False, None
        elif d == 1:
            if armado and b["high"] > p["high"]:
                cnt += 1
                armado = False
                rotulo = f"H{cnt}"
            if b["high"] > ext:
                ext, cnt, armado, pb_ext = b["high"], 0, False, None
            else:
                if b["high"] < p["high"]:
                    armado = True
                pb_ext = b["low"] if pb_ext is None else min(pb_ext, b["low"])
        elif d == -1:
            if armado and b["low"] < p["low"]:
                cnt += 1
                armado = False
                rotulo = f"L{cnt}"
            if b["low"] < ext:
                ext, cnt, armado, pb_ext = b["low"], 0, False, None
            else:
                if b["low"] > p["low"]:
                    armado = True
                pb_ext = b["high"] if pb_ext is None else max(pb_ext, b["high"])
        out.append({"rotulo": rotulo, "cnt": cnt, "armado": armado, "pb_ext": pb_ext, "ext": ext})
    return out


def leg_counts_fiel(bars, ai, a, feats) -> list[dict]:
    """Contagem H/L como no livro (Trading Ranges, caps. 16–18):
    - H1: 1ª barra que supera a máxima da anterior durante o pullback;
    - H2 só depois de uma NOVA perna de queda: o preço precisa negociar ABAIXO da mínima da barra
      do H1 (o H1 falhou) e então voltar a superar a máxima da barra anterior;
    - barra de baixa forte (>1,2 ATR) durante o pullback marca o pullback como "forte" (o livro
      manda esperar mais, não comprar o H2);
    - guarda o início da perna que levou ao extremo, para o alvo de movimento medido (perna 1 = perna 2).
    Espelho para L1/L2 em tendência de baixa."""
    n = len(bars)
    out = [None] * n
    d = 0
    ext = ext_i = None
    cnt, armado, pb_ext, ref, forte = 0, False, None, None, False
    for i in range(n):
        b = bars[i]
        rot = None
        if i == 0 or ai[i] != d:
            d = ai[i]
            ext, ext_i = (b["high"] if d >= 0 else b["low"]), i
            cnt, armado, pb_ext, ref, forte = 0, False, None, None, False
        elif d == 1:
            p = bars[i - 1]
            if armado and b["high"] > p["high"]:
                cnt += 1; armado = False; rot = f"H{cnt}"; ref = b["low"]
            if b["high"] > ext:
                ext, ext_i, cnt, armado, pb_ext, ref, forte = b["high"], i, 0, False, None, None, False
            else:
                pb_ext = b["low"] if pb_ext is None else min(pb_ext, b["low"])
                if feats[i]["tipo"] == "baixa_forte" and b["high"] - b["low"] > 1.2 * a[i]:
                    forte = True
                if cnt == 0 and b["high"] < p["high"]:
                    armado = True
                elif cnt >= 1 and ref is not None and b["low"] < ref:
                    armado = True
        elif d == -1:
            p = bars[i - 1]
            if armado and b["low"] < p["low"]:
                cnt += 1; armado = False; rot = f"L{cnt}"; ref = b["high"]
            if b["low"] < ext:
                ext, ext_i, cnt, armado, pb_ext, ref, forte = b["low"], i, 0, False, None, None, False
            else:
                pb_ext = b["high"] if pb_ext is None else max(pb_ext, b["high"])
                if feats[i]["tipo"] == "alta_forte" and b["high"] - b["low"] > 1.2 * a[i]:
                    forte = True
                if cnt == 0 and b["low"] > p["low"]:
                    armado = True
                elif cnt >= 1 and ref is not None and b["high"] > ref:
                    armado = True
        ini = None
        if d and ext_i is not None:
            jan = bars[max(0, ext_i - 40) : ext_i + 1]
            ini = min(x["low"] for x in jan) if d == 1 else max(x["high"] for x in jan)
        out[i] = {"rotulo": rot, "cnt": cnt, "armado": armado, "pb_ext": pb_ext, "ext": ext, "ini": ini, "forte": forte}
    return out


def grade(feat: dict, d: int, rng: float, a: float) -> str:
    """Qualidade da barra de sinal (seção 3 do playbook)."""
    pos = feat["pos_fech"] if d == 1 else 1 - feat["pos_fech"]
    a_favor = feat["tipo"] in (("alta", "alta_forte") if d == 1 else ("baixa", "baixa_forte"))
    g = "A" if a_favor and pos >= 0.6 else "B" if pos >= 0.5 else "C"
    if rng > 1.5 * a:  # barra grande demais: stop longe, R ruim
        g = {"A": "B", "B": "C", "C": "C"}[g]
    return g


# ---------------------------------------------------------------- sinais
@dataclass
class Sinal:
    time: int
    idx: int
    setup: str
    dir: int
    entrada: float
    stop: float
    alvo1: float
    alvo2: float
    grau: str
    estado: str
    a_favor_ctx: bool | None = None
    resultado: dict = field(default_factory=dict)
    apertado: bool = False     # nasceu dentro de range apertado / barbwire (livro: "vence tudo", não operar)


def find_signals(bars, e, a, feats, estados, ai, legs, tick, ultimo_fechado, custo=0.0, legs_f=None) -> list[Sinal]:
    sinais: list[Sinal] = []
    gap_alta = gap_baixa = 0
    falha_topo = falha_fundo = None   # (índice, extremo) da última falha de rompimento
    romps: list[dict] = []            # rompimentos fortes aguardando teste (S9)
    sc = None                         # spike e canal em acompanhamento (S10)
    apertado = False
    for j in range(31, ultimo_fechado + 1):
        b = bars[j]
        if e[j] is None:
            continue
        rng = b["high"] - b["low"]
        prev_gap_alta, prev_gap_baixa = gap_alta, gap_baixa
        gap_alta = gap_alta + 1 if b["low"] > e[j] else 0
        gap_baixa = gap_baixa + 1 if b["high"] < e[j] else 0
        if estados[j] == "barbwire":
            continue

        def add(setup, d, stop, alvo2):
            entrada = b["high"] + tick if d == 1 else b["low"] - tick
            R = (entrada - stop) * d
            if R <= 0 or R > 3 * a[j]:
                return
            if R < 3 * custo:   # playbook seção 7: alvo (1R) menor que 3x o custo -> não opera
                return
            alvo1 = entrada + d * R
            if (alvo2 - entrada) * d < 1.5 * R:
                alvo2 = entrada + d * 2 * R
            nd = len(str(tick).split(".")[-1]) if tick < 1 else 0
            s_ = Sinal(b["time"], j, setup, d, round(entrada, nd), round(stop, nd),
                       round(alvo1, nd), round(alvo2, nd), grade(feats[j], d, rng, a[j]), estados[j])
            s_.apertado = apertado
            sinais.append(s_)

        # range apertado nas últimas 10 barras: amplitude < 2,5 ATR e barras muito sobrepostas
        ult10 = bars[j - 9 : j + 1]
        apertado = (max(x["high"] for x in ult10) - min(x["low"] for x in ult10) < 2.5 * a[j]
                    and sum(feats[k]["sobrep"] for k in range(j - 9, j + 1)) / 10 >= 0.55)

        # S9 (Trading Ranges caps. 3–5): teste do rompimento. Registra rompimentos fortes da
        # máx./mín. de 20 barras; se o preço volta ao nível em 2–15 barras e segura, entra a favor.
        hi20 = max(x["high"] for x in bars[j - 20 : j]); lo20 = min(x["low"] for x in bars[j - 20 : j])
        corpo_med = sum(abs(x["close"] - x["open"]) for x in bars[j - 10 : j]) / 10
        for rp in list(romps):
            rp["ext"] = max(rp["ext"], b["high"]) if rp["d"] == 1 else min(rp["ext"], b["low"])
            idade = j - rp["idx"]
            nv, dd = rp["nivel"], rp["d"]
            falhou = (b["close"] < nv - 0.3 * a[j]) if dd == 1 else (b["close"] > nv + 0.3 * a[j])
            if idade > 15 or falhou:
                romps.remove(rp); continue
            if idade < 2:
                continue
            toca = (b["low"] <= nv + 0.1 * a[j] and b["low"] >= nv - 0.5 * a[j]) if dd == 1 else \
                   (b["high"] >= nv - 0.1 * a[j] and b["high"] <= nv + 0.5 * a[j])
            segura = (b["close"] >= nv - 0.1 * a[j]) if dd == 1 else (b["close"] <= nv + 0.1 * a[j])
            if toca and segura and grade(feats[j], dd, rng, a[j]) != "C":
                stop9 = (min(b["low"], nv - 0.3 * a[j]) - tick) if dd == 1 else (max(b["high"], nv + 0.3 * a[j]) + tick)
                mm9 = (b["low"] + (rp["ext"] - rp["abre"])) if dd == 1 else (b["high"] - (rp["abre"] - rp["ext"]))
                add("S9-C" if dd == 1 else "S9-V", dd, stop9, mm9)
                romps.remove(rp)
        forte_rompe = abs(b["close"] - b["open"]) > corpo_med
        if b["close"] > hi20 and feats[j]["tipo"] == "alta_forte" and forte_rompe:
            romps.append({"d": 1, "nivel": hi20, "idx": j, "ext": b["high"], "abre": b["open"]})
        elif b["close"] < lo20 and feats[j]["tipo"] == "baixa_forte" and forte_rompe:
            romps.append({"d": -1, "nivel": lo20, "idx": j, "ext": b["low"], "abre": b["open"]})

        # S10 (Trends cap. 22): spike e canal. Depois do spike vem um canal; quando o canal quebra
        # (fecha do outro lado da EMA) e surge a 2ª entrada (topo mais baixo / fundo mais alto),
        # entra contra com alvo no INÍCIO do canal (o primeiro pullback depois do spike).
        if estados[j] == "spike" and (estados[j - 1] != "spike"):
            dsp = 1 if feats[j]["tipo"] == "alta_forte" else -1
            sc = {"d": dsp, "fim": j, "ext": b["high"] if dsp == 1 else b["low"], "ini_canal": None,
                  "canal": False, "quebra": None, "ref": None}
        elif sc and estados[j] == "spike":
            sc["fim"] = j
            sc["ext"] = max(sc["ext"], b["high"]) if sc["d"] == 1 else min(sc["ext"], b["low"])
        elif sc:
            ds_ = sc["d"]
            novo_ext = (b["high"] > sc["ext"]) if ds_ == 1 else (b["low"] < sc["ext"])
            if not sc["canal"]:
                # 1º pullback depois do spike: o extremo dele é o início do canal
                v = b["low"] if ds_ == 1 else b["high"]
                sc["ini_canal"] = v if sc["ini_canal"] is None else (min(sc["ini_canal"], v) if ds_ == 1 else max(sc["ini_canal"], v))
                if novo_ext and j - sc["fim"] >= 2:
                    sc["canal"] = True
            if novo_ext:
                sc["ext"] = b["high"] if ds_ == 1 else b["low"]
            if sc["canal"] and j - sc["fim"] >= 10:
                if sc["quebra"] is None:
                    if (b["close"] < e[j] - 0.3 * a[j]) if ds_ == 1 else (b["close"] > e[j] + 0.3 * a[j]):
                        sc["quebra"] = j; sc["ref"] = b["high"] if ds_ == 1 else b["low"]
                else:
                    sc["ref"] = max(sc["ref"], b["high"]) if ds_ == 1 else min(sc["ref"], b["low"])
                    p_ = bars[j - 1]
                    topo_menor = (b["high"] < sc["ref"] and b["high"] < p_["high"] + 0) if ds_ == 1 else (b["low"] > sc["ref"] and b["low"] > p_["low"])
                    if topo_menor and j - sc["quebra"] >= 2 and grade(feats[j], -ds_, rng, a[j]) == "A":
                        entrada10 = b["low"] - tick if ds_ == 1 else b["high"] + tick
                        stop10 = (sc["ref"] + tick) if ds_ == 1 else (sc["ref"] - tick)
                        alvo10 = sc["ini_canal"]
                        R10 = abs(entrada10 - stop10)
                        if alvo10 is not None and abs(entrada10 - alvo10) >= R10 and (entrada10 - alvo10) * ds_ > 0:
                            add("S10-V" if ds_ == 1 else "S10-C", -ds_, stop10, alvo10)
                        sc = None
            if sc and j - sc["fim"] > 150:
                sc = None

        lg = legs[j]
        # S1: pullback H1/H2 (alta) / L1/L2 (baixa) a favor do always-in.
        # Barra de sinal = barra de pullback (armado) depois de 0 ou 1 contagem.
        if ai[j] != 0 and lg["armado"] and lg["pb_ext"] is not None:
            d = ai[j]
            perto_ema = (lg["pb_ext"] <= e[j] + 0.5 * a[j]) if d == 1 else (lg["pb_ext"] >= e[j] - 0.5 * a[j])
            prox = lg["cnt"] + 1
            if prox == 1 and estados[j] == "canal_estreito":
                stop = (min(lg["pb_ext"], b["low"]) - tick) if d == 1 else (max(lg["pb_ext"], b["high"]) + tick)
                add("S1-H1" if d == 1 else "S1-L1", d, stop, lg["ext"])
            elif prox == 2 and perto_ema:
                stop = (min(lg["pb_ext"], b["low"]) - tick) if d == 1 else (max(lg["pb_ext"], b["high"]) + tick)
                add("S1-H2" if d == 1 else "S1-L2", d, stop, lg["ext"])
                # Versão fiel: o pullback precisa tocar a EMA, a barra de sinal precisa ser
                # de reversão a favor (grau A) e o stop fica na própria barra de sinal.
                toca = (lg["pb_ext"] <= e[j] + 0.1 * a[j]) if d == 1 else (lg["pb_ext"] >= e[j] - 0.1 * a[j])
                if toca and grade(feats[j], d, rng, a[j]) == "A":
                    stop_f = (b["low"] - tick) if d == 1 else (b["high"] + tick)
                    add("S1F-H2" if d == 1 else "S1F-L2", d, stop_f, lg["ext"])

        # S8: H2/L2 com a contagem FIEL ao livro, stop na barra de sinal e alvo de movimento medido.
        lf = legs_f[j] if legs_f else None
        if lf and ai[j] != 0 and lf["armado"] and lf["cnt"] == 1 and not lf["forte"] and lf["pb_ext"] is not None and lf["ini"] is not None:
            d = ai[j]
            raso = (lf["pb_ext"] >= e[j] - 1.0 * a[j]) if d == 1 else (lf["pb_ext"] <= e[j] + 1.0 * a[j])
            if raso and grade(feats[j], d, rng, a[j]) in ("A", "B"):
                entrada8 = b["high"] + tick if d == 1 else b["low"] - tick
                stop8 = (b["low"] - tick) if d == 1 else (b["high"] + tick)
                if abs(entrada8 - stop8) < 3 * custo:      # stop curto demais para o custo: usa o fundo do pullback
                    stop8 = (lf["pb_ext"] - tick) if d == 1 else (lf["pb_ext"] + tick)
                mm = lf["pb_ext"] + d * abs(lf["ext"] - lf["ini"])    # perna 2 = perna 1
                add("S8-H2" if d == 1 else "S8-L2", d, stop8, mm)

        # S5 (Trends cap. 19): primeiro pullback (H1/L1) quando a tendência mostra 4+ sinais de força.
        if ai[j] != 0 and lg["armado"] and lg["pb_ext"] is not None and lg["cnt"] == 0:
            d = ai[j]
            if forca_tendencia(bars, feats, e, j - 1, d) >= 4 and grade(feats[j], d, rng, a[j]) != "C":
                stop5 = (min(lg["pb_ext"], b["low"]) - tick) if d == 1 else (max(lg["pb_ext"], b["high"]) + tick)
                add("S5-H1" if d == 1 else "S5-L1", d, stop5, lg["ext"])

        # S7 (Trading Ranges cap. 21): em range, 2ª tentativa de reverter na borda (fundo/topo duplo)
        # com barra de reversão boa; alvo no meio do range (scalp com ganho >= risco).
        if j > JANELA_RANGE + 5 and estados[j] == "range" and estados[j - 5] == "range":
            jan = bars[j - JANELA_RANGE : j + 1]
            hi_r, lo_r = max(x["high"] for x in jan), min(x["low"] for x in jan)
            terco = (hi_r - lo_r) / 3
            if terco > 0:
                rec = bars[j - 10 : j]
                if b["low"] <= lo_r + terco and grade(feats[j], 1, rng, a[j]) == "A":
                    # houve outra mínima parecida (até 0,3 ATR) nas 10 barras anteriores, separada por um repique
                    if any(abs(x["low"] - b["low"]) <= 0.3 * a[j] for x in rec[:-2]):
                        stop7 = min(b["low"], lo_r) - tick
                        alvo7 = (hi_r + lo_r) / 2
                        if alvo7 - (b["high"] + tick) >= (b["high"] + tick) - stop7:
                            add("S7-C", 1, stop7, alvo7)
                if b["high"] >= hi_r - terco and grade(feats[j], -1, rng, a[j]) == "A":
                    if any(abs(x["high"] - b["high"]) <= 0.3 * a[j] for x in rec[:-2]):
                        stop7 = max(b["high"], hi_r) + tick
                        alvo7 = (hi_r + lo_r) / 2
                        if (b["low"] - tick) - alvo7 >= stop7 - (b["low"] - tick):
                            add("S7-V", -1, stop7, alvo7)

        # S2: primeiro toque na EMA depois de 20+ barras sem tocar.
        if ai[j] == 1 and prev_gap_alta >= 20 and b["low"] <= e[j]:
            add("S2-C", 1, b["low"] - tick, lg["ext"] or b["high"])
        if ai[j] == -1 and prev_gap_baixa >= 20 and b["high"] >= e[j]:
            add("S2-V", -1, b["high"] + tick, lg["ext"] or b["low"])

        # S4: falha de rompimento de range (rompe e fecha de volta para dentro, fraco).
        if j > JANELA_RANGE and estados[j - 1] == "range":
            jan = bars[j - JANELA_RANGE : j]
            hi, lo = max(x["high"] for x in jan), min(x["low"] for x in jan)
            if b["high"] > hi and b["close"] < hi and feats[j]["pos_fech"] <= 0.5:
                add("S4-V", -1, b["high"] + tick, lo)
                # 2ª entrada (Brooks): segunda falha no mesmo topo em até 15 barras
                if falha_topo and 2 <= j - falha_topo[0] <= 15:
                    add("S4F-V", -1, max(b["high"], falha_topo[1]) + tick, lo)
                falha_topo = (j, b["high"])
            if b["low"] < lo and b["close"] > lo and feats[j]["pos_fech"] >= 0.5:
                add("S4-C", 1, b["low"] - tick, hi)
                if falha_fundo and 2 <= j - falha_fundo[0] <= 15:
                    add("S4F-C", 1, min(b["low"], falha_fundo[1]) - tick, hi)
                falha_fundo = (j, b["low"])
    return sinais


# ---------------------------------------------------------------- simulação
GESTOES = {
    "parcial": "50% sai em 1R, resto no alvo 2 com stop no zero a zero",
    "swing2R": "posição inteira: alvo 2R, stop original",
    "scalp1R": "posição inteira: alvo 1R, stop original",
}


def simulate(s: Sinal, bars, custo: float, gestao: str = "parcial") -> dict:
    """Simula o trade. Entrada por ordem stop válida só na barra seguinte à barra de sinal.
    gestao: ver GESTOES. Barra que toca stop e alvo conta como stop."""
    n = len(bars)
    k = s.idx + 1
    if k >= n:
        return {"status": "pendente"}
    d, R = s.dir, (s.entrada - s.stop) * s.dir
    if gestao == "brooks":   # livro, cap. 30–31: ½ em 2R, ¼ em 3R, ¼ com stop móvel; zero a zero após 1R
        return _simulate_multi(s, bars, custo, [(0.5, s.entrada + d * 2 * R), (0.25, s.entrada + d * 3 * R), (0.25, None)], be_em_R=1.0, trail=True)
    if gestao == "mm":       # posição inteira até o movimento medido; zero a zero na metade do caminho
        dist = (s.alvo2 - s.entrada) * d / R
        return _simulate_multi(s, bars, custo, [(1.0, s.alvo2)], be_em_R=max(1.0, dist / 2), trail=False)
    if gestao != "parcial":
        return _simulate_simples(s, bars, custo, 2.0 if gestao == "swing2R" else 1.0)
    eb = bars[k]
    acionou = eb["high"] >= s.entrada if d == 1 else eb["low"] <= s.entrada
    if not acionou:
        # a barra de entrada é a última (ainda em formação): a ordem continua válida
        return {"status": "aguardando" if k == n - 1 else "nao_acionado"}
    custo_R = custo / R
    parte_a = parte_b = None
    stop_b = s.stop
    fim = min(n - 1, k + MAX_BARRAS_TRADE)
    i = k
    resolvido = False
    for i in range(k, fim + 1):
        b = bars[i]
        hit_stop_b = (b["low"] <= stop_b) if d == 1 else (b["high"] >= stop_b)
        hit_a1 = (b["high"] >= s.alvo1) if d == 1 else (b["low"] <= s.alvo1)
        hit_a2 = (b["high"] >= s.alvo2) if d == 1 else (b["low"] <= s.alvo2)
        if parte_a is None:
            if hit_stop_b and not (AMBIGUO == "alvo" and hit_a1):  # ambíguo: ver AMBIGUO
                parte_a = parte_b = -1.0
                resolvido = True
                break
            if hit_a1:
                parte_a = 1.0
                stop_b = s.entrada       # breakeven para o runner
                if hit_a2:
                    parte_b = (s.alvo2 - s.entrada) * d / R
                    resolvido = True
                    break
            continue
        if hit_stop_b:
            parte_b = 0.0
            resolvido = True
            break
        if hit_a2:
            parte_b = (s.alvo2 - s.entrada) * d / R
            resolvido = True
            break
    if not resolvido:
        if fim == n - 1 and fim - k < MAX_BARRAS_TRADE:
            # ainda não acabou (dados terminam antes do tempo máximo)
            return {"status": "em_andamento", "parcial_1R": parte_a == 1.0}
        saida = (bars[fim]["close"] - s.entrada) * d / R
        if parte_a is None:
            parte_a = parte_b = saida
        elif parte_b is None:
            parte_b = saida
    r = 0.5 * parte_a + 0.5 * parte_b - custo_R
    return {"status": "fechado", "r": round(r, 3), "acerto_1R": parte_a == 1.0,
            "barras": i - k + 1, "custo_R": round(custo_R, 3)}


def _simulate_multi(s: Sinal, bars, custo: float, alvos, be_em_R: float, trail: bool, max_barras: int = 100) -> dict:
    """Gestão com saídas parciais. alvos = [(fração, preço ou None = parte com stop móvel)].
    Stop vai ao zero a zero quando o preço anda be_em_R a favor. Com trail, depois de 3R a
    parte restante segue com stop abaixo (acima) da mínima (máxima) das últimas 3 barras.
    Barra que toca stop e alvo conta como stop."""
    n, k, d = len(bars), s.idx + 1, s.dir
    R = abs(s.entrada - s.stop)
    eb = bars[k]
    if not (eb["high"] >= s.entrada if d == 1 else eb["low"] <= s.entrada):
        return {"status": "aguardando" if k == n - 1 else "nao_acionado"}
    abertos = list(alvos)
    stop = s.stop
    real = 0.0
    fim = min(n - 1, k + max_barras)
    i = k
    for i in range(k, fim + 1):
        b = bars[i]
        if (b["low"] <= stop) if d == 1 else (b["high"] >= stop):
            sai = stop if i == k else min(b["open"], stop) if d == 1 else max(b["open"], stop)      # com gap, sai na abertura
            real += sum(f for f, _ in abertos) * (sai - s.entrada) * d / R
            abertos = []
            break
        resto = []
        for f, px in abertos:
            if px is not None and ((b["high"] >= px) if d == 1 else (b["low"] <= px)):
                real += f * (px - s.entrada) * d / R
            else:
                resto.append((f, px))
        abertos = resto
        if not abertos:
            break
        fav = ((b["high"] - s.entrada) if d == 1 else (s.entrada - b["low"])) / R
        if fav >= be_em_R:
            stop = max(stop, s.entrada) if d == 1 else min(stop, s.entrada)
        if trail and fav >= 3 and i >= 2:
            ref = min(x["low"] for x in bars[i - 2 : i + 1]) if d == 1 else max(x["high"] for x in bars[i - 2 : i + 1])
            stop = max(stop, ref) if d == 1 else min(stop, ref)
    if abertos:
        if fim == n - 1 and fim - k < max_barras:
            return {"status": "em_andamento", "parcial_1R": False}
        real += sum(f for f, _ in abertos) * (bars[fim]["close"] - s.entrada) * d / R
    r = real - custo / R
    return {"status": "fechado", "r": round(r, 3), "acerto_1R": r > 0, "barras": i - k + 1, "custo_R": round(custo / R, 3)}


def _simulate_simples(s: Sinal, bars, custo: float, mult: float) -> dict:
    n, k, d = len(bars), s.idx + 1, s.dir
    R = (s.entrada - s.stop) * d
    eb = bars[k]
    if not (eb["high"] >= s.entrada if d == 1 else eb["low"] <= s.entrada):
        return {"status": "aguardando" if k == n - 1 else "nao_acionado"}
    alvo = s.entrada + d * mult * R
    fim = min(n - 1, k + MAX_BARRAS_TRADE)
    for i in range(k, fim + 1):
        b = bars[i]
        hit_alvo = (b["high"] >= alvo) if d == 1 else (b["low"] <= alvo)
        if ((b["low"] <= s.stop) if d == 1 else (b["high"] >= s.stop)) and not (AMBIGUO == "alvo" and hit_alvo):
            r = -1.0 if i == k else min(-1.0, (b["open"] - s.entrada) * d / R)      # com gap, sai na abertura
            break
        if hit_alvo:
            r = mult
            break
    else:
        if fim == n - 1 and fim - k < MAX_BARRAS_TRADE:
            return {"status": "em_andamento", "parcial_1R": False}
        r = (bars[fim]["close"] - s.entrada) * d / R
    return {"status": "fechado", "r": round(r - custo / R, 3), "acerto_1R": r > 0,
            "barras": i - k + 1, "custo_R": round(custo / R, 3)}


def stats(sinais: list[Sinal]) -> dict:
    out = {}
    grupos: dict[str, list[Sinal]] = {}
    for s in sinais:
        grupos.setdefault(s.setup, []).append(s)
    for nome, ss in grupos.items():
        fech = [s for s in ss if s.resultado.get("status") == "fechado"]
        rs = [s.resultado["r"] for s in fech]
        ganhos = sum(r for r in rs if r > 0)
        perdas = -sum(r for r in rs if r < 0)
        seq = pior = 0
        for r in rs:
            seq = seq + 1 if r < 0 else 0
            pior = max(pior, seq)

        def exp(lst):
            lst = [s.resultado["r"] for s in lst if s.resultado.get("status") == "fechado"]
            return round(sum(lst) / len(lst), 3) if lst else None

        out[nome] = {
            "nome": SETUP_NOMES.get(nome, nome),
            "sinais": len(ss),
            "trades": len(fech),
            "acerto_1R": round(sum(1 for s in fech if s.resultado["acerto_1R"]) / len(fech), 3) if fech else None,
            "expectativa_R": round(sum(rs) / len(rs), 3) if rs else None,
            "soma_R": round(sum(rs), 2),
            "profit_factor": round(ganhos / perdas, 2) if perdas else None,
            "pior_sequencia": pior,
            "exp_a_favor_ctx": exp([s for s in ss if s.a_favor_ctx]),
            "exp_contra_ctx": exp([s for s in ss if s.a_favor_ctx is False]),
            "exp_grau_A": exp([s for s in ss if s.grau == "A"]),
        }
    return out


# ---------------------------------------------------------------- regiões e volatilidade
def zonas_sr(bars: list[dict], a: list[float], janela: int = 400, lado: int = 3, max_por_lado: int = 3) -> list[dict]:
    """Zonas de suporte/resistência a partir de topos e fundos (pivôs) já confirmados.

    Pivô = máxima (ou mínima) maior (menor) que as `lado` barras de cada lado.
    Pivôs próximos (até 0,5 ATR) viram uma zona; mais toques = zona mais relevante.
    Só usa barras fechadas; uma zona é referência de preço, não previsão."""
    n = len(bars)
    if n < 50:
        return []
    ini = max(lado, n - janela)
    atr_ref = a[-2] if n > 1 else a[-1]
    piv = []
    for i in range(ini, n - 1 - lado):
        h, l = bars[i]["high"], bars[i]["low"]
        viz = bars[i - lado : i] + bars[i + 1 : i + 1 + lado]
        if all(h >= x["high"] for x in viz):
            piv.append((h, bars[i]["time"]))
        if all(l <= x["low"] for x in viz):
            piv.append((l, bars[i]["time"]))
    piv.sort()
    grupos: list[list[tuple]] = []
    for p in piv:
        # compara com o INÍCIO do grupo (não com o último) para a zona não ir "emendando"
        if grupos and p[0] - grupos[-1][0][0] <= 0.6 * atr_ref:
            grupos[-1].append(p)
        else:
            grupos.append([p])
    preco = bars[-1]["close"]
    zonas = []
    for g in grupos:
        precos = [x[0] for x in g]
        de, ate = min(precos), max(precos)
        if ate - de < 0.25 * atr_ref:      # zona mínima visível
            meio = (de + ate) / 2
            de, ate = meio - 0.125 * atr_ref, meio + 0.125 * atr_ref
        tipo = "resistencia" if de > preco else "suporte" if ate < preco else "no_preco"
        zonas.append({"de": de, "ate": ate, "toques": len(g), "tipo": tipo,
                      "desde": min(x[1] for x in g), "ultimo": max(x[1] for x in g)})
    # as zonas testadas (2+ toques) MAIS PRÓXIMAS do preço: é a estrutura que importa agora
    def rank(z):
        return min(abs(z["de"] - preco), abs(z["ate"] - preco))
    acima = sorted([z for z in zonas if z["tipo"] == "resistencia" and z["toques"] >= 2], key=rank)[:max_por_lado]
    abaixo = sorted([z for z in zonas if z["tipo"] == "suporte" and z["toques"] >= 2], key=rank)[:max_por_lado]
    no_preco = [z for z in zonas if z["tipo"] == "no_preco" and z["toques"] >= 2][:1]
    # sem zona testada de um lado (preço em extremo): mostra o extremo recente como referência
    jan = bars[ini:-1]
    if not acima:
        hi = max(x["high"] for x in jan)
        acima = [{"de": hi - 0.25 * atr_ref, "ate": hi, "toques": 1, "tipo": "resistencia", "extremo": True,
                  "desde": jan[0]["time"], "ultimo": max(x["time"] for x in jan if x["high"] == hi)}]
    if not abaixo:
        lo = min(x["low"] for x in jan)
        abaixo = [{"de": lo, "ate": lo + 0.25 * atr_ref, "toques": 1, "tipo": "suporte", "extremo": True,
                   "desde": jan[0]["time"], "ultimo": max(x["time"] for x in jan if x["low"] == lo)}]
    return acima + abaixo + no_preco


def estrutura(bars, feats, estados, legs, janela: int = 400, lado: int = 3) -> dict:
    """Marcações de estrutura no estilo Brooks (só barras fechadas):
    - zigzag: topos/fundos alternados, classificados vs o anterior do mesmo tipo
      (topo mais alto/mais baixo, fundo mais alto/mais baixo);
    - contagem: rótulos H1/H2/L1/L2 da contagem de pernas;
    - rompimentos: início de cada spike (3 barras fortes seguidas);
    - bandeiras: pausa de 3 a 15 barras depois de um spike que devolve menos de 50%
      e rompe a favor."""
    n = len(bars)
    ult = n - 1                      # última barra pode estar em formação
    ini = max(lado, n - janela)
    # --- zigue-zague
    piv = []
    for i in range(ini, ult - lado):
        viz = bars[i - lado : i] + bars[i + 1 : i + 1 + lado]
        if all(bars[i]["high"] >= x["high"] for x in viz):
            piv.append(("T", i, bars[i]["high"]))
        if all(bars[i]["low"] <= x["low"] for x in viz):
            piv.append(("F", i, bars[i]["low"]))
    zz = []
    for p in piv:
        if zz and zz[-1][0] == p[0]:   # dois topos (ou fundos) seguidos: fica o mais extremo
            if (p[0] == "T" and p[2] > zz[-1][2]) or (p[0] == "F" and p[2] < zz[-1][2]):
                zz[-1] = p
        elif zz and zz[-1][1] == p[1]:
            continue
        else:
            zz.append(p)
    zig, ant = [], {"T": None, "F": None}
    for tipo, i, preco in zz:
        a = ant[tipo]
        cls = None if a is None else ("mais_alto" if preco > a else "mais_baixo")
        ant[tipo] = preco
        zig.append({"time": bars[i]["time"], "preco": preco, "tipo": "topo" if tipo == "T" else "fundo", "classe": cls})
    # --- contagem H/L
    contagem = [{"time": bars[i]["time"], "txt": legs[i]["rotulo"], "dir": 1 if legs[i]["rotulo"][0] == "H" else -1,
                 "preco": bars[i]["low"] if legs[i]["rotulo"][0] == "H" else bars[i]["high"]}
                for i in range(ini, ult) if legs[i]["rotulo"] and legs[i]["rotulo"][1] in "12"]
    # --- rompimentos e bandeiras
    romp, band = [], []
    i = ini
    while i < ult:
        if estados[i] == "spike" and (i == 0 or estados[i - 1] != "spike"):
            s0 = i - 2
            e = i
            while e + 1 < ult and estados[e + 1] == "spike":
                e += 1
            d = 1 if feats[i]["tipo"] == "alta_forte" else -1
            romp.append({"time": bars[s0]["time"], "dir": d,
                         "preco": bars[s0]["low"] if d == 1 else bars[s0]["high"]})
            hi = max(b["high"] for b in bars[s0 : e + 1])
            lo = min(b["low"] for b in bars[s0 : e + 1])
            meio = (hi + lo) / 2
            j = e + 1
            while j < ult:
                b = bars[j]
                if (d == 1 and b["high"] > hi) or (d == -1 and b["low"] < lo):
                    if 3 <= j - (e + 1) <= 15:
                        seg = bars[e + 1 : j]
                        band.append({"t0": seg[0]["time"], "t1": seg[-1]["time"], "dir": d,
                                     "hi": max(x["high"] for x in seg), "lo": min(x["low"] for x in seg)})
                    break
                if (d == 1 and b["low"] < meio) or (d == -1 and b["high"] > meio) or j - (e + 1) > 15:
                    break
                j += 1
            i = e + 1
            continue
        i += 1
    return {"zigzag": zig, "contagem": contagem, "rompimentos": romp, "bandeiras": band}


def volatilidade(bars: list[dict], n: int = 300) -> float:
    """Desvio padrão da variação fechamento-a-fechamento por barra (para o cone de faixa provável)."""
    cs = [b["close"] for b in bars[-n:]]
    d = [y - x for x, y in zip(cs, cs[1:])]
    if len(d) < 20:
        return 0.0
    m = sum(d) / len(d)
    return (sum((x - m) ** 2 for x in d) / (len(d) - 1)) ** 0.5


# ---------------------------------------------------------------- orquestração
def ctx_always_in(ctx_bars: list[dict], ctx_sec: int) -> tuple[list[int], list[int]]:
    """Always-in do tempo maior com o horário de FECHAMENTO de cada barra."""
    if len(ctx_bars) < 40:
        return [], []
    ce = ema([b["close"] for b in ctx_bars])
    ca = atr(ctx_bars)
    cf = [bar_features(b, ctx_bars[i - 1] if i else None) for i, b in enumerate(ctx_bars)]
    est, dirs = market_state(ctx_bars, ce, ca, cf)
    return [b["time"] + ctx_sec for b in ctx_bars], always_in(est, dirs)


def analyze(bars: list[dict], sec: int, digits: int, custo: float = 0.0,
            ctx: tuple[list[int], list[int]] | None = None, detalhe: bool = True,
            gestao: str = "parcial") -> dict:
    n = len(bars)
    tick = 10 ** -digits
    closes = [b["close"] for b in bars]
    e = ema(closes, 20)
    a = atr(bars)
    feats = [bar_features(b, bars[i - 1] if i else None) for i, b in enumerate(bars)]
    estados, dirs = market_state(bars, e, a, feats)
    ai = always_in(estados, dirs)
    legs = leg_counts(bars, ai)

    # a última barra pode estar em formação: só sinais até a penúltima
    legs_f = leg_counts_fiel(bars, ai, a, feats)
    sinais = find_signals(bars, e, a, feats, estados, ai, legs, tick, n - 2, custo, legs_f)

    if ctx and ctx[0]:
        fechs, cai = ctx
        p = 0
        for s in sinais:
            t_fech = s.time + sec
            while p + 1 < len(fechs) and fechs[p + 1] <= t_fech:
                p += 1
            if fechs[p] <= t_fech:
                s.a_favor_ctx = cai[p] == s.dir
    for s in sinais:
        s.resultado = simulate(s, bars, custo, gestao)

    ctx_atual = None
    if ctx and ctx[0]:
        ctx_atual = ctx[1][-2] if len(ctx[1]) > 1 else ctx[1][-1]  # última barra de contexto fechada

    out = {
        "resumo": {
            "estado": estados[-2] if n > 1 else "indefinido",
            "always_in": ai[-2] if n > 1 else 0,
            "always_in_ctx": ctx_atual,
            "atr": a[-2] if n > 1 else None,
            "custo": custo,
        },
        "stats": stats(sinais),
        "sinais": [{k: v for k, v in asdict(s).items() if k != "idx"} for s in sinais],
    }
    if detalhe:
        out["zonas"] = zonas_sr(bars, a)
        out["estrutura"] = estrutura(bars, feats, estados, legs)
        out["resumo"]["vol_barra"] = volatilidade(bars[:-1])
        out["ema20"] =[{"time": b["time"], "value": v} for b, v in zip(bars, e) if v is not None]
        out["barras"] = [{"time": b["time"], **f, "estado": est, "ai": x, "leg": lg["rotulo"]}
                         for b, f, est, x, lg in zip(bars, feats, estados, ai, legs)]
    return out
