"""Perfil de quem opera: hábitos que se repetem e conselhos do dia. Tudo sai dos trades fechados da conta; nada é palpite sobre o mercado."""
from __future__ import annotations

import statistics
from datetime import datetime, timedelta

from . import gestao, risco
from .revisao import AUMENTOU_PIPS, POS_PERDA_MIN as PRESSA_MIN

DIAS = 120
POUCO, BOM = 30, 100  # com quantos trades o perfil começa a valer
# do mais grave para o menos grave: é a ordem dos conselhos
HABITOS = {"semstop": "Operou sem stop", "lote_sobe": "Aumentou o lote logo depois de perder", "aumentou": "Aumentou a posição no prejuízo",
           "limite": "Passou do máximo de trades", "pressa": f"Voltou em até {PRESSA_MIN} min depois de perder", "contra": "Comprado e vendido ao mesmo tempo"}
CONSELHO = {
    "semstop": "Coloque o stop junto com a ordem, no ponto do gráfico em que a sua ideia deixa de valer.",
    "lote_sobe": "Decida o lote antes de começar a sessão. Se for mudar, que o motivo esteja no gráfico, não na perda que acabou de acontecer.",
    "aumentou": "Antes de entrar, decida se vai fazer uma ou mais entradas e onde fica o stop de todas juntas. Entrada nova no prejuízo, sem isso combinado, aumenta o risco.",
    "limite": "Ao chegar no máximo, encerre a sessão e olhe o que fez. Se o número não serve para você, mude no plano antes de operar, não durante.",
    "pressa": "Depois de uma perda, escreva em uma linha por que a próxima entrada vale. Se não conseguir escrever, ainda não é entrada.",
    "contra": "Se a ideia mudou, feche a primeira antes de abrir a contrária. Com as duas abertas, uma anula a outra e você paga duas comissões.",
}


def _n(q: int, s: str = "trade") -> str:
    return f"{q} {s}{'' if q == 1 else 's'}"


def _us(v: float) -> str:
    return ("−" if v < 0 else "") + "US$ " + f"{abs(v):.2f}".replace(".", ",")


def _soma(ts: list[dict]) -> float:
    return round(sum(t["resultado"] for t in ts), 2)


def _marcar(trades: list[dict], max_trades: int, valores: dict) -> None:
    """Põe em cada trade os hábitos que aparecem nele. `trades` em ordem de abertura."""
    vistos, inicios = risco._vistos(), {}
    for i, t in enumerate(trades):
        v = valores[t["symbol"]]
        longe = AUMENTOU_PIPS * v["pip"] if v else 0
        h, s, antes = set(), 1 if t["tipo"] == "compra" else -1, trades[:i]
        if not (t["sl"] or vistos.get(str(t["position_id"])) or t["saiu_no_stop"]):
            h.add("semstop")
        perdas = [a for a in antes if a["resultado"] < 0 and 0 <= t["abertura"] - a["fechamento"] <= PRESSA_MIN * 60]
        if perdas:
            h.add("pressa")
            if t["volume"] > max(perdas, key=lambda a: a["fechamento"])["volume"] + 1e-9:
                h.add("lote_sobe")
        abertos = [a for a in antes if a["symbol"] == t["symbol"] and a["fechamento"] > t["abertura"]]
        if any(a["tipo"] != t["tipo"] for a in abertos):
            h.add("contra")
        if any(a["tipo"] == t["tipo"] and (a["preco_entrada"] - t["preco_entrada"]) * s > longe for a in abertos):
            h.add("aumentou")
        q = gestao._inicio_dia(datetime.fromtimestamp(t["abertura"], gestao.TZ))
        com = inicios.setdefault(q, gestao.inicios(q))
        de = com[gestao.n_sessao(t["abertura"], com) - 1]
        if sum(1 for a in antes if a["abertura"] >= de) >= max_trades:
            h.add("limite")
        t["habitos"] = h


def _fato(h: str, ts: list[dict], total: int) -> str:
    q, v = len(ts), _soma(ts)
    if h == "semstop":
        return f"{_n(q)} de {total} sem stop visto na conta."
    txt = {"lote_sobe": f"{_n(q)} com lote maior do que o da perda que tinha acabado de fechar.",
           "aumentou": f"{_n(q)} no mesmo lado, com a posição anterior ainda perdendo.",
           "limite": f"{_n(q)} depois do máximo que você colocou no plano.",
           "pressa": f"{_n(q)} em até {PRESSA_MIN} minutos depois de uma perda.",
           "contra": f"{_n(q)} abertos com outro no sentido contrário, no mesmo par."}[h]
    txt += f" Resultado: {_us(v)}."
    pior = min(t["resultado"] for t in ts)
    if q > 1 and v > 0 > pior:
        txt += f" No total deu lucro, mas o pior perdeu {_us(-pior)}."
    elif v > 0:
        txt += " Desta vez deu lucro, mas poucos trades não provam que funciona."
    return txt


def _conselhos(ts: list[dict], por_habito: dict, n_dias: int) -> tuple[list[dict], list[str]]:
    """Até 3 conselhos do dia, do mais grave para o menos grave, e o que foi bem."""
    out = []
    for h, nome in HABITOS.items():
        meus = [t for t in ts if h in t["habitos"]]
        if h == "pressa" and any(c["id"] == "lote_sobe" for c in out):
            continue                                   # é o mesmo momento: um conselho só
        if meus:
            d = por_habito[h]["dias"]
            out.append({"id": h, "titulo": nome, "fato": _fato(h, meus, len(ts)), "conselho": CONSELHO[h],
                        "repete": f"Aconteceu em {d} dos seus {n_dias} dias." if d > 1 else None})
    vols = sorted({t["volume"] for t in ts})
    if len(vols) > 1 and vols[-1] >= 2 * vols[0]:
        g, p = [t for t in ts if t["volume"] >= 2 * vols[0]], [t for t in ts if t["volume"] < 2 * vols[0]]
        if _soma(g) * _soma(p) < 0 or abs(_soma(g)) > 3 * abs(_soma(p)):
            out.append({"id": "tamanho", "titulo": "O resultado veio do tamanho do lote", "repete": None,
                        "fato": f"{_n(len(g))} com lote maior: {_us(_soma(g))}. {_n(len(p))} com lote menor: {_us(_soma(p))}.",
                        "conselho": "Compare os trades em pips, não em dólar. É o que mostra se a leitura foi boa; o lote só aumenta o que já aconteceu."})
    bruto, custo = sum(t["bruto"] for t in ts), -sum(t["custo"] for t in ts)
    if bruto > 0 and custo >= .25 * bruto:
        out.append({"id": "custo", "titulo": "O custo pesou", "repete": None, "fato": f"Comissão e swap levaram {_us(custo)} de {_us(bruto)} ganhos.",
                    "conselho": "Trade que busca poucos pips paga proporcionalmente mais. Antes de entrar, veja na boleta quantos pips só pagam o custo."})
    bem = []
    if not any("semstop" in t["habitos"] for t in ts):
        bem.append("Todos os trades tinham stop." if len(ts) > 1 else "O trade tinha stop.")
    if any(t["resultado"] < 0 for t in ts) and not any("pressa" in t["habitos"] for t in ts):
        bem.append("Você não voltou correndo depois de perder.")
    if not any("limite" in t["habitos"] for t in ts):
        bem.append("Ficou dentro do máximo de trades do seu plano.")
    return out[:3], bem


def perfil(feed, dia: str | None = None) -> dict:
    agora, cfg = datetime.now(gestao.TZ), gestao.load_config()
    ini, tirados = gestao._inicio_dia(agora) - timedelta(days=DIAS - 1), gestao.fora()
    trades = [dict(t) for t in gestao.trades_fechados(feed.deals_since(int(ini.timestamp())))
              if t["position_id"] not in tirados and t["abertura"] and t["preco_entrada"] and t["tipo"]]
    trades.sort(key=lambda t: t["abertura"])
    n = len(trades)
    if not n:
        return {"trades": 0}
    valores = {s: feed.valores(s) for s in {t["symbol"] for t in trades}}
    _marcar(trades, cfg["max_trades_dia"], valores)
    for t in trades:
        v = valores[t["symbol"]]
        t["dia"] = f"{datetime.fromtimestamp(t['fechamento'], gestao.TZ):%Y-%m-%d}"
        t["pips"] = t["resultado"] / (t["volume"] * v["tick_valor"] * v["pip"] / v["tick"]) if v else None   # já com custo
        t["min"] = (t["fechamento"] - t["abertura"]) / 60
    dias = sorted({t["dia"] for t in trades})
    habitos = {}
    for h, nome in HABITOS.items():
        meus = [t for t in trades if h in t["habitos"]]
        habitos[h] = {"id": h, "nome": nome, "trades": len(meus), "resultado": _soma(meus), "dias": len({t["dia"] for t in meus})}

    g, p = [t for t in trades if t["resultado"] > 0], [t for t in trades if t["resultado"] < 0]
    mediana = statistics.median(t["min"] for t in trades)
    ritmo = ("muito rápido" if mediana < 15 else "rápido" if mediana < 60 else "dentro do dia" if mediana < 1440 else "de vários dias")
    pares = {}
    for t in trades:
        pares[t["symbol"]] = pares.get(t["symbol"], 0) + 1
    par = max(pares, key=pares.get)
    lados = {k: {"trades": len(x), "resultado": _soma(x), "ganhos": sum(1 for t in x if t["resultado"] > 0)}
             for k in ("compra", "venda") for x in [[t for t in trades if t["tipo"] == k]]}
    com_pips = [t for t in trades if t["pips"] is not None]
    gp, pp = [t["pips"] for t in com_pips if t["pips"] > 0], [-t["pips"] for t in com_pips if t["pips"] < 0]
    mg, mp = (statistics.mean(gp) if gp else None), (statistics.mean(pp) if pp else None)
    tg, tp = (statistics.median(t["min"] for t in g) if g else None), (statistics.median(t["min"] for t in p) if p else None)
    vols = [t["volume"] for t in trades]
    do_dia = [t for t in trades if t["dia"] == (dia or f"{agora:%Y-%m-%d}")]
    conselhos, bem = _conselhos(do_dia, habitos, len(dias)) if do_dia else ([], [])
    return {
        "trades": n, "dias": len(dias), "pouco": POUCO, "bom": BOM, "fase": "esboco" if n < POUCO else "formando" if n < BOM else "firme",
        "ritmo": ritmo, "min_mediana": round(mediana, 1), "par": par, "par_n": pares[par], "pares": len(pares), "lados": lados,
        "ganhos": len(g), "perdas": len(p), "resultado": _soma(trades),
        "ganho_pips": round(mg, 1) if mg is not None else None, "perda_pips": round(mp, 1) if mp is not None else None,
        "acerto_preciso": round(100 * mp / (mg + mp)) if mg and mp else None,
        "min_ganho": round(tg, 1) if tg is not None else None, "min_perda": round(tp, 1) if tp is not None else None,
        "lote_min": min(vols), "lote_max": max(vols), "com_stop": n - habitos["semstop"]["trades"],
        "habitos": [x for x in habitos.values() if x["trades"]], "conselhos": conselhos, "bem": bem,
    }
