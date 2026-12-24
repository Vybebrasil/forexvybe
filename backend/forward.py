"""Forward test PRÉ-REGISTRADO: Donchian 55/20 (stop 2 ATR) nos metais.

O protocolo abaixo foi fixado em 2026-11-15, ANTES de qualquer trade forward existir.
Não mudar parâmetros nem critérios depois de ver resultados; se mudar, é um novo registro com nova data.
Só contam trades com entrada a partir da data de início, sem histórico.
"""
from __future__ import annotations

from datetime import datetime, timezone

from . import tendencia as T

PROTOCOLO = {
    "nome": "Donchian 55/20 metais",
    "registrado_em": "2026-11-15",
    "inicio_utc": int(datetime(2026, 11, 16, tzinfo=timezone.utc).timestamp()),
    "ativos": ["XAUUSD", "XAGUSD", "XAUEUR"],
    "parametros": {"entrada": 55, "saida": 20, "stop_atr": 2.0},
    "hipotese": "Trend following no diário captura tendências dos metais, nos dois lados.",
    "alerta_conhecido": "No backtest, todo o lucro veio de COMPRAS durante a alta dos metais (2019-2026). "
                        "As vendas perderam. O forward precisa mostrar que não é só 'o ouro subiu'.",
    "criterio_aprovacao": "Com pelo menos 30 trades forward (≈2 anos): expectativa > 0 e profit factor > 1,2.",
    "criterio_abandono": "Drawdown forward pior que −25R (pior caso do backtest nos 3 metais juntos) "
                         "OU expectativa < −0,3R depois de 20 trades.",
}


def estado(feed) -> dict:
    ativos = []
    todos = []
    for s in PROTOCOLO["ativos"]:
        bars = feed.candles(s, "D1", 400)
        if len(bars) < 80:
            ativos.append({"ativo": s, "erro": "sem dados"})
            continue
        p = PROTOCOLO["parametros"]
        e = T.donchian_estado(bars, feed.cost(s, bars), p["entrada"], p["saida"], p["stop_atr"])
        fwd = [t for t in e["trades"] if t["entrada_t"] >= PROTOCOLO["inicio_utc"]]
        aberta = e["aberta"] if e["aberta"] and e["aberta"]["entrada_t"] >= PROTOCOLO["inicio_utc"] else None
        for t in fwd:
            t["ativo"] = s
        todos += fwd
        ativos.append({"ativo": s, "digits": feed.digits(s), "niveis": e["niveis"], "aberta": aberta,
                       "trades": fwd[::-1]})
    rs = [t["r"] for t in todos]
    g, p_ = [r for r in rs if r > 0], [r for r in rs if r < 0]
    eq = pico = dd = 0.0
    for t in sorted(todos, key=lambda t: t["saida_t"]):
        eq += t["r"]
        pico = max(pico, eq)
        dd = min(dd, eq - pico)
    n = len(rs)
    exp = sum(rs) / n if n else None
    pf = sum(g) / -sum(p_) if p_ else None
    if dd <= -25 or (n >= 20 and exp is not None and exp < -0.3):
        veredito = "ABANDONAR"
    elif n >= 30 and exp > 0 and (pf or 0) > 1.2:
        veredito = "APROVADO"
    else:
        veredito = f"EM TESTE ({n}/30 trades)"
    return {"protocolo": PROTOCOLO, "ativos": ativos, "resumo": {
        "trades": n, "soma_R": round(sum(rs), 2), "expectativa_R": round(exp, 3) if exp is not None else None,
        "profit_factor": round(pf, 2) if pf else None, "drawdown_R": round(dd, 2), "veredito": veredito,
        "compras": sum(1 for t in todos if t["dir"] == 1), "vendas": sum(1 for t in todos if t["dir"] == -1)}}
