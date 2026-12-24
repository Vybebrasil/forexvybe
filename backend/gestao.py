"""Gestão de banca do ForexVybe: o GUARDIÃO (camada 0 do motor de decisão).

Lê a conta do MT5 (somente leitura) e aplica as regras do operador:
risco por trade, stop loss / stop win diário, stop semanal, máximo de trades
e de perdas seguidas. Dia e semana no fuso de Brasília.
"""
from __future__ import annotations

import json
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from . import guarda, risco

TZ = ZoneInfo("America/Sao_Paulo")
CONFIG_PATH = Path(__file__).resolve().parent.parent / "dados" / "config.json"

PADRAO = {
    "risco_por_trade_pct": 1.0,     # % do saldo do início do dia arriscado por trade
    "stop_loss_dia_pct": 3.0,       # perdeu isso no dia -> para
    "stop_win_dia_pct": 4.0,        # ganhou isso no dia -> meta batida, encerra
    "stop_loss_semana_pct": 6.0,
    "max_trades_dia": 6,
    "max_perdas_seguidas": 3,
    "stop_loss_sessao_pct": None,   # sem valor escolhido, vale o loss do dia
    "max_sessoes_dia": 2,
}
LIMITES = {
    # só barram erro de digitação: quem define o plano é o operador. Em banca pequena o lote mínimo já passa de 5%
    "risco_por_trade_pct": (0.1, 100.0), "stop_loss_dia_pct": (0.1, 100.0), "stop_win_dia_pct": (0.1, 1000.0),
    "stop_loss_semana_pct": (0.1, 100.0), "max_trades_dia": (1, 100), "max_perdas_seguidas": (1, 20),
    "stop_loss_sessao_pct": (0.1, 100.0), "max_sessoes_dia": (1, 6),
}
NOMES = {
    "risco_por_trade_pct": "Risco por trade", "stop_loss_dia_pct": "Loss do dia", "stop_win_dia_pct": "Take da sessão", "stop_loss_semana_pct": "Loss da semana",
    "max_trades_dia": "Máximo de trades", "max_perdas_seguidas": "Perdas seguidas", "stop_loss_sessao_pct": "Loss da sessão", "max_sessoes_dia": "Sessões por dia",
}


def load_config() -> dict:
    cfg = dict(PADRAO)
    try:
        cfg.update({k: v for k, v in guarda.ler(CONFIG_PATH, {}).items() if k in PADRAO})
    except AttributeError:
        pass
    if cfg["stop_loss_sessao_pct"] is None:
        cfg["stop_loss_sessao_pct"] = cfg["stop_loss_dia_pct"]
    return cfg


def save_config(novo: dict) -> dict:
    cfg = load_config()
    for k, (lo, hi) in LIMITES.items():
        if k in novo:
            v = float(novo[k])
            if not lo <= v <= hi:
                raise ValueError(f"{NOMES[k]} precisa ficar entre {lo:g} e {hi:g}.".replace(".", ",", 1) if lo % 1 else f"{NOMES[k]} precisa ficar entre {lo:g} e {hi:g}.")
            cfg[k] = int(v) if isinstance(PADRAO[k], int) else round(v, 2)
    guarda.gravar(CONFIG_PATH, json.dumps(cfg, indent=1))
    return cfg


def _inicio_dia(agora: datetime) -> datetime:
    return agora.replace(hour=0, minute=0, second=0, microsecond=0)


def trades_fechados(deals: list[dict]) -> list[dict]:
    """Agrupa deals por posição. Um trade = posição com pelo menos uma saída."""
    pos: dict[int, dict] = {}
    for d in sorted(deals, key=lambda x: x["time"]):
        p = pos.setdefault(d["position_id"], {"position_id": d["position_id"], "symbol": d["symbol"],
                                              "resultado": 0.0, "abertura": None, "fechamento": None,
                                              "tipo": None, "volume": 0.0, "preco_entrada": None,
                                              "preco_saida": None, "bruto": 0.0, "sl": 0.0, "saiu_no_stop": False})
        p["resultado"] += d["resultado"]
        p["bruto"] += d.get("bruto", d["resultado"])
        if d["entrada"] == "in":
            p["abertura"] = p["abertura"] or d["time"]
            p["tipo"] = p["tipo"] or d["tipo"]
            p["volume"] += d["volume"]
            p["preco_entrada"] = p["preco_entrada"] or d["preco"]
            p["sl"] = p["sl"] or d.get("sl", 0.0)
        else:
            p["fechamento"] = d["time"]
            p["preco_saida"] = d["preco"]
            p["saiu_no_stop"] = p["saiu_no_stop"] or d.get("no_stop", False)
    out = [p for p in pos.values() if p["fechamento"]]
    for p in out:
        p["custo"] = round(p["resultado"] - p["bruto"], 2)
        p["resultado"], p["bruto"] = round(p["resultado"], 2), round(p["bruto"], 2)
    return sorted(out, key=lambda p: p["fechamento"])


# ---------------- sessões: o dia dividido em partes, cada uma com a sua contagem
SESSOES_PATH = CONFIG_PATH.parent / "sessoes.json"      # {"2026-12-16": [início da 2ª, início da 3ª...]}
FORA_PATH = CONFIG_PATH.parent / "fora_da_analise.json"  # {"position_id": quando foi tirado}


def inicios(ini_dia: datetime) -> list[int]:
    """Começo de cada sessão do dia. A 1ª começa com o dia."""
    t0 = int(ini_dia.timestamp())
    return [t0, *sorted(t for t in guarda.ler(SESSOES_PATH, {}).get(f"{ini_dia:%Y-%m-%d}", []) if t > t0)]


def n_sessao(ts: int, com: list[int]) -> int:
    """Em qual sessão (1, 2...) cai um horário."""
    return max(1, sum(1 for t in com if ts >= t))


def _seguidas(trades: list[dict]) -> int:
    n = 0
    for t in reversed(trades):
        if t["resultado"] >= 0:
            break
        n += 1
    return n


def _placar(trades: list[dict]) -> dict:
    return {"trades": len(trades), "ganhos": sum(1 for t in trades if t["resultado"] > 0), "perdas": sum(1 for t in trades if t["resultado"] < 0)}


def _pode_nova(atual: dict, total: int, cfg: dict, posicoes: list, dia_parou: str | None) -> dict:
    """Se dá para abrir outra sessão agora. `avisa`: dá, mas pede um segundo clique."""
    if dia_parou:
        return {"ok": False, "motivo": dia_parou}
    if total >= cfg["max_sessoes_dia"]:
        return {"ok": False, "motivo": f"Você já usou as {total} sessões de hoje do seu plano." if total > 1 else "Seu plano tem uma sessão por dia."}
    if not atual["trades"]:
        return {"ok": False, "motivo": "A sessão atual ainda não tem trade fechado."}
    if posicoes:
        return {"ok": False, "motivo": "Feche as posições abertas antes: o resultado delas é desta sessão."}
    avisa = None
    if atual["pl"] <= -atual["limite_perda"]:
        avisa = "Esta sessão acabou no loss. Voltar logo depois costuma ser para recuperar."
    elif atual["perdas_seguidas"] >= cfg["max_perdas_seguidas"]:
        avisa = f"Esta sessão acabou com {atual['perdas_seguidas']} perdas seguidas."
    return {"ok": True, "avisa": avisa}


def nova_sessao(feed, confirma: bool = False) -> None:
    r = resumo(feed)
    p = r["nova_sessao"]
    if not p["ok"]:
        raise ValueError(p["motivo"])
    if p["avisa"] and not confirma:
        raise ValueError(p["avisa"] + " Confirme para abrir outra.")
    with guarda._lock:
        d, k = guarda.ler(SESSOES_PATH, {}), f"{datetime.now(TZ):%Y-%m-%d}"
        # o relógio da corretora pode estar segundos à frente: o último trade fica sempre na sessão anterior
        d.setdefault(k, []).append(max(int(time.time()), max(t["fechamento"] for t in r["trades_hoje"]) + 1))
        guarda.gravar(SESSOES_PATH, json.dumps(d, indent=1))


def desfazer_sessao(feed) -> None:
    """Junta a sessão atual com a anterior. Só enquanto ela está vazia, para não apagar uma contagem de verdade."""
    r = resumo(feed)
    if len(r["sessoes"]) < 2:
        raise ValueError("Não há sessão nova para desfazer.")
    if r["sessao"]["trades"] or r["posicoes"]:
        raise ValueError("Esta sessão já tem operação: não dá mais para desfazer.")
    with guarda._lock:
        d, k = guarda.ler(SESSOES_PATH, {}), f"{datetime.now(TZ):%Y-%m-%d}"
        d[k] = sorted(d.get(k, []))[:-1]
        guarda.gravar(SESSOES_PATH, json.dumps(d, indent=1))


# ---------------- trades de teste: continuam no MT5, mas saem das contas de análise do painel
def fora() -> set[int]:
    return {int(k) for k in guarda.ler(FORA_PATH, {})}


def marcar_fora(ids: list[int], tirar: bool) -> int:
    with guarda._lock:
        d = guarda.ler(FORA_PATH, {})
        for i in ids:
            if tirar:
                d.setdefault(str(int(i)), int(time.time()))
            else:
                d.pop(str(int(i)), None)
        guarda.gravar(FORA_PATH, json.dumps(d, indent=1))
    return len(d)


def resumo(feed) -> dict:
    cfg = load_config()
    conta = feed.account() or {}
    agora = datetime.now(TZ)
    ini_dia = _inicio_dia(agora)
    ini_sem = ini_dia - timedelta(days=ini_dia.weekday())
    deals = feed.deals_since(int(ini_sem.timestamp()))
    ts_dia = int(ini_dia.timestamp())

    # realizado = soma de todos os deals (inclui comissão das entradas)
    real_dia = round(sum(d["resultado"] for d in deals if d["time"] >= ts_dia), 2)
    real_sem = round(sum(d["resultado"] for d in deals), 2)
    tirados = fora()
    trades_sem = trades_fechados(deals)
    trades_dia = [t for t in trades_sem if t["fechamento"] >= ts_dia]
    # teste tirado da análise não gasta o limite da semana; o de hoje ainda conta até o dia acabar, senão bastava tirar para fugir do limite
    de_hoje = {t["position_id"] for t in trades_dia}
    teste_sem = round(sum(d["resultado"] for d in deals if d["position_id"] in tirados and d["position_id"] not in de_hoje), 2)
    trades_sem = [t for t in trades_sem if t["position_id"] not in tirados or t["position_id"] in de_hoje]

    saldo = conta.get("saldo", 0.0)
    aberto = conta.get("lucro_aberto", 0.0)
    base_dia = saldo - real_dia or 1.0          # saldo no início do dia
    base_sem = saldo - real_sem or 1.0
    pl_dia = real_dia + aberto
    pl_sem = real_sem - teste_sem + aberto

    limite_perda = base_dia * cfg["stop_loss_dia_pct"] / 100
    meta = base_dia * cfg["stop_win_dia_pct"] / 100
    limite_sem = base_sem * cfg["stop_loss_semana_pct"] / 100
    risco_trade = base_dia * cfg["risco_por_trade_pct"] / 100
    limite_ses = base_dia * cfg["stop_loss_sessao_pct"] / 100

    com = inicios(ini_dia)
    sessoes = []
    for i, t0 in enumerate(com):
        t1 = com[i + 1] if i + 1 < len(com) else None
        ts = [t for t in trades_dia if t["fechamento"] >= t0 and (t1 is None or t["fechamento"] < t1)]
        pl = sum(d["resultado"] for d in deals if d["time"] >= t0 and (t1 is None or d["time"] < t1)) + (aberto if t1 is None else 0)
        sessoes.append({"n": i + 1, "inicio": t0, "fim": t1, "pl": round(pl, 2), **_placar(ts), "perdas_seguidas": _seguidas(ts),
                        "limite_perda": round(limite_ses, 2), "meta": round(meta, 2)})
    ses = sessoes[-1]
    seguidas, varias = ses["perdas_seguidas"], len(sessoes) > 1
    # quanto ainda posso perder: vale o que for menor, o da sessão ou o do dia
    folga = min(limite_perda + min(pl_dia, 0), limite_ses + min(ses["pl"], 0))
    risco_trade = max(0.0, min(risco_trade, folga))

    bloqueios = []
    if pl_dia <= -limite_perda:
        bloqueios.append("Stop loss diário atingido. Encerre o dia.")
    if pl_sem <= -limite_sem:
        bloqueios.append("Stop loss semanal atingido. Pare até segunda.")
    dia_parou = bloqueios[0] if bloqueios else None         # loss do dia ou da semana: nem outra sessão
    if not dia_parou and ses["pl"] <= -limite_ses:
        bloqueios.append("Stop loss da sessão atingido.")
    if ses["trades"] >= cfg["max_trades_dia"]:
        bloqueios.append(f"Máximo de {cfg['max_trades_dia']} trades {'na sessão' if varias else 'no dia'} atingido.")
    if seguidas >= cfg["max_perdas_seguidas"]:
        bloqueios.append(f"{seguidas} perdas seguidas. Pausa obrigatória.")
    if bloqueios:
        status = "BLOQUEADO"
    elif ses["pl"] >= meta:
        status = "META"
    else:
        status = "LIBERADO"

    posicoes = feed.positions()
    risco.lembrar_stops(posicoes)
    return {
        "atualizado": int(time.time()),
        "config": cfg,
        "conta": conta,
        "status": status,
        "bloqueios": bloqueios,
        "dia": {
            "base": round(base_dia, 2), "realizado": real_dia, "aberto": round(aberto, 2),
            "pl": round(pl_dia, 2), "pl_pct": round(pl_dia / base_dia * 100, 2),
            "limite_perda": round(limite_perda, 2), "meta": round(meta, 2),
            **_placar(trades_dia),
            "perdas_seguidas": seguidas,
            "risco_por_trade": round(risco_trade, 2),
        },
        "sessao": ses, "sessoes": sessoes, "nova_sessao": _pode_nova(ses, len(sessoes), cfg, posicoes, dia_parou),
        "semana": {"pl": round(pl_sem, 2), "pl_pct": round(pl_sem / base_sem * 100, 2),
                   "limite_perda": round(limite_sem, 2), "trades": len(trades_sem)},
        "posicoes": posicoes,
        "cabe": risco.cabe(feed, (posicoes or trades_sem[::-1] or [{"symbol": "EURUSD"}])[0]["symbol"], saldo),
        "risco_aberto": risco.aberto(feed, posicoes, conta, base_dia, cfg),
        "trades_hoje": [{**t, "diario": load_diario().get(str(t["position_id"])), "fora": t["position_id"] in tirados, "sessao": n_sessao(t["fechamento"], com)} for t in trades_dia[::-1]],
    }


DIARIO_PATH = CONFIG_PATH.parent / "diario.json"
SETUPS_DIARIO = ["S1 H2/L2 pullback", "S1 H1/L1 canal estreito", "S2 1º toque na EMA", "S4 falha de rompimento",
                 "S4 2ª falha de rompimento", "S3 rompimento + follow-through", "S5 cunha / bandeira final",
                 "S6 reversão maior (MTR)", "S7 topo/fundo duplo", "Discricionário / outro"]


def load_diario() -> dict:
    return guarda.ler(DIARIO_PATH, {})


def save_diario_entry(position_id: int, entrada: dict) -> dict:
    d = load_diario()
    setup = str(entrada.get("setup", ""))[:60]
    if setup and setup not in SETUPS_DIARIO:
        raise ValueError("setup desconhecido")
    d[str(position_id)] = {
        "setup": setup,
        "seguiu_plano": bool(entrada.get("seguiu_plano", True)),
        "nota": str(entrada.get("nota", ""))[:500],
        "atualizado": int(time.time()),
    }
    guarda.gravar(DIARIO_PATH, json.dumps(d, ensure_ascii=False, indent=1))
    return d[str(position_id)]


def _agrupa(trades: list[dict], chave) -> list[dict]:
    g: dict[str, list[float]] = {}
    for t in trades:
        g.setdefault(chave(t), []).append(t["resultado"])
    out = []
    for k, rs in g.items():
        ganhos, perdas = [r for r in rs if r > 0], [r for r in rs if r < 0]
        out.append({"grupo": k, "trades": len(rs), "total": round(sum(rs), 2),
                    "media": round(sum(rs) / len(rs), 2),
                    "acerto": round(len(ganhos) / len(rs), 3),
                    "profit_factor": round(sum(ganhos) / -sum(perdas), 2) if perdas else None})
    return sorted(out, key=lambda x: -x["trades"])


def bases(todos: list[dict], saldo: float, caixa: list[tuple[int, float]]) -> dict[str, float]:
    """Saldo no começo de cada dia operado, já com o depósito feito no próprio dia. `todos` inclui os tirados da análise."""
    out = {}
    for q in {_inicio_dia(datetime.fromtimestamp(t["fechamento"], TZ)) for t in todos}:
        ini, fim = int(q.timestamp()), int((q + timedelta(days=1)).timestamp())
        b = saldo - sum(t["resultado"] for t in todos if t["fechamento"] >= ini) - sum(v for h, v in caixa if h >= fim)
        if b > 0:
            out[f"{q:%Y-%m-%d}"] = round(b, 2)
    return out


def historico(feed, dias: int = 30) -> dict:
    agora = datetime.now(TZ)
    ini = _inicio_dia(agora) - timedelta(days=dias - 1)
    todos = trades_fechados(feed.deals_since(int(ini.timestamp())))
    diario, tirados, com = load_diario(), fora(), {}
    for t in todos:
        t["diario"] = diario.get(str(t["position_id"]))
        t["fora"] = t["position_id"] in tirados
        q = _inicio_dia(datetime.fromtimestamp(t["fechamento"], TZ))
        t["sessao"] = n_sessao(t["fechamento"], com.setdefault(q, inicios(q)))
    trades = [t for t in todos if not t["fora"]]
    por_dia: dict[str, dict] = {}
    for t in trades:
        k = datetime.fromtimestamp(t["fechamento"], TZ).strftime("%Y-%m-%d")
        d = por_dia.setdefault(k, {"dia": k, "pl": 0.0, "trades": 0, "ganhos": 0})
        d["pl"] = round(d["pl"] + t["resultado"], 2)
        d["trades"] += 1
        d["ganhos"] += t["resultado"] > 0
    ganhos = [t["resultado"] for t in trades if t["resultado"] > 0]
    perdas = [t["resultado"] for t in trades if t["resultado"] < 0]
    saldo, caixa = (feed.account() or {}).get("saldo", 0.0), feed.caixa_desde(int(ini.timestamp()))
    return {
        "bases": bases(todos, saldo, caixa),
        "dias": sorted(por_dia.values(), key=lambda d: d["dia"]),
        "trades": trades[::-1],
        "total": round(sum(t["resultado"] for t in trades), 2),
        "taxa_acerto": round(len(ganhos) / len(trades), 3) if trades else None,
        "ganho_medio": round(sum(ganhos) / len(ganhos), 2) if ganhos else None,
        "perda_media": round(sum(perdas) / len(perdas), 2) if perdas else None,
        "profit_factor": round(sum(ganhos) / -sum(perdas), 2) if perdas else None,
        "por_setup": _agrupa(trades, lambda t: (t["diario"] or {}).get("setup") or "Sem classificação"),
        "por_disciplina": _agrupa([t for t in trades if t["diario"]],
                                  lambda t: "Seguiu o plano" if t["diario"]["seguiu_plano"] else "Fora do plano"),
        "por_sessao": sorted(_agrupa(trades, lambda t: f"{t['sessao']}ª sessão"), key=lambda g: g["grupo"]) if any(len(c) > 1 for c in com.values()) else [],
        "fora": [t for t in todos[::-1] if t["fora"]],
        "setups_diario": SETUPS_DIARIO,
        "raiox": risco.raiox(feed, trades, load_config(), saldo, caixa, todos),
    }
