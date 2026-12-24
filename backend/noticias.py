"""Página Notícias: o que vem, o que costuma causar e quanto cada notícia mexeu de verdade em cada par.

A medida usa o calendário de 2 anos que o indicador do MT5 escreve (com o resultado de cada notícia) e as velas de 15
minutos da corretora. Sem esse arquivo, mostra só o movimento normal do par naquele horário, e diz isso.
"""
from __future__ import annotations

import statistics
import threading
import time
from array import array
from bisect import bisect_left

from . import calendario, moedas as M

PARES = {"USD": ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "AUDUSD", "USDCAD"], "EUR": ["EURUSD", "EURGBP", "EURJPY"], "GBP": ["GBPUSD", "EURGBP", "GBPJPY"],
         "JPY": ["USDJPY", "EURJPY", "GBPJPY"], "CHF": ["USDCHF", "EURCHF"], "CAD": ["USDCAD", "CADJPY", "EURCAD"], "AUD": ["AUDUSD", "AUDJPY", "AUDNZD"],
         "NZD": ["NZDUSD", "AUDNZD", "NZDJPY"], "CNY": ["AUDUSD", "NZDUSD"]}
MINIMO = 6           # menos casos que isso não dá para dizer nada
_velas: dict = {}
_lock = threading.Lock()


def lado(symbol: str, moeda: str) -> int:
    """+1 se a moeda subir faz o par subir. Ouro e prata caem quando o dólar sobe."""
    if moeda == "CNY":
        return 1
    return 1 if symbol[:3] == moeda else -1


def agenda(feed, agora: float | None = None) -> dict:
    agora = agora or time.time()
    mt5 = M._do_mt5(feed)
    ev, vistos = [], set()
    for e in mt5 or calendario.eventos()["eventos"]:
        if e["moeda"] not in PARES or not (agora - 86400 < e["time"] < agora + 8 * 86400) or e.get("dia_todo") or e["impacto"] < 1:
            continue
        cod = e.get("codigo") or e["titulo"]
        ch = (e["moeda"], e["time"], cod)
        if ch in vistos:
            continue
        vistos.add(ch)
        ev.append({"id": f'{e["moeda"]}|{e["time"]}|{cod}', "codigo": cod, "time": e["time"], "moeda": e["moeda"], "impacto": e["impacto"], "original": e["titulo"],
                   "previsao": e["previsao"], "anterior": e["anterior"], "saiu": e.get("saiu", ""), "sentido": e.get("sentido", 0),
                   "pares": PARES[e["moeda"]], **M._explica(cod, e["moeda"], e["titulo"] if mt5 else "")})
    ev.sort(key=lambda e: (e["time"], -e["impacto"]))
    return {"eventos": ev, "medido": bool(mt5), "erro": None if ev else "Calendário indisponível agora."}


def _serie(feed, s: str):
    """Velas de M15 de 2 anos, em vetores (ocupam pouco). Guarda por 6 horas."""
    with _lock:
        t, v = _velas.get(s, (0, None))
        if v and time.time() - t < 6 * 3600:
            return v
        b = feed.candles(s, "M15", 50000, mostrar=False)
        if len(b) < 2000:
            return None
        v = {"t": array("q", (x["time"] for x in b)), **{k: array("d", (x[c] for x in b)) for k, c in (("o", "open"), ("h", "high"), ("l", "low"), ("c", "close"))}}
        _velas[s] = (time.time(), v)
        return v


def _andou(v, t: int, barras: int):
    """(quanto foi e voltou no período, quanto terminou andando) a partir da vela que contém t."""
    i = bisect_left(v["t"], t - t % 900)
    if i + barras > len(v["t"]) or v["t"][i] != t - t % 900 or v["t"][i + barras - 1] - v["t"][i] != (barras - 1) * 900:
        return None
    o = v["o"][i]
    return max(max(v["h"][i:i + barras]) - o, o - min(v["l"][i:i + barras])), v["c"][i + barras - 1] - o


def efeito(feed, moeda: str, codigo: str, symbol: str, quando: int) -> dict:
    v = _serie(feed, symbol)
    if not v:
        return {"symbol": symbol, "n": 0}
    pip = 0.1 if symbol.startswith("XAU") else 0.01 if feed.digits(symbol) <= 3 else 0.0001
    d, fora = lado(symbol, moeda), set()
    todas = M._do_mt5(feed) or []
    # o normal: mesmo horário, nos últimos 120 dias úteis, tirando os dias em que houve notícia forte na hora
    fortes = {e["time"] // 3600 for e in todas if e["impacto"] >= 3 and e["moeda"] in (symbol[:3], symbol[3:6], "USD")}
    norm = []
    for k in range(1, 170):
        t = quando - k * 86400
        if t // 3600 in fortes or t > time.time() - 3600:
            continue
        a15, a60 = _andou(v, t, 1), _andou(v, t, 4)
        if a15 and a60:
            norm.append((a15[0], a60[0]))
    normal = [statistics.median(x[i] for x in norm) / pip for i in (0, 1)] if len(norm) >= 20 else [None, None]
    casos = []
    for e in sorted(todas, key=lambda e: -e["time"]):
        if e["moeda"] != moeda or e.get("codigo") != codigo or e["time"] > time.time() - 3600 or e["time"] in fora or e.get("dia_todo"):
            continue
        fora.add(e["time"])
        a15, a60 = _andou(v, e["time"], 1), _andou(v, e["time"], 4)
        if a15 and a60:
            casos.append({"time": e["time"], "previsao": e["previsao"], "saiu": e["saiu"], "sentido": e["sentido"], "m15": a15[0] / pip, "h1": a60[0] / pip, "foi": a60[1] / pip})
    out = {"symbol": symbol, "pip": pip, "lado": d, "n": len(casos), "normal15": normal[0], "normal60": normal[1], "ultimos": casos[:6]}
    if len(casos) >= MINIMO:
        m15, h1 = sorted(c["m15"] for c in casos), sorted(c["h1"] for c in casos)
        surp = [c for c in casos if c["sentido"] and c["foi"]]
        out |= {"m15": statistics.median(m15), "h1": statistics.median(h1), "h1_alto": h1[min(len(h1) - 1, int(len(h1) * 0.9))],
                "surpresas": len(surp), "seguiu": sum(c["foi"] * d * c["sentido"] > 0 for c in surp)}
    return {k: round(x, 2) if isinstance(x, float) and k != "pip" else x for k, x in out.items()}
