"""Trend following no diário (escola probabilística, edge documentado em FX).

Parâmetros CLÁSSICOS e FIXOS (não otimizados):
- DONCHIAN 55/20 (Turtle "Sistema 2"): compra quando o fechamento rompe a máxima de 55 dias;
  sai quando perde a mínima de 20 dias. Venda é o espelho. Stop inicial = 2 x ATR(20).
- EMA 50/200: compra quando a EMA50 cruza para cima da EMA200 e vende no cruzamento contrário
  (sempre posicionado). Stop inicial = 3 x ATR(20), usado para medir o R e como proteção.

Entrada na abertura do dia seguinte ao sinal (sem olhar o futuro). Resultado em R
(R = distância entre entrada e stop inicial), com custo de spread + comissão.
O swap (juros diários) NÃO entra: os valores atuais não valem para o passado. Ver relatório.
"""
from __future__ import annotations

from .brooks import atr, ema


def _trade(entrada_i, d, entrada, stop, bars, saida_i, saida_px, custo, motivo):
    R = abs(entrada - stop)
    r = (saida_px - entrada) * d / R - custo / R
    return {"dir": d, "entrada_t": bars[entrada_i]["time"], "saida_t": bars[saida_i]["time"],
            "entrada": entrada, "stop": stop, "saida": saida_px, "r": round(r, 3),
            "dias": saida_i - entrada_i, "motivo": motivo}


def donchian_estado(bars: list[dict], custo: float, n_ent=55, n_sai=20, stop_atr=2.0) -> dict:
    """Trades fechados + posição aberta hoje + níveis que disparam amanhã."""
    _estado: dict = {}
    trades = donchian(bars, custo, n_ent, n_sai, stop_atr, _estado)
    i = len(bars) - 1
    a = atr(bars, 20)[-1]
    return {
        "trades": trades,
        "aberta": _estado.get("pos"),
        "niveis": {
            "rompe_compra": max(x["high"] for x in bars[i - n_ent + 1 : i + 1]),
            "rompe_venda": min(x["low"] for x in bars[i - n_ent + 1 : i + 1]),
            "sai_compra": min(x["low"] for x in bars[i - n_sai + 1 : i + 1]),
            "sai_venda": max(x["high"] for x in bars[i - n_sai + 1 : i + 1]),
            "atr": a, "stop_dist": stop_atr * a, "ultimo": bars[-1]["close"], "data": bars[-1]["time"],
        },
    }


def donchian(bars: list[dict], custo: float, n_ent=55, n_sai=20, stop_atr=2.0, _estado=None) -> list[dict]:
    a = atr(bars, 20)
    trades, pos = [], None
    for i in range(n_ent + 1, len(bars) - 1):
        b, prox = bars[i], bars[i + 1]
        if pos:
            d = pos["d"]
            # stop inicial (intradiário; gap contra = sai na abertura)
            if (b["low"] <= pos["stop"]) if d == 1 else (b["high"] >= pos["stop"]):
                px = min(b["open"], pos["stop"]) if d == 1 else max(b["open"], pos["stop"])
                trades.append(_trade(pos["i"], d, pos["px"], pos["stop"], bars, i, px, custo, "stop"))
                pos = None
                continue
            sai_lo = min(x["low"] for x in bars[i - n_sai : i])
            sai_hi = max(x["high"] for x in bars[i - n_sai : i])
            if (b["close"] < sai_lo) if d == 1 else (b["close"] > sai_hi):
                trades.append(_trade(pos["i"], d, pos["px"], pos["stop"], bars, i + 1, prox["open"], custo, "saida"))
                pos = None
            continue
        hi = max(x["high"] for x in bars[i - n_ent : i])
        lo = min(x["low"] for x in bars[i - n_ent : i])
        d = 1 if b["close"] > hi else -1 if b["close"] < lo else 0
        if d:
            px = prox["open"]
            pos = {"d": d, "i": i + 1, "px": px, "stop": px - d * stop_atr * a[i]}
    if _estado is not None and pos:
        b = bars[-1]
        _estado["pos"] = {"dir": pos["d"], "entrada_t": bars[pos["i"]]["time"], "entrada": pos["px"],
                          "stop": pos["stop"], "r_atual": round((b["close"] - pos["px"]) * pos["d"] / abs(pos["px"] - pos["stop"]), 2)}
    return trades


def ema_cross(bars: list[dict], custo: float, rapida=50, lenta=200, stop_atr=3.0) -> list[dict]:
    closes = [b["close"] for b in bars]
    ef, es, a = ema(closes, rapida), ema(closes, lenta), atr(bars, 20)
    trades, pos = [], None
    for i in range(lenta + 1, len(bars) - 1):
        b, prox = bars[i], bars[i + 1]
        lado = 1 if ef[i] > es[i] else -1
        if pos:
            d = pos["d"]
            if (b["low"] <= pos["stop"]) if d == 1 else (b["high"] >= pos["stop"]):
                px = min(b["open"], pos["stop"]) if d == 1 else max(b["open"], pos["stop"])
                trades.append(_trade(pos["i"], d, pos["px"], pos["stop"], bars, i, px, custo, "stop"))
                pos = None         # depois do stop, só volta no próximo cruzamento
                continue
            if lado != d:
                trades.append(_trade(pos["i"], d, pos["px"], pos["stop"], bars, i + 1, prox["open"], custo, "cruzamento"))
                pos = None
        if pos is None:
            prev = 1 if ef[i - 1] > es[i - 1] else -1
            if lado != prev:  # só entra no cruzamento
                px = prox["open"]
                pos = {"d": lado, "i": i + 1, "px": px, "stop": px - lado * stop_atr * a[i]}
    return trades


ESTRATEGIAS = {"donchian_55_20": donchian, "ema_50_200": ema_cross}
