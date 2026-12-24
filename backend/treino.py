"""Treino com replay: sorteia um trecho antigo do mercado e guarda os trades que o operador fez nele."""
from __future__ import annotations

import json
import math
import random
import statistics
import threading
import time
from pathlib import Path

from . import guarda

PATH = Path(__file__).resolve().parent.parent / "dados" / "treino.json"
TFS = {"M5", "M15", "H1", "H4", "D1"}
ANTES, DEPOIS = 250, 300
MOTIVOS = ["Tendência", "Pullback", "Rompimento", "Falso rompimento", "Suporte / resistência", "Reversão", "Outro"]
_lock = threading.Lock()


def sessao(feed, symbol: str, tf: str) -> dict | None:
    bars = feed.candles(symbol, tf, 5000 if tf in ("H4", "D1") else 30000)[:-1]
    if len(bars) < ANTES + DEPOIS + 50:
        return None
    i = random.randrange(0, len(bars) - ANTES - DEPOIS)
    custo = feed.cost(symbol, bars)
    return {"id": f"{int(time.time() * 1000):x}", "symbol": symbol, "tf": tf, "digits": feed.digits(symbol), "custo": custo, "antes": ANTES,
            "bars": [{k: b[k] for k in ("time", "open", "high", "low", "close")} for b in bars[i:i + ANTES + DEPOIS]]}


def _ler() -> list[dict]:
    return guarda.ler(PATH, [])


def salvar(t: dict) -> dict:
    tf, motivo = str(t.get("tf", "")), str(t.get("motivo", ""))
    r = float(t["r"])
    if tf not in TFS or motivo not in MOTIVOS or t.get("dir") not in (1, -1) or not math.isfinite(r) or abs(r) > 200:
        raise ValueError("trade de treino inválido")
    novo = {"id": str(t.get("id", ""))[:60], "quando": int(time.time()), "symbol": str(t.get("symbol", ""))[:30], "tf": tf,
            "dir": t["dir"], "r": round(r, 3), "motivo": motivo, "saida": str(t.get("saida", ""))[:20],
            "barras": int(t.get("barras", 0)), "entrada_t": int(t.get("entrada_t", 0))}
    with _lock:
        ts = _ler()
        if not any(x["id"] == novo["id"] for x in ts):      # reenvio não conta duas vezes
            ts.append(novo)
            guarda.gravar(PATH, json.dumps(ts, ensure_ascii=False))
    return placar()


def placar() -> dict:
    ts = _ler()
    rs = [t["r"] for t in ts]
    n = len(rs)
    media = sum(rs) / n if n else 0.0
    erro = statistics.stdev(rs) / math.sqrt(n) if n > 1 else 0.0
    leitura = "pouco" if n < 100 else "incerto" if not erro or abs(media) < 2 * erro else "ganha" if media > 0 else "perde"
    grupos: dict[str, list[float]] = {}
    for t in ts:
        grupos.setdefault(t["motivo"], []).append(t["r"])
    soma, curva = 0.0, []
    for r in rs:
        soma += r
        curva.append(round(soma, 2))
    return {"trades": n, "media": round(media, 3), "total": round(soma, 2), "leitura": leitura, "curva": curva,
            "acerto": round(sum(r > 0 for r in rs) / n, 3) if n else None, "motivos": MOTIVOS,
            "por_motivo": sorted(({"motivo": k, "trades": len(v), "media": round(sum(v) / len(v), 3),
                                   "acerto": round(sum(r > 0 for r in v) / len(v), 3)} for k, v in grupos.items()),
                                 key=lambda g: -g["trades"]),
            "ultimos": ts[-12:][::-1]}
