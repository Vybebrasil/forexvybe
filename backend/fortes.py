"""Página Tendências: todos os ativos em ordem de força, do que mais sobe ao que mais cai.

A nota vai de -10 a +10 e junta semanal (30%), diário (45%) e H4 (25%). Em cada tempo, metade vem do lado das médias
e metade da distância entre o preço e a média longa, medida no tamanho normal de uma vela. Conta fixa, sem inteligência artificial.
Descreve o que já aconteceu: não prevê se a tendência continua.
"""
from __future__ import annotations

import threading
import time

from .brooks import atr, ema
from .moedas import MOEDAS

PESO = {"W1": 0.30, "D1": 0.45, "H4": 0.25}
MEDIAS = {"W1": (10, 20), "D1": (20, 50), "H4": (20, 50)}
QTD = {"D1": 270, "H4": 120}
VALE = {"D1": 600, "H4": 300}
FORTE, TEM = 7.0, 3.0
OUTROS = {"XAUUSD": ("Ouro", "Metais"), "XAGUSD": ("Prata", "Metais"),
          "USA500": ("S&P 500", "Índices"), "US500": ("S&P 500", "Índices"), "USA100": ("Nasdaq 100", "Índices"), "USTEC": ("Nasdaq 100", "Índices"),
          "USA30": ("Dow Jones", "Índices"), "US30": ("Dow Jones", "Índices"), "GER40": ("DAX, Alemanha", "Índices"), "DE40": ("DAX, Alemanha", "Índices"),
          "UK100": ("FTSE 100, Londres", "Índices"), "JPN225": ("Nikkei, Japão", "Índices"), "JP225": ("Nikkei, Japão", "Índices"),
          "USOIL": ("Petróleo WTI", "Petróleo"), "XTIUSD": ("Petróleo WTI", "Petróleo")}
_barras: dict = {}
_ativos: tuple = (0.0, [])
_lock = threading.Lock()
_rodando = False


def limpar() -> None:
    global _ativos
    _barras.clear()
    _ativos = (0.0, [])


def semanas(d1: list[dict]) -> list[dict]:
    """Junta o diário em semanas (o 1º dia da época caiu numa quinta: +3 põe a virada na segunda)."""
    out, atual = [], None
    for b in d1:
        s = (b["time"] // 86400 + 3) // 7
        if s != atual:
            atual = s
            out.append({k: b[k] for k in ("time", "open", "high", "low", "close")})
        else:
            u = out[-1]
            u["high"], u["low"], u["close"] = max(u["high"], b["high"]), min(u["low"], b["low"]), b["close"]
    return out


def nota_tempo(b: list[dict], rapida: int, lenta: int) -> float | None:
    """-1 a +1."""
    if len(b) < lenta + 10:
        return None
    c = [x["close"] for x in b]
    r, l, a = ema(c, rapida), ema(c, lenta)[-1], atr(b, 14)[-1]
    if not a:
        return None
    s = lambda v: (v > 0) - (v < 0)
    lados = (s(c[-1] - r[-1]) + s(r[-1] - l) + s(r[-1] - r[-6])) / 3
    return 0.5 * lados + 0.5 * max(-1.0, min(1.0, (c[-1] - l) / (6 * a)))


def nota(d1: list[dict], h4: list[dict]) -> dict | None:
    t = {"W1": nota_tempo(semanas(d1), *MEDIAS["W1"]), "D1": nota_tempo(d1, *MEDIAS["D1"]), "H4": nota_tempo(h4, *MEDIAS["H4"])}
    if any(v is None for v in t.values()):
        return None
    return {"nota": round(10 * sum(PESO[k] * v for k, v in t.items()), 1), "tempos": {k: round(10 * v, 1) for k, v in t.items()}}


def ativos(feed) -> list[dict]:
    global _ativos
    if time.time() - _ativos[0] < 600 and _ativos[1]:
        return _ativos[1]
    l = [{"symbol": p["symbol"], "nome": f"{MOEDAS[p['base']][0]} / {MOEDAS[p['cota']][0]}", "classe": "Câmbio"} for p in feed.pares_cambio(set(MOEDAS))]
    vistos = set()
    tem = {n for n, *_ in getattr(feed, "_cambio", None) or []}
    for s, (nome, classe) in OUTROS.items():
        if s in tem and nome not in vistos:
            vistos.add(nome)
            l.append({"symbol": s, "nome": nome, "classe": classe})
    _ativos = (time.time(), l)
    return l


def _falta() -> list[tuple]:
    agora = time.time()
    return [(a["symbol"], tf) for a in _ativos[1] for tf in VALE if agora - _barras.get((a["symbol"], tf), (0, None))[0] > VALE[tf]]


def _encher(feed) -> None:
    global _rodando
    try:
        for s, tf in _falta():
            cofre = getattr(getattr(feed, "mt5", None), "cofre", None)
            if cofre and len(cofre.serie(s, feed._tf[tf])) < QTD[tf] // 2 and feed.mt5.positions_get():
                continue                 # histórico novo segura o MT5: com operação aberta, espera
            t = time.monotonic()
            try:
                b = feed.candles(s, tf, QTD[tf], mostrar=False)
            except Exception as e:
                print(f"[tendências] {s} {tf}: {type(e).__name__}")
                b = None
            velho = _barras.get((s, tf), (0, None))[1]
            # não veio: tenta de novo em 1 minuto
            _barras[(s, tf)] = (time.time() if b else time.time() - VALE[tf] + 60, b or velho)
            time.sleep(min(10.0, 0.05 + (time.monotonic() - t) * 3))       # o MT5 fica livre para preço e ordem
    finally:
        _rodando = False


def lista(feed) -> dict:
    global _rodando
    l = ativos(feed)
    with _lock:
        if not _rodando and _falta():
            _rodando = True
            threading.Thread(target=_encher, args=(feed,), daemon=True).start()
    out, faltam = [], 0
    for a in l:
        d1, h4 = (_barras.get((a["symbol"], tf), (0, None))[1] for tf in ("D1", "H4"))
        n = nota(d1, h4) if d1 and h4 else None
        if n is None:
            faltam += 1
            continue
        c, m = [x["close"] for x in d1], atr(d1, 14)[-1]
        # quantos dias comuns o preço está além da média de 20 do diário, no sentido da tendência
        longe = (c[-1] - ema(c, 20)[-1]) / m * (1 if n["nota"] >= 0 else -1) if m else 0
        out.append({**a, **n, "lado": 0 if abs(n["nota"]) < TEM else 1 if n["nota"] > 0 else -1, "forte": abs(n["nota"]) >= FORTE, "longe": round(longe, 1)})
    out.sort(key=lambda r: -abs(r["nota"]))
    return {"ativos": out, "faltam": faltam, "total": len(l)}
