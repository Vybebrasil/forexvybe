"""Alarme de risco e raio-x dos trades. Só lê a conta: quem mexe em ordem é o operador, no MT5."""
from __future__ import annotations

import json
import math
import statistics
import threading
import time
from pathlib import Path

from . import guarda

VISTOS_PATH = Path(__file__).resolve().parent.parent / "dados" / "stops_vistos.json"
_lock = threading.Lock()
MAX_VISTOS = 2000


def stop_ref(symbol: str) -> int:
    """Stop de referência, em pips, para dizer o lote do plano quando a posição não tem stop."""
    return 50 if symbol.startswith("XAU") else 10


def lote_plano(v: dict, risco: float, dist: float) -> float:
    """Maior lote que arrisca até `risco` com stop a `dist` de preço (0 = nem o lote mínimo cabe)."""
    por_lote = dist / v["tick"] * v["tick_valor"] + v["comissao_lote"]
    if por_lote <= 0:
        return 0.0
    lote = math.floor(risco / por_lote / v["passo"] + 1e-9) * v["passo"]
    return round(lote, 2) if lote >= v["lote_min"] else 0.0


def cabe(feed, symbol: str, saldo: float) -> dict | None:
    """O menor trade possível (lote mínimo, stop de referência) e quanto ele arrisca, para comparar com o plano."""
    v = feed.valores(symbol)
    if not v or saldo <= 0:
        return None
    pip, com = v["pip"] / v["tick"] * v["tick_valor"] * v["lote_min"], v["comissao_lote"] * v["lote_min"]
    n = stop_ref(symbol)
    return {"symbol": symbol, "saldo": round(saldo, 2), "lote_min": v["lote_min"], "stop_pips": n,
            "valor_pip": round(pip, 5), "comissao": round(com, 5), "minimo": round(pip * n + com, 4)}


def _vistos() -> dict:
    return guarda.ler(VISTOS_PATH, {})


def lembrar_stops(posicoes: list[dict]) -> None:
    """O histórico do MT5 não guarda stop colocado depois da entrada: anota o primeiro que aparecer."""
    novos = {str(p["position_id"]): p["sl"] for p in posicoes if p.get("sl")}
    if not novos:
        return
    with _lock:
        d = _vistos()
        if all(k in d for k in novos):
            return
        d = {**novos, **d}
        if len(d) > MAX_VISTOS:
            d = dict(sorted(d.items(), key=lambda kv: int(kv[0]))[-MAX_VISTOS:])
        guarda.gravar(VISTOS_PATH, json.dumps(d))


def aberto(feed, posicoes: list[dict], conta: dict, base: float, cfg: dict) -> dict | None:
    """Risco das posições abertas: quanto vale o pip, quantos pips até zerar e o lote do plano."""
    if not posicoes:
        return None
    patrimonio = conta.get("patrimonio") or 0.0
    limite = base * cfg["risco_por_trade_pct"] / 100
    ativos: dict[str, dict] = {}
    for p in posicoes:
        a = ativos.setdefault(p["symbol"], {"symbol": p["symbol"], "posicoes": 0, "volume": 0.0, "liquido": 0.0,
                                            "sem_stop": 0, "risco_stop": 0.0, "no_stop": 0.0, "lucro": 0.0, "lote_plano": 0.0})
        v = feed.valores(p["symbol"])
        s = 1 if p["tipo"] == "compra" else -1
        a["posicoes"] += 1
        a["volume"] = round(a["volume"] + p["volume"], 2)
        a["liquido"] = round(a["liquido"] + s * p["volume"], 2)
        a["lucro"] = round(a["lucro"] + p["lucro"], 2)
        if not p["sl"]:
            a["sem_stop"] += 1
        if not v:
            continue
        a["pip"] = v["pip"]
        a["valor_pip_lote"] = v["pip"] / v["tick"] * v["tick_valor"]
        if p["sl"]:      # quanto a conta ainda perde, a partir de agora, se o stop pegar
            a["risco_stop"] += max(0.0, (p["preco_atual"] - p["sl"]) * s / v["tick"] * v["tick_valor"] * p["volume"])
            # resultado da operação inteira se o stop pegar (positivo = o stop já garante lucro)
            a["no_stop"] += (p["sl"] - p["preco_abertura"]) * s / v["tick"] * v["tick_valor"] * p["volume"]
        dist = abs(p["preco_abertura"] - p["sl"]) if p["sl"] else stop_ref(p["symbol"]) * v["pip"]
        a["lote_plano"] = max(a["lote_plano"], lote_plano(v, limite, dist))
        a["stop_pips"] = round(dist / v["pip"], 1)

    # a corretora fecha à força quando o patrimônio cai abaixo deste valor
    so = conta.get("stopout") or 0.0
    corte = conta.get("margem", 0.0) * so / 100 if conta.get("stopout_pct", True) else so
    out = []
    for a in ativos.values():
        vp = abs(a["liquido"]) * a.pop("valor_pip_lote", 0.0)
        a["valor_pip"] = round(vp, 2)
        a["lado"] = "cair" if a["liquido"] > 0 else "subir" if a["liquido"] < 0 else None
        a["pips_zero"] = round(max(0.0, patrimonio / vp), 1) if vp else None
        a["pips_corretora"] = round(max(0.0, (patrimonio - corte) / vp), 1) if vp and corte else None
        a["risco_stop"] = round(a["risco_stop"], 2)
        a["no_stop"] = round(a["no_stop"], 2)
        a["acima_plano"] = a["volume"] > a["lote_plano"] + 1e-9
        out.append(a)
    out.sort(key=lambda a: (a["pips_zero"] is None, a["pips_zero"]))
    return {"ativos": out, "sem_stop": sum(a["sem_stop"] for a in out), "limite_trade": round(limite, 2),
            "patrimonio": round(patrimonio, 2), "risco_stop": round(sum(a["risco_stop"] for a in out), 2),
            "nivel": "perigo" if any(a["sem_stop"] for a in out) else "atencao" if any(a["acima_plano"] for a in out) else "ok"}


def raiox(feed, trades: list[dict], cfg: dict, saldo: float, caixa: list[tuple[int, float]], todos: list[dict] | None = None) -> dict | None:
    """Como o operador está operando de verdade: custo, stop, lote e limite do dia. `todos` inclui os tirados da análise: eles também mexeram no saldo."""
    if not trades:
        return None
    from datetime import datetime
    from .gestao import TZ

    vistos, por_dia = _vistos(), {}
    valores = {s: feed.valores(s) for s in {t["symbol"] for t in trades}}
    com_stop = acima = avaliados = 0
    excesso_lote, depois, riscos = [], [], []
    for t in trades:
        stop = t.get("sl") or vistos.get(str(t["position_id"])) or 0
        tem = bool(stop) or t.get("saiu_no_stop")
        com_stop += bool(tem)
        # saldo no momento da entrada, desfazendo o que veio depois
        ini = t["abertura"] or t["fechamento"]
        antes = saldo - sum(x["resultado"] for x in todos or trades if x["fechamento"] > ini) - sum(v for q, v in caixa if q > ini)
        v = valores.get(t["symbol"])
        if v and t["preco_entrada"] and antes > 0:
            dist = abs(t["preco_entrada"] - stop) if stop else stop_ref(t["symbol"]) * v["pip"]
            if dist > 0:
                plano = lote_plano(v, antes * cfg["risco_por_trade_pct"] / 100, dist)
                avaliados += 1
                if t["volume"] > plano + 1e-9:
                    acima += 1
                    excesso_lote.append(t["volume"] / (plano or v["lote_min"]))
                riscos.append((dist / v["tick"] * v["tick_valor"] + v["comissao_lote"]) * t["volume"] / antes * 100)
        por_dia.setdefault((datetime.fromtimestamp(t["fechamento"], TZ).date(), t.get("sessao", 1)), []).append(t)
    for ts in por_dia.values():
        depois += sorted(ts, key=lambda t: t["abertura"] or t["fechamento"])[cfg["max_trades_dia"]:]

    rs = [t["resultado"] for t in trades]
    n, bruto, custo = len(rs), sum(t["bruto"] for t in trades), sum(t["custo"] for t in trades)
    media = sum(rs) / n
    erro = statistics.stdev(rs) / math.sqrt(n) if n > 1 else 0.0
    if n < 30:
        leitura = "pouco"
    elif erro and abs(media) < 2 * erro:
        leitura = "incerto"
    else:
        leitura = "ganha" if media > 0 else "perde"
    tempos = [(t["fechamento"] - t["abertura"]) / 60 for t in trades if t["abertura"]]
    return {
        "trades": n, "liquido": round(sum(rs), 2), "bruto": round(bruto, 2), "custo": round(custo, 2),
        "custo_pct": round(-custo / bruto * 100, 1) if bruto > 0 else None,
        "media": round(media, 2), "pior": round(min(rs), 2), "melhor": round(max(rs), 2), "leitura": leitura,
        "com_stop": com_stop, "acima_plano": acima, "avaliados": avaliados,
        "vezes_plano": round(statistics.median(excesso_lote), 1) if excesso_lote else None,
        "risco_mediano_pct": round(statistics.median(riscos), 1) if riscos else None,
        "depois_limite": {"trades": len(depois), "resultado": round(sum(t["resultado"] for t in depois), 2)},
        "tempo_mediano_min": round(statistics.median(tempos), 1) if tempos else None,
    }
