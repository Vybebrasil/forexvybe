"""Padrões de reversão: figuras (ombro-cabeça-ombro, topo/fundo duplo) e candles. Só usa barras fechadas.

Mesmas regras em mt5/BrooksZonaToque.mq5. Tudo é causal: cada padrão só existe a partir da barra `conf`,
quando já dava para vê-lo. Distâncias em ATR(14).

FIGURAS, sobre viradas de PD_VIRADA ATR, sempre depois de uma alta (topos) ou de uma queda (fundos):
  Topo duplo             2 topos a até PD_IGUAL ATR um do outro
  Ombro-cabeça-ombro     3 topos: o do meio passa dos outros dois por PD_CABECA ATR ou mais; ombros e fundos
                         do pescoço a até PD_OMBRO ATR entre si
  (fundo duplo e OCO invertido são o espelho)
  estado: formando -> confirmado (fechou além do pescoço) -> alvo (andou a altura da figura) ou falhou (voltou
  além do último topo/fundo). Se fechar além dele antes de romper, ou não romper no tempo que levou para se formar, some.
CANDLES, só quando a figura marca a mínima/máxima das últimas PD_CTX barras.
"""
import json
from functools import lru_cache
from pathlib import Path

PD_JANELA, PD_VIRADA, PD_IGUAL, PD_OMBRO, PD_CABECA, PD_CTX = 1000, 2.0, 0.5, 1.0, 0.5, 10
NOMES = {"duplo": {-1: "Topo duplo", 1: "Fundo duplo"}, "oco": {-1: "Ombro-cabeça-ombro", 1: "OCO invertido"},
         "pavio": {-1: "Estrela cadente", 1: "Martelo"}, "engolfo": {-1: "Engolfo de baixa", 1: "Engolfo de alta"},
         "estrela": {-1: "Estrela da noite", 1: "Estrela da manhã"}}
DADOS = Path(__file__).resolve().parent.parent / "dados"


def viradas(bars, at, ini=0):
    """[(i, preço, 1 topo | -1 fundo, barra em que a virada ficou confirmada)]"""
    out, d, hi, lo = [], 0, ini, ini
    for k in range(ini + 1, len(bars)):
        h, l, lim = bars[k]["high"], bars[k]["low"], PD_VIRADA * at[k]
        if d >= 0 and h > bars[hi]["high"]:
            hi = k
            if d:
                continue
        if d <= 0 and l < bars[lo]["low"]:
            lo = k
            if d:
                continue
        if d >= 0 and hi < k and bars[hi]["high"] - l >= lim:
            out.append((hi, bars[hi]["high"], 1, k))
            d, lo = -1, min(range(hi + 1, k + 1), key=lambda j: bars[j]["low"])
        elif d <= 0 and lo < k and h - bars[lo]["low"] >= lim:
            out.append((lo, bars[lo]["low"], -1, k))
            d, hi = 1, max(range(lo + 1, k + 1), key=lambda j: bars[j]["high"])
    return out


def figuras(bars, at, ini=0):
    """Figuras em ordem de aparição. dir = para onde apontam (-1 baixa, 1 alta)."""
    pv, out, fim = viradas(bars, at, ini), [], len(bars) - 1
    for n in range(3, len(pv)):
        i, p, t, k0 = pv[n]
        a = at[i]
        if a <= 0:
            continue
        s = t                                        # s=1: topos (padrão de baixa); s=-1: fundos, tudo espelhado
        tipo = None
        if abs(p - pv[n - 2][1]) <= PD_IGUAL * a and (pv[n - 1][1] - pv[n - 3][1]) * s > 0:
            tipo, pts = "duplo", pv[n - 2 : n + 1]
            pesc = lambda k, v=pv[n - 1][1]: v
            topo = pts[0] if (pts[0][1] - p) * s > 0 else pts[2]
        elif n >= 5:
            om, v1, ca, v2 = pv[n - 4], pv[n - 3], pv[n - 2], pv[n - 1]
            if (min((ca[1] - om[1]) * s, (ca[1] - p) * s) >= PD_CABECA * a and abs(om[1] - p) <= PD_OMBRO * a
                    and abs(v1[1] - v2[1]) <= PD_OMBRO * a and (min(v1[1] * s, v2[1] * s) - pv[n - 5][1] * s) > 0):
                tipo, pts, topo = "oco", pv[n - 4 : n + 1], ca
                pesc = lambda k, v1=v1, m=(v2[1] - v1[1]) / (v2[0] - v1[0]): v1[1] + m * (k - v1[0])
        if not tipo:
            continue
        alt = (topo[1] - pesc(topo[0])) * s
        f = {"tipo": tipo, "dir": -s, "pts": pts, "i0": pts[0][0], "i1": i, "altura": alt, "stop": p if tipo == "oco" else topo[1],
             "estado": "formando", "conf": None, "fim": None, "visto": k0, "alvo": None}
        for k in range(k0, min(fim, i + max(20, i - pts[0][0])) + 1):
            c = bars[k]["close"]
            if (c - f["stop"]) * s > 0:
                f["estado"] = "anulada"
                break
            if (pesc(k) - c) * s > 0:
                f.update(estado="confirmado", conf=k, alvo=pesc(k) - s * alt)
                break
        else:
            if fim > i + max(20, i - pts[0][0]):
                f["estado"] = "anulada"
        if f["conf"] is not None:
            for k in range(f["conf"] + 1, fim + 1):
                contra, favor = (bars[k]["high"], bars[k]["low"]) if s == 1 else (bars[k]["low"], bars[k]["high"])
                if (contra - f["stop"]) * s > 0 or (f["alvo"] - favor) * s >= 0:
                    f.update(estado="falhou" if (contra - f["stop"]) * s > 0 else "alvo", fim=k)
                    break
        u = f["conf"] if f["conf"] is not None else fim
        f["pescoco"] = [(pts[1][0], pesc(pts[1][0])), (u, pesc(u))]
        if f["estado"] != "anulada":
            out.append(f)
    return out


def candles(bars, at, ini=0):
    out = []
    for j in range(max(ini, PD_CTX), len(bars)):
        a = at[j]
        o, h, l, c = (bars[j][x] for x in ("open", "high", "low", "close"))
        o1, c1, o2, c2 = bars[j - 1]["open"], bars[j - 1]["close"], bars[j - 2]["open"], bars[j - 2]["close"]
        if a <= 0 or h <= l:
            continue
        jan = bars[j - PD_CTX + 1 : j + 1]
        for d in (1, -1):
            ext = min(b["low"] for b in jan) if d == 1 else max(b["high"] for b in jan)
            e = lambda b: (b["low"] if d == 1 else b["high"]) == ext
            corpo, c1p, c2p = (c - o) * d, (c1 - o1) * d, (c2 - o2) * d
            pav = (min(o, c) - l) if d == 1 else (h - max(o, c))          # pavio do lado da virada
            tipo, barras = None, 1
            if c2p <= -0.6 * a and abs(c1p) <= -0.3 * c2p and corpo > 0 and (c - (o2 + c2) / 2) * d >= 0 and any(map(e, jan[-3:])):
                tipo, barras = "estrela", 3
            elif c1p < 0 and corpo >= 0.6 * a and corpo > -c1p and (c - o1) * d >= 0 and (o - c1) * d <= 0.05 * a and any(map(e, jan[-2:])):
                tipo, barras = "engolfo", 2
            elif h - l >= 0.8 * a and pav >= 0.6 * (h - l) and pav >= 2 * abs(corpo) and e(bars[j]):
                tipo = "pavio"
            if tipo:
                out.append({"tipo": tipo, "dir": d, "i": j, "barras": barras, "extremo": ext})
                break
    return out


@lru_cache
def _pesquisa(tf, _mtime):
    d = json.loads((DADOS / f"pesquisa_padroes_{tf.lower()}.json").read_text("utf-8"))
    return {l["familia"]: {"exp": l["exp"], "n": l["n"], "acerto": l["acerto"]} for l in d["resumo"]}


def pesquisa(tf):
    """Resultado histórico de cada padrão neste tempo (scripts/pesquisa_padroes.py), se já foi medido."""
    try:
        return _pesquisa(tf, (DADOS / f"pesquisa_padroes_{tf.lower()}.json").stat().st_mtime)
    except (OSError, ValueError, KeyError):
        return {}


@lru_cache
def _marcas():
    """Letras do gráfico (scripts/mede_marcas.py) e estudos: Smart Money, Elliott, divergência (scripts/mede_estudos.py)."""
    out = {}
    for nome in ("marcas_medidas.json", "estudos_medidos.json"):
        p = Path(__file__).resolve().parent / nome
        for tf, v in (json.loads(p.read_text("utf-8")) if p.exists() else {}).items():
            out.setdefault(tf, {}).update(v)
    return out


def marcas(tf):
    """O mesmo para H1/H2/L1/L2 e rompimentos (scripts/mede_marcas.py)."""
    try:
        return _marcas().get(tf, {})
    except (OSError, ValueError):
        return {}


def para_grafico(bars, at, tf, max_fig=3, max_candles=5, recente=150):
    """O que aparece na tela: poucos e recentes. A barra em formação só serve para derrubar uma figura na hora."""
    viva = bars[-1]
    bars, at = bars[:-1], at[:-1]
    n = len(bars)
    if n < 60:
        return None
    ini, T = max(0, n - PD_JANELA), lambda i: bars[i]["time"]
    fs = []
    for f in reversed(figuras(bars, at, ini)):
        if n - 1 - (f["fim"] or f["conf"] or f["i1"]) > recente or len(fs) >= max_fig:
            continue
        if any(f["tipo"] == g["tipo"] and f["dir"] == g["dir"] and f["i1"] >= g["i0"] for g in fs):
            continue                                                       # topo triplo: fica só a leitura mais nova
        s = -f["dir"]
        if f["estado"] in ("formando", "confirmado"):
            if ((viva["high"] if s == 1 else viva["low"]) - f["stop"]) * s > 0:
                f["estado"] = "falhou"
        fs.append(f)
    cs = [c for c in candles(bars, at, ini) if n - 1 - c["i"] <= recente][-max_candles:]
    return {"figuras": [{"tipo": f["tipo"], "nome": NOMES[f["tipo"]][f["dir"]], "dir": f["dir"], "estado": f["estado"],
                         "pontos": [{"time": T(p[0]), "preco": p[1]} for p in f["pts"]],
                         "pescoco": [{"time": T(i), "preco": v} for i, v in f["pescoco"]],
                         "alvo": f["alvo"], "stop": f["stop"], "fim": T(f["fim"]) if f["fim"] else None} for f in fs],
            "candles": [{"tipo": c["tipo"], "nome": NOMES[c["tipo"]][c["dir"]], "dir": c["dir"], "time": T(c["i"]),
                         "preco": c["extremo"], "ha": n - 1 - c["i"]} for c in cs],
            "pesquisa": {**pesquisa(tf), **marcas(tf)}}
