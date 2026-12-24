"""Estratégias extras dos operadores virtuais (além do motor Brooks e da tendência D1).

Todas seguem as mesmas regras de honestidade:
- decisão só com barras fechadas; entrada na barra seguinte (ordem stop ou abertura);
- barra que toca stop e alvo conta como stop;
- custo (spread + comissão + slippage) descontado em R.

Formato de trade: {dir, entrada_t, entrada, stop, alvo, status, saida_t, saida, r}
status: "aberto" (ainda correndo) | "fechado".
"""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from .brooks import atr


def simular(bars, k, d, entrada, stop, alvo, custo, max_barras, fim_t=None) -> dict:
    """Trade que entrou na barra k (já acionado). Sai no stop, no alvo, no tempo máximo
    ou no horário fim_t (UTC). Devolve o trade com status aberto/fechado."""
    R = abs(entrada - stop)
    t = {"dir": d, "entrada_t": bars[k]["time"], "entrada": entrada, "stop": stop, "alvo": alvo}
    n = len(bars)
    ult = min(n - 1, k + max_barras)
    for i in range(k, ult + 1):
        b = bars[i]
        if fim_t is not None and b["time"] >= fim_t and i > k:
            return {**t, "status": "fechado", "saida_t": b["time"], "saida": b["open"],
                    "r": round((b["open"] - entrada) * d / R - custo / R, 3)}
        bateu_stop = b["low"] <= stop if d == 1 else b["high"] >= stop
        bateu_alvo = alvo is not None and (b["high"] >= alvo if d == 1 else b["low"] <= alvo)
        if bateu_stop:
            px = stop if i == k else min(b["open"], stop) if d == 1 else max(b["open"], stop)      # com gap, sai na abertura
            return {**t, "status": "fechado", "saida_t": b["time"], "saida": px, "r": round((px - entrada) * d / R - custo / R, 3)}
        if bateu_alvo:
            return {**t, "status": "fechado", "saida_t": b["time"], "saida": alvo,
                    "r": round((alvo - entrada) * d / R - custo / R, 3)}
    if ult == n - 1 and ult - k < max_barras:
        b = bars[-1]
        return {**t, "status": "aberto", "saida_t": None, "saida": None,
                "r_atual": round((b["close"] - entrada) * d / R, 2), "r": None}
    b = bars[ult]
    return {**t, "status": "fechado", "saida_t": b["time"], "saida": b["close"],
            "r": round((b["close"] - entrada) * d / R - custo / R, 3)}


def _hora_utc(ts):
    return datetime.fromtimestamp(ts, timezone.utc)


def rompimento_londres(bars: list[dict], custo: float, digits: int) -> list[dict]:
    """M15. Faixa da Ásia = 00:00–06:59 UTC. Das 07:00 às 10:00 UTC, a primeira barra que
    rompe a máxima (mínima) da faixa dispara compra (venda) no rompimento.
    Stop no outro lado da faixa; alvo 1R; sai às 16:00 UTC se nada acontecer.
    Ignora dias com faixa maior que 3 ATR (já andou demais) ou menor que 0,5 ATR."""
    a = atr(bars, 14)
    tick = 10 ** -digits
    trades = []
    dias: dict[str, list[int]] = {}
    for i, b in enumerate(bars):
        dias.setdefault(_hora_utc(b["time"]).strftime("%Y-%m-%d"), []).append(i)
    for dia, idx in dias.items():
        asia = [i for i in idx if _hora_utc(bars[i]["time"]).hour < 7]
        jan = [i for i in idx if 7 <= _hora_utc(bars[i]["time"]).hour < 10]
        if len(asia) < 20 or not jan:
            continue
        hi = max(bars[i]["high"] for i in asia)
        lo = min(bars[i]["low"] for i in asia)
        ref_atr = a[asia[-1]] * 4          # ATR de M15 -> ~1 hora
        if not (0.5 * ref_atr <= hi - lo <= 3 * ref_atr):
            continue
        fim_t = int(datetime.strptime(dia, "%Y-%m-%d").replace(hour=16, tzinfo=timezone.utc).timestamp())
        for i in jan:
            b = bars[i]
            if b["high"] > hi:
                e = hi + tick
                trades.append(simular(bars, i, 1, e, lo, e + (e - lo), custo, 40, fim_t))
                break
            if b["low"] < lo:
                e = lo - tick
                trades.append(simular(bars, i, -1, e, hi, e - (hi - e), custo, 40, fim_t))
                break
    return trades


def londres_invertido(bars: list[dict], custo: float, digits: int) -> list[dict]:
    """Variação sugerida pela pesquisa: o rompimento de Londres costuma FALHAR. Mesma faixa da
    Ásia e mesma janela; quando rompe, entra CONTRA (na abertura da barra seguinte), stop um
    pouco além da máxima/mínima da barra de rompimento, alvo no meio da faixa (mín. 1R)."""
    a = atr(bars, 14)
    tick = 10 ** -digits
    trades = []
    dias: dict[str, list[int]] = {}
    for i, b in enumerate(bars):
        dias.setdefault(_hora_utc(b["time"]).strftime("%Y-%m-%d"), []).append(i)
    for dia, idx in dias.items():
        asia = [i for i in idx if _hora_utc(bars[i]["time"]).hour < 7]
        jan = [i for i in idx if 7 <= _hora_utc(bars[i]["time"]).hour < 10]
        if len(asia) < 20 or not jan:
            continue
        hi = max(bars[i]["high"] for i in asia)
        lo = min(bars[i]["low"] for i in asia)
        ref_atr = a[asia[-1]] * 4
        if not (0.5 * ref_atr <= hi - lo <= 3 * ref_atr):
            continue
        meio = (hi + lo) / 2
        fim_t = int(datetime.strptime(dia, "%Y-%m-%d").replace(hour=16, tzinfo=timezone.utc).timestamp())
        for i in jan:
            b = bars[i]
            if i + 1 >= len(bars):
                break
            d = -1 if b["high"] > hi else 1 if b["low"] < lo else 0
            if not d:
                continue
            # só entra se a barra de rompimento FECHOU de volta dentro da faixa (rompimento falhou)
            if not (lo < b["close"] < hi):
                break
            e = bars[i + 1]["open"]
            stop = (b["high"] + tick) if d == -1 else (b["low"] - tick)
            R = abs(e - stop)
            if R <= 0:
                break
            alvo = meio if abs(meio - e) >= R else e + d * R
            trades.append(simular(bars, i + 1, d, e, stop, alvo, custo, 40, fim_t))
            break
    return trades


def reversao_media(bars: list[dict], custo: float, n=20, k=2.0) -> list[dict]:
    """H1. Fechamento fora da banda de Bollinger (20, 2) e a barra seguinte fecha de volta
    para dentro: entra a favor do retorno na abertura seguinte. Alvo = média de 20;
    stop = 1,5 ATR; sai em 24 barras. Um trade por vez."""
    a = atr(bars, 14)
    trades, livre_ate = [], -1
    for i in range(n + 1, len(bars) - 1):
        if i <= livre_ate:
            continue
        janela = [b["close"] for b in bars[i - n : i]]
        m = sum(janela) / n
        dp = (sum((x - m) ** 2 for x in janela) / n) ** 0.5
        ant, at = bars[i - 1]["close"], bars[i]["close"]
        d = 0
        if ant < m - k * dp and at > m - k * dp:
            d = 1
        elif ant > m + k * dp and at < m + k * dp:
            d = -1
        if not d:
            continue
        e = bars[i + 1]["open"]
        stop = e - d * 1.5 * a[i]
        if (m - e) * d <= 0.3 * a[i]:   # alvo já alcançado / perto demais
            continue
        t = simular(bars, i + 1, d, e, stop, m, custo, 24)
        trades.append(t)
        livre_ate = len(bars) if t["status"] == "aberto" else next(
            (j for j in range(i + 1, len(bars)) if bars[j]["time"] >= t["saida_t"]), len(bars))
    return trades


def acaso(bars: list[dict], custo: float, ativo: str) -> list[dict]:
    """H1. REFERÊNCIA: uma entrada por dia, numa hora e direção sorteadas (sorteio fixo pelo
    horário da barra, então não muda depois). Stop 1,5 ATR, alvo 1R, sai em 24 barras.
    Quem não bate o Acaso não tem vantagem real."""
    a = atr(bars, 14)
    trades, livre_ate = [], -1
    for i in range(30, len(bars) - 1):
        if i <= livre_ate:
            continue
        hsh = int(hashlib.md5(f"{ativo}{bars[i]['time']}".encode()).hexdigest()[:8], 16)
        if hsh % 24 != 0:
            continue
        d = 1 if (hsh >> 8) % 2 else -1
        e = bars[i + 1]["open"]
        stop = e - d * 1.5 * a[i]
        t = simular(bars, i + 1, d, e, stop, e + (e - stop), custo, 24)
        trades.append(t)
        livre_ate = len(bars) if t["status"] == "aberto" else next(
            (j for j in range(i + 1, len(bars)) if bars[j]["time"] >= t["saida_t"]), len(bars))
    return trades
