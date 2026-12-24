"""Revisão do dia: de onde veio o resultado, trade por trade. Só lê o histórico da conta."""
from __future__ import annotations

import time
from datetime import datetime, timedelta

from . import calendario, contexto, gestao, risco

AUMENTOU_PIPS = 2       # entrada nova a menos que isso da anterior é a mesma entrada dividida
POS_PERDA_MIN = 15      # entrou até tantos minutos depois de fechar uma perda
NOTICIA_ANTES_MIN = 5   # evento até tantos minutos antes da entrada ainda conta
MAX_M1 = 20000


def _pior(bars: list[dict], t: dict, fim: int, s: int) -> float | None:
    """Maior distância contra a posição, em preço (>= 0). Só barras de 1 min inteiras dentro do trade; usa o preço de venda."""
    if not bars or bars[0]["time"] > t["abertura"]:
        return None
    dentro = [b for b in bars if b["time"] >= t["abertura"] and b["time"] + 60 <= fim]
    contra = [(t["preco_entrada"] - b["low"]) if s == 1 else (b["high"] - t["preco_entrada"]) for b in dentro]
    return max([0.0, (t["preco_entrada"] - t["preco_saida"]) * s, *contra])


def revisar(feed, dia: str | None = None) -> dict:
    agora = datetime.now(gestao.TZ)
    ini = gestao._inicio_dia(datetime.strptime(dia, "%Y-%m-%d").replace(tzinfo=gestao.TZ) if dia else agora)
    fim = ini + timedelta(days=1)
    t0, t1 = int(ini.timestamp()), int(fim.timestamp())
    cfg, conta = gestao.load_config(), feed.account() or {}
    # alguns dias antes, para achar a entrada de trade que virou a noite
    deals, tirados, com = feed.deals_since(t0 - 7 * 86400), gestao.fora(), gestao.inicios(ini)
    trades = [dict(t) for t in gestao.trades_fechados(deals) if t0 <= t["fechamento"] < t1 and t["abertura"] and t["preco_entrada"] and t["position_id"] not in tirados]
    hoje = ini.date() == agora.date()
    # mesma base de gestao.resumo: depósito feito no próprio dia conta como banca do dia
    depois = sum(d["resultado"] for d in deals if d["time"] >= t0) + sum(v for q, v in feed.caixa_desde(t0) if q >= t1)
    base = conta.get("saldo", 0.0) - depois
    if base <= 0:
        base = conta.get("saldo", 0.0) or 1.0
    for p in feed.positions() if hoje else []:
        trades.append({"position_id": p["position_id"], "symbol": p["symbol"], "tipo": p["tipo"], "volume": p["volume"],
                       "abertura": p["abertura"], "fechamento": None, "preco_entrada": p["preco_abertura"],
                       "preco_saida": p["preco_atual"], "resultado": round(p["lucro"], 2), "bruto": round(p["lucro"], 2),
                       "custo": 0.0, "sl": p["sl"], "saiu_no_stop": False})
    trades.sort(key=lambda t: t["abertura"])
    fechados = [t for t in trades if t["fechamento"]]

    vistos = risco._vistos()
    limite, perda_dia = base * cfg["risco_por_trade_pct"] / 100, base * cfg["stop_loss_dia_pct"] / 100
    perda_ses = base * cfg["stop_loss_sessao_pct"] / 100
    valores, barras, marcos = {}, {}, {}
    eventos = calendario.eventos()["eventos"] if trades else []
    for s in {t["symbol"] for t in trades}:
        valores[s] = feed.valores(s)
        prim = min(t["abertura"] for t in trades if t["symbol"] == s)
        n = int((time.time() - prim) / 60) + 10
        barras[s] = feed.candles(s, "M1", n) if n <= MAX_M1 else []
        marcos[s] = [m for m in contexto.marcos(s, eventos, t1 - 43200) if m["tipo"] == "abertura" or m["impacto"] >= 3]

    out, no_plano, com_stop10 = [], 0.0, 0.0
    sabe_tudo = bool(fechados)
    for i, t in enumerate(trades):
        s, v = 1 if t["tipo"] == "compra" else -1, valores[t["symbol"]]
        ate = t["fechamento"] or int(time.time())
        stop = t.get("sl") or vistos.get(str(t["position_id"])) or 0
        tem_stop = bool(stop) or t["saiu_no_stop"]
        marcas = []

        plano = pior = None
        if v:
            dist = abs(t["preco_entrada"] - stop) if stop else risco.stop_ref(t["symbol"]) * v["pip"]
            plano = risco.lote_plano(v, limite, dist) if dist > 0 else None
            if plano is not None and t["volume"] > plano + 1e-9:
                marcas.append({"id": "lote", "txt": f"lote {round(t['volume'] / (plano or v['lote_min']))}x o do plano" if t["volume"] >= 2 * (plano or v["lote_min"]) else "lote acima do plano"})
            p = _pior(barras[t["symbol"]], t, ate, s)
            vale = t["volume"] / v["tick"] * v["tick_valor"]
            pior = None if not p else round(-p * vale + t["custo"], 2)
            if t["fechamento"]:
                # o mesmo trade no lote do plano (ou no mínimo, se nem ele cabe), sem nunca aumentar
                no_plano += t["resultado"] * min(1.0, (plano or v["lote_min"]) / t["volume"])
                ref = risco.stop_ref(t["symbol"]) * v["pip"]
                if p is None:
                    sabe_tudo = False
                else:
                    com_stop10 += -ref * vale + t["custo"] if p >= ref else t["resultado"]
        elif t["fechamento"]:
            sabe_tudo = False
        if not tem_stop:
            marcas.append({"id": "stop", "txt": "sem stop"})
        if any(a["symbol"] == t["symbol"] and a["tipo"] == t["tipo"] and (a["fechamento"] or ate + 1) > t["abertura"]
               and (a["preco_entrada"] - t["preco_entrada"]) * s > (AUMENTOU_PIPS * v["pip"] if v else 0) for a in trades[:i]):
            marcas.append({"id": "aumentou", "txt": "aumentou a posição no prejuízo"})
        perdas = [a["fechamento"] for a in fechados if a["resultado"] < 0 and 0 <= t["abertura"] - a["fechamento"] <= POS_PERDA_MIN * 60]
        if perdas:
            m = round((t["abertura"] - max(perdas)) / 60)
            marcas.append({"id": "perda", "txt": "logo depois de uma perda" + (f" ({m} min)" if m else " (menos de 1 min)")})
        ev = [m for m in marcos[t["symbol"]] if t["abertura"] - NOTICIA_ANTES_MIN * 60 <= m["time"] <= ate]
        if ev:
            e = max(ev, key=lambda m: m["impacto"])
            marcas.append({"id": "evento", "txt": f"{e['nome']} às {datetime.fromtimestamp(e['time'], gestao.TZ):%H:%M}"})
        feito = sum(a["resultado"] for a in fechados if a["fechamento"] <= t["abertura"])
        de = com[gestao.n_sessao(t["abertura"], com) - 1]
        feito_ses = sum(a["resultado"] for a in fechados if de <= a["fechamento"] <= t["abertura"])
        if sum(1 for a in trades[:i] if a["abertura"] >= de) >= cfg["max_trades_dia"] or feito <= -perda_dia or feito_ses <= -perda_ses:
            marcas.append({"id": "limite", "txt": "depois do limite da sessão" if len(com) > 1 else "depois do limite do dia"})
        out.append({k: t[k] for k in ("position_id", "symbol", "tipo", "volume", "abertura", "fechamento", "preco_entrada", "preco_saida", "resultado", "custo")}
                   | {"plano": plano, "pior": pior, "marcas": marcas, "min": round((ate - t["abertura"]) / 60, 1)})

    grupos = {}
    for t in out:
        for m in t["marcas"] if t["fechamento"] else []:
            g = grupos.setdefault(m["id"], {"id": m["id"], "trades": 0, "resultado": 0.0})
            g["trades"] += 1
            g["resultado"] = round(g["resultado"] + t["resultado"], 2)
    g, p = [t["resultado"] for t in fechados if t["resultado"] > 0], [t["resultado"] for t in fechados if t["resultado"] < 0]
    return {"dia": f"{ini:%Y-%m-%d}", "hoje": hoje, "base": round(base, 2), "limite_trade": round(limite, 2), "perda_dia": round(perda_dia, 2),
            "max_trades": cfg["max_trades_dia"], "trades": out, "fechados": len(fechados), "total": round(sum(g) + sum(p), 2),
            "ganhos": {"n": len(g), "soma": round(sum(g), 2)}, "perdas": {"n": len(p), "soma": round(sum(p), 2)},
            "custo": round(sum(t["custo"] for t in fechados), 2), "grupos": sorted(grupos.values(), key=lambda x: x["resultado"]),
            "e_se": {"lote_plano": round(no_plano, 2) if fechados and all(valores[t["symbol"]] for t in fechados) else None,
                     "stop_ref": round(com_stop10, 2) if sabe_tudo else None}}
