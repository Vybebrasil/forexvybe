"""Boleta: envia ao MT5 a ordem que o operador clicou. Nada aqui roda sozinho.

Travas:
- desligada por padrão e ligada conta por conta: trocou de conta no MT5, desliga;
- só aceita pedido feito neste PC (ver app.py);
- cada clique tem um número único e vale por 5 segundos: não repete nem executa atrasado;
- se o MT5 não responder, NÃO tenta de novo: avisa para conferir lá.
"""
from __future__ import annotations

import json
import math
import threading
import time
from pathlib import Path

from . import guarda

DIR = Path(__file__).resolve().parent.parent / "dados"
MAGIC, VALIDADE, DESVIO = 871000, 5.0, 10      # desvio em pontos: 1 pip
_usados: dict[str, float] = {}
_trava = threading.Lock()
TXT = {10004: "O preço mudou. Clique de novo.", 10006: "A corretora recusou.", 10013: "Pedido inválido.", 10014: "Lote inválido.", 10015: "Preço inválido.",
       10016: "Stop ou take em lugar inválido.", 10017: "A conta não permite operar.", 10018: "Mercado fechado.", 10019: "Sem dinheiro suficiente para essa margem.",
       10020: "O preço mudou. Clique de novo.", 10021: "Sem preço agora.", 10024: "Pedidos demais. Espere um pouco.", 10025: "Nada mudou.",
       10026: "A corretora desligou a operação por programa.", 10027: "Ligue o botão Algo Trading no MT5.", 10029: "Perto demais do preço para mexer agora.",
       10031: "O MT5 está sem conexão.", 10036: "Essa posição já foi fechada."}


class Recusa(ValueError):
    """Nada foi enviado, ou a corretora disse não."""


def _cfg() -> dict:
    return guarda.ler(DIR / "operar.json", {})


def _liberada(feed, a) -> bool:
    """No Mac, conta real só opera se for a que o usuário liberou (backend/ponte.py)."""
    f = getattr(feed, "liberada", None)
    return f(a) if f else True


def ligar(feed, ligado: bool) -> None:
    with feed.lock:
        a = feed.mt5.account_info()
    if a is None:
        raise Recusa("O MT5 não respondeu.")
    if ligado and not _liberada(feed, a):
        raise Recusa("Esta conta real não está liberada. Nela o ForexVybe só analisa.")
    guarda.gravar(DIR / "operar.json", json.dumps({"login": a.login, "servidor": a.server} if ligado else {}))


def _ligado(a) -> bool:
    c = _cfg()
    return bool(a and c.get("login") == a.login and c.get("servidor") == a.server)


def _pip(s: str, digits: int) -> float:
    return 0.1 if s.startswith("XAU") else 0.01 if digits <= 3 else 0.0001


def estado(feed, symbol: str) -> dict:
    m = feed.mt5
    with feed.lock:
        a, t, q, i = m.account_info(), m.terminal_info(), m.symbol_info_tick(symbol), m.symbol_info(symbol)
        ords = m.orders_get(symbol=symbol) or []
        ps = m.positions_get(symbol=symbol) or []
    if not a or not i or not q:
        raise Recusa("O MT5 não respondeu.")
    return {"ligado": _ligado(a), "conta": a.login, "real": a.trade_mode == 2, "so_leitura": not _liberada(feed, a), "algo": bool(t and t.trade_allowed), "conectado": bool(t and t.connected),
            "ping_ms": round(t.ping_last / 1000) if t else None, "bid": q.bid, "ask": q.ask, "digits": i.digits, "pip": _pip(symbol, i.digits),
            "lote_min": i.volume_min, "passo": i.volume_step, "separa": a.margin_mode == 2,      # 2 = hedge: cada ordem vira uma posição própria
            "posicoes": [{"ticket": p.ticket, "dir": 1 if p.type == 0 else -1, "lote": p.volume, "entrada": p.price_open, "sl": p.sl, "tp": p.tp, "lucro": round(p.profit + p.swap, 2)} for p in ps],
            "ordens": [{"ticket": o.ticket, "dir": 1 if o.type in (2, 4, 6) else -1, "lote": o.volume_current, "preco": o.price_open, "sl": o.sl, "tp": o.tp} for o in ords]}


def _num(d: dict, k: str, obrig=True) -> float:
    try:
        v = float(d.get(k) or 0)
    except (TypeError, ValueError):
        v = math.nan
    if not math.isfinite(v) or v < 0 or (obrig and v == 0):
        raise Recusa({"lote": "Escreva o lote.", "stop_pips": "Escreva o stop em pips.", "preco": "Escreva o preço."}.get(k, f"Valor inválido: {k}"))
    return v


def _lote(i, v: float) -> float:
    n = round(v / i.volume_step)
    if abs(n * i.volume_step - v) > 1e-7 or not i.volume_min - 1e-9 <= v <= i.volume_max + 1e-9:
        raise Recusa(f"Lote inválido. O mínimo é {i.volume_min}, de {i.volume_step} em {i.volume_step}.")
    return round(n * i.volume_step, 8)


def _enche(m, i, pendente: bool) -> int:
    if pendente:
        return m.ORDER_FILLING_RETURN
    return m.ORDER_FILLING_IOC if i.filling_mode & 2 else m.ORDER_FILLING_FOK if i.filling_mode & 1 else m.ORDER_FILLING_RETURN


def montar(m, d: dict) -> dict:
    """Transforma o clique no pedido do MT5. Não envia. Chamar com feed.lock na mão."""
    acao = d.get("acao")
    if acao == "cancelar":
        o = m.orders_get(ticket=int(_num(d, "ticket")))
        if not o:
            raise Recusa("Essa ordem não existe mais.")
        return {"action": m.TRADE_ACTION_REMOVE, "order": o[0].ticket}
    if acao in ("fechar", "mudar"):
        p = m.positions_get(ticket=int(_num(d, "ticket")))
        if not p:
            raise Recusa("Essa posição já foi fechada.")
        p = p[0]
        i, q = m.symbol_info(p.symbol), m.symbol_info_tick(p.symbol)
        if not i or not q or not q.bid or not q.ask:
            raise Recusa("Sem preço agora.")
        lado = 1 if p.type == 0 else -1
        if acao == "mudar":
            sl, tp = round(_num(d, "sl", False), i.digits), round(_num(d, "tp", False), i.digits)
            if not sl and p.sl:
                raise Recusa("O ForexVybe não tira o stop de uma posição aberta.")
            ref = q.bid if lado == 1 else q.ask
            if (sl and (ref - sl) * lado <= 0) or (tp and (tp - ref) * lado <= 0):
                raise Recusa("Stop ou take do lado errado do preço.")
            return {"action": m.TRADE_ACTION_SLTP, "symbol": p.symbol, "position": p.ticket, "sl": sl, "tp": tp}
        v = _lote(i, _num(d, "lote")) if d.get("lote") is not None else p.volume
        if v > p.volume + 1e-9:
            raise Recusa("Lote maior que a posição.")
        return {"action": m.TRADE_ACTION_DEAL, "symbol": p.symbol, "position": p.ticket, "volume": v, "type": m.ORDER_TYPE_SELL if lado == 1 else m.ORDER_TYPE_BUY,
                "price": q.bid if lado == 1 else q.ask, "deviation": DESVIO, "magic": MAGIC, "comment": "ForexLin", "type_time": m.ORDER_TIME_GTC, "type_filling": _enche(m, i, False)}
    if acao != "abrir" or d.get("dir") not in (1, -1):
        raise Recusa("Pedido inválido.")
    s, lado = str(d.get("symbol")), d["dir"]
    i, q = m.symbol_info(s), m.symbol_info_tick(s)
    if not i or not q or not q.bid or not q.ask:
        raise Recusa("Sem preço agora.")
    pip, agora, pendente = _pip(s, i.digits), q.ask if lado == 1 else q.bid, d.get("preco") is not None
    e = round(_num(d, "preco"), i.digits) if pendente else agora
    stop, take = _num(d, "stop_pips") * pip, _num(d, "take_pips", False) * pip
    minimo = i.trade_stops_level * i.point
    if stop <= max(minimo, q.ask - q.bid) or stop >= e:
        raise Recusa("Stop perto demais do preço." if stop < e else "Stop longe demais.")
    if take and take <= minimo:
        raise Recusa("Take perto demais do preço.")
    if pendente and abs(e - agora) <= max(minimo, i.point):
        raise Recusa("Esse já é o preço de agora. Use Entrar agora.")
    if pendente and not 0.8 < e / agora < 1.2:
        raise Recusa("Esse preço está longe demais. Confira se digitou certo.")
    tipo = (m.ORDER_TYPE_BUY if lado == 1 else m.ORDER_TYPE_SELL) if not pendente else \
        (m.ORDER_TYPE_BUY_LIMIT if e < agora else m.ORDER_TYPE_BUY_STOP) if lado == 1 else (m.ORDER_TYPE_SELL_LIMIT if e > agora else m.ORDER_TYPE_SELL_STOP)
    return {"action": m.TRADE_ACTION_PENDING if pendente else m.TRADE_ACTION_DEAL, "symbol": s, "volume": _lote(i, _num(d, "lote")), "type": tipo, "price": e,
            "sl": round(e - lado * stop, i.digits), "tp": round(max(e + lado * take, i.point), i.digits) if take else 0.0, "deviation": DESVIO, "magic": MAGIC,
            "comment": "ForexLin", "type_time": m.ORDER_TIME_GTC, "type_filling": _enche(m, i, pendente)}


def _clique_novo(d: dict) -> None:
    n, t = str(d.get("id") or ""), d.get("quando")
    agora = time.time()
    if len(n) < 8 or not isinstance(t, (int, float)) or not -VALIDADE < agora - t / 1000 < VALIDADE:
        raise Recusa("O clique demorou demais para chegar e foi descartado. Clique de novo.")
    with _trava:
        for k in [k for k, v in _usados.items() if agora - v > 60]:
            del _usados[k]
        if n in _usados:
            raise Recusa("Esse clique já foi enviado.")
        _usados[n] = agora


def _anota(d: dict) -> None:
    try:
        with (DIR / "ordens.jsonl").open("a", encoding="utf-8") as f:
            f.write(json.dumps(d, ensure_ascii=False) + "\n")
    except OSError as e:
        print(f"[ordens] não anotei: {e}")


def enviar(feed, d: dict) -> dict:
    """Um clique, um pedido. Devolve {certeza, txt, ms}."""
    _clique_novo(d)
    m = feed.mt5
    if not feed.lock.acquire(timeout=2):
        raise Recusa("O MT5 está ocupado. Nada foi enviado.")
    try:
        a, t = m.account_info(), m.terminal_info()
        if not a or not t or not t.connected:
            raise Recusa("O MT5 está sem conexão. Nada foi enviado.")
        if not _ligado(a):
            raise Recusa("A boleta está desligada nesta conta.")
        if a.trade_mode == 2 and d.get("acao") == "abrir" and d.get("confirmado") is not True:
            raise Recusa("Em conta real, confirme a ordem antes de enviar. Nada foi enviado.")
        if not t.trade_allowed:
            raise Recusa(TXT[10027])
        p = montar(m, d)
        if time.time() - d["quando"] / 1000 > VALIDADE:
            raise Recusa("O clique demorou demais e foi descartado. Clique de novo.")
        ini = time.perf_counter()
        r = m.order_send(p)
        ms = round((time.perf_counter() - ini) * 1000)
    finally:
        feed.lock.release()
    cod = getattr(r, "retcode", None)
    _anota({"t": int(time.time()), "conta": a.login, "pedido": p, "codigo": cod, "ms": ms})
    if cod is None or cod == 10012:
        return {"certeza": False, "txt": "O MT5 não confirmou. Confira lá se a ordem entrou antes de clicar de novo.", "ms": ms}
    if cod not in (10008, 10009, 10010):
        raise Recusa(TXT.get(cod, f"A corretora recusou (código {cod})."))
    txt = {"abrir": "Ordem colocada." if d.get("preco") is not None else "Ordem executada.", "fechar": "Parte fechada." if d.get("lote") is not None else "Posição fechada.",
           "mudar": "Stop e take atualizados.", "cancelar": "Ordem cancelada."}[d["acao"]]
    return {"certeza": True, "txt": txt + (" Só uma parte do lote entrou." if cod == 10010 else ""), "preco": getattr(r, "price", 0) or None, "ms": ms}
