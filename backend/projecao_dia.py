"""Projeção: os mesmos gatilhos e stops do robô, com a busca de take e loss do dia (e o lote) escolhidos pelo usuário.

O dia vai de 18h a 18h de Brasília (21h UTC), antes do spread da virada. Cada operação recebe uma parte igual do take e do loss do dia.
Sai no loss, no take ou às 18h; a saída original do robô não é usada, só comparada. Vela que toca os dois conta como loss."""
from __future__ import annotations

import bisect
import math
import random
import threading
import time

from . import operadores as OP
from .feed import TF_SECONDS

VIRA = 21 * 3600          # 18h de Brasília em UTC
_cache: dict[str, dict] = {}
_trava = threading.Lock()


def _dados(feed, op_id) -> dict:
    """Trades do robô e velas para refazer a saída. Guardado por 1 hora: mudar os campos responde na hora."""
    with _trava:
        c = _cache.get(op_id)
        if c and time.time() - c["t"] < 3600:
            return c
        op = OP.POR_ID[op_id]
        tfv = "M5" if op["tf"] in ("M1", "M5") else "M15"
        n = 185 * 86400 * 5 // 7 // TF_SECONDS[tfv] + 200
        velas, trades = {}, []
        for ativo in op["ativos"]:
            try:
                tr = op["fn"](feed, ativo, op["tf"], min(op["n_cv"], 185 * 86400 * 5 // 7 // TF_SECONDS[op["tf"]] + 600))
                b = feed.candles(ativo, tfv, n)
            except Exception as e:
                print(f"[projecao] {op_id} {ativo}: {e}")
                continue
            sp = OP._spec(feed, ativo)
            if not b or not sp:
                continue
            velas[ativo] = {"b": b, "t": [x["time"] for x in b], "custo": feed.cost(ativo, b), "sp": sp}
            trades += [{**t, "ativo": ativo} for t in tr if t["status"] == "fechado" and t["entrada_t"] >= b[0]["time"] and abs(t["entrada"] - t["stop"]) > 0]
        ordem = {a: i for i, a in enumerate(op["ativos"])}
        trades.sort(key=lambda t: (t["entrada_t"], ordem[t["ativo"]]))
        c = {"t": time.time(), "velas": velas, "trades": trades, "seg": TF_SECONDS[op["tf"]]}
        if velas:
            _cache[op_id] = c
        return c


def _dia(ts: int) -> int:
    return (ts - VIRA) // 86400


def _sai(v, t, seg, d_loss, d_take, prot=0.0) -> tuple[float, int, str] | None:
    """(movimento a favor em preço, hora, motivo). d_loss e d_take são distâncias em preço a partir da entrada.
    prot: fração do caminho até o take; chegando lá, o stop vai para a entrada e vale a partir da vela seguinte."""
    b, e, d = v["b"], t["entrada"], t["dir"]
    i0 = bisect.bisect_left(v["t"], t["entrada_t"])
    fim = (_dia(t["entrada_t"]) + 1) * 86400 + VIRA
    if i0 >= len(b) or b[i0]["time"] >= fim:
        return None
    k = i0
    while k < len(b) and b[k]["time"] < t["entrada_t"] + seg and not b[k]["low"] <= e <= b[k]["high"]:
        k += 1                                     # a entrada pode ter sido no meio da vela do robô
    if k >= len(b) or b[k]["time"] >= t["entrada_t"] + seg:
        k = i0
    ult, protegido = k, False
    for i in range(k, len(b)):
        x = b[i]
        if x["time"] >= fim:
            break
        ult = i
        contra = (e - x["low"]) if d == 1 else (x["high"] - e)
        favor = (x["high"] - e) if d == 1 else (e - x["low"])
        if protegido and contra >= 0:
            return min(0.0, (x["open"] - e) * d), x["time"], "zero"                  # com gap, sai na abertura
        if contra >= d_loss:
            abre = (e - x["open"]) * d
            return -(d_loss if i == k else max(d_loss, abre)), x["time"], "loss"     # com gap, sai na abertura
        if favor >= d_take:
            return d_take, x["time"], "take"
        if prot and not protegido and favor >= prot * d_take:
            protegido = True
            if (x["close"] - e) * d <= 0:                  # fechou do lado errado: o stop na entrada já pegou
                return 0.0, x["time"], "zero"
    return (b[ult]["close"] - e) * d, b[ult]["time"], "18h"


def _roda(D, take, loss, n, lote_fixo, desde, do_robo=False, prot=0.0) -> dict:
    """take e loss em fração da banca do começo do dia."""
    banca = pico = OP.BANCA_INICIAL
    dd, dias, lista, fora = 0.0, [], [], 0
    por_dia: dict[int, list] = {}
    for t in D["trades"]:
        if t["entrada_t"] >= desde:
            por_dia.setdefault(_dia(t["entrada_t"]), []).append(t)
    quebrou = None
    for dia in sorted(por_dia):
        ini, res, feitos, motivos = banca, 0.0, 0, []
        for t in por_dia[dia]:
            if feitos >= n:
                break
            v = D["velas"][t["ativo"]]
            sp, custo, dist = v["sp"], v["custo"], abs(t["entrada"] - t["stop"])
            teto = math.floor(ini * sp["alav"] / (t["entrada"] * sp["preco"]) / sp["passo"] + 1e-9) * sp["passo"]
            m_loss, m_take = ini * loss / n, ini * take / n              # dinheiro de cada operação
            if lote_fixo:
                lote = lote_fixo
                d_loss = min(dist, m_loss / (lote * sp["preco"]) - custo)    # o loss do dia pode cortar antes do stop do robô
                d_take = m_take / (lote * sp["preco"]) + custo
            else:
                lote = math.floor(m_loss / ((dist + custo) * sp["preco"]) / sp["passo"] + 1e-9) * sp["passo"]
                d_loss, d_take = dist, (dist + custo) * take / loss + custo
            if lote < sp["min"] - 1e-9 or lote > teto + 1e-9 or d_loss <= 0:
                fora += 1
                continue
            if do_robo:
                mov, quando, mot = t["r"] * dist + custo, t["saida_t"] or t["entrada_t"], "robô"
            else:
                s = _sai(v, t, D["seg"], d_loss, d_take, prot)
                if s is None:
                    fora += 1
                    continue
                mov, quando, mot = s
            lucro = (mov - custo) * lote * sp["preco"]
            feitos += 1
            res += lucro
            motivos.append(mot)
            lista.append({"ativo": t["ativo"], "dir": t["dir"], "entrada_t": t["entrada_t"], "saida_t": quando, "entrada": t["entrada"], "lote": round(lote, 2),
                          "lucro": round(lucro, 2), "motivo": mot, "risco": round((d_loss + custo) * lote * sp["preco"], 2)})
        if not feitos:
            continue
        banca = max(0.0, ini + res)
        pico = max(pico, banca)
        dd = min(dd, banca / pico - 1)
        dias.append({"t": (dia + 1) * 86400, "res": round(res, 2), "pct": round(res / ini * 100, 2), "banca": round(banca, 2),
                     "fim": "take" if all(m == "take" for m in motivos) else "loss" if all(m == "loss" for m in motivos) else "meio"})
        for x in lista[-feitos:]:
            x["banca"] = round(banca, 2)
        if banca < 1:
            banca, quebrou = 0.0, dias[-1]["t"]
            break
    seq = pior = 0
    for x in dias:
        seq = seq + 1 if x["res"] < 0 else 0
        pior = max(pior, seq)
    lotes = [x["lote"] for x in lista]
    return {"banca": round(banca, 2), "max_dd_pct": round(dd * 100, 1), "dias": dias, "trades": lista, "fora": fora, "zeros": sum(x["motivo"] == "zero" for x in lista), "quebrou_em": quebrou,
            "dias_take": sum(x["fim"] == "take" for x in dias), "dias_loss": sum(x["fim"] == "loss" for x in dias), "dias_meio": sum(x["fim"] == "meio" for x in dias),
            "dias_ganhos": sum(x["res"] > 0 for x in dias), "seguidos": pior, "lote_de": min(lotes, default=None), "lote_ate": max(lotes, default=None)}


def _sorteio(pcts, vezes=1000) -> dict | None:
    """Os mesmos dias sorteados de novo, com repetição: mostra quanto do resultado foi a ordem e a sorte."""
    if len(pcts) < 15:
        return None
    rnd, fins, metade = random.Random(7), [], 0
    for _ in range(vezes):
        b = pico = 100.0
        caiu = False
        for p in rnd.choices(pcts, k=len(pcts)):
            b = max(0.0, b * (1 + p / 100))
            pico = max(pico, b)
            caiu = caiu or b <= pico * 0.5
        fins.append(b)
        metade += caiu
    fins.sort()
    return {"ruim": round(fins[vezes // 10], 2), "meio": round(fins[vezes // 2], 2), "bom": round(fins[vezes * 9 // 10], 2),
            "perde_pct": round(sum(f < 100 for f in fins) / vezes * 100), "metade_pct": round(metade / vezes * 100)}


def projetar(feed, op_id, take, loss, n, lote, dias, prot=0.0) -> dict:
    D = _dados(feed, op_id)
    desde = time.time() - dias * 86400
    a = _roda(D, take / 100, loss / 100, n, lote, desde, prot=prot / 100)
    o = _roda(D, take / 100, loss / 100, n, lote, desde, True)
    a["sorteio"] = _sorteio([x["pct"] for x in a["dias"]])
    a["trades"] = a["trades"][::-1][:120]
    a["robo"] = {k: o[k] for k in ("banca", "max_dd_pct", "quebrou_em")}
    if prot:
        s = _roda(D, take / 100, loss / 100, n, lote, desde)
        a["sem"] = {k: s[k] for k in ("banca", "max_dd_pct", "quebrou_em")}
    a["sinais"] = sum(t["entrada_t"] >= desde for t in D["trades"])
    return a
