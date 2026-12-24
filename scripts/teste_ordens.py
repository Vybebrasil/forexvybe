"""Testa a boleta com um MT5 FALSO. Não abre o MT5 nem envia nada.   python -m scripts.teste_ordens"""
import tempfile
import threading
import time
from pathlib import Path
from types import SimpleNamespace as N

from backend import ordens as O

O.DIR = Path(tempfile.mkdtemp())


class MT5:
    def __init__(self):
        for n in ("TRADE_ACTION_DEAL TRADE_ACTION_PENDING TRADE_ACTION_SLTP TRADE_ACTION_REMOVE ORDER_FILLING_FOK ORDER_FILLING_IOC ORDER_FILLING_RETURN ORDER_TIME_GTC "
                  "ORDER_TYPE_BUY ORDER_TYPE_SELL ORDER_TYPE_BUY_LIMIT ORDER_TYPE_BUY_STOP ORDER_TYPE_SELL_LIMIT ORDER_TYPE_SELL_STOP").split():
            setattr(self, n, n)
        self.enviados, self.resp, self.login, self.algo = [], N(retcode=10009, price=1.1001), 1, True
        self.pos = [N(ticket=7, symbol="EURUSD", type=1, volume=0.1, sl=1.1050, tp=0.0)]

    def account_info(self): return N(login=self.login, server="s", trade_mode=0)
    def terminal_info(self): return N(connected=True, trade_allowed=self.algo, ping_last=1000)
    def symbol_info(self, s): return N(digits=5, point=1e-5, volume_min=0.01, volume_step=0.01, volume_max=100.0, trade_stops_level=0, filling_mode=2)
    def symbol_info_tick(self, s): return N(bid=1.1000, ask=1.1001)
    def positions_get(self, ticket=None): return [p for p in self.pos if p.ticket == ticket]
    def orders_get(self, ticket=None): return []
    def order_send(self, p): self.enviados.append(p); return self.resp


m = MT5()
F = N(mt5=m, lock=threading.Lock())
cont = 0


def clique(**k):
    global cont
    cont += 1
    return {"id": f"clique-{cont:05}", "quando": time.time() * 1000, "acao": "abrir", "symbol": "EURUSD", "dir": 1, "lote": 0.01, "stop_pips": 10, "take_pips": 20, **k}


def recusa(d, parte, chega=0):
    """Tem de recusar. chega = quantos pedidos podem ter ido à corretora (1 quando é ela quem recusa)."""
    n = len(m.enviados)
    try:
        O.enviar(F, d)
    except O.Recusa as e:
        assert parte in str(e), (parte, str(e))
        assert len(m.enviados) == n + chega, "enviou o que devia recusar"
        return
    raise AssertionError("devia recusar: " + parte)


recusa(clique(), "desligada")
O.ligar(F, True)
d = clique(); r = O.enviar(F, d); p = m.enviados[-1]
assert r["certeza"] and (p["type"], p["price"], p["sl"], p["tp"]) == ("ORDER_TYPE_BUY", 1.1001, 1.0991, 1.1021), p
recusa(d, "já foi enviado")
recusa(clique(quando=(time.time() - 9) * 1000), "demorou")
recusa(clique(stop_pips=0), "stop")
recusa(clique(stop_pips=0.5), "perto demais")
recusa(clique(lote=0.015), "Lote")
recusa(clique(lote=float("nan")), "lote")
recusa(clique(dir=0), "inválido")
recusa(clique(preco=0), "preço")
recusa(clique(preco=11.0), "longe demais")
O.enviar(F, clique(dir=-1)); p = m.enviados[-1]
assert (p["type"], p["price"], p["sl"], p["tp"]) == ("ORDER_TYPE_SELL", 1.1, 1.101, 1.098), p
for lado, preco, tipo in ((1, 1.09, "BUY_LIMIT"), (1, 1.11, "BUY_STOP"), (-1, 1.11, "SELL_LIMIT"), (-1, 1.09, "SELL_STOP")):
    O.enviar(F, clique(dir=lado, preco=preco)); assert m.enviados[-1]["type"] == "ORDER_TYPE_" + tipo
O.enviar(F, clique(acao="fechar", ticket=7, lote=None)); p = m.enviados[-1]
assert (p["type"], p["position"], p["volume"], p["price"]) == ("ORDER_TYPE_BUY", 7, 0.1, 1.1001), p
recusa(clique(acao="fechar", ticket=7, lote=0), "lote")
recusa(clique(acao="fechar", ticket=7, lote=0.2), "maior")
recusa(clique(acao="fechar", ticket=99), "já foi fechada")
recusa(clique(acao="mudar", ticket=7, sl=0, tp=0), "não tira o stop")
recusa(clique(acao="mudar", ticket=7, sl=1.09, tp=0), "lado errado")
O.enviar(F, clique(acao="mudar", ticket=7, sl=1.1030, tp=1.09)); assert m.enviados[-1]["sl"] == 1.103
m.resp = N(retcode=10019); recusa(clique(), "dinheiro", 1)
m.resp = None; r = O.enviar(F, clique()); assert not r["certeza"]
m.resp = N(retcode=10009)
m.algo = False; recusa(clique(), "Algo Trading"); m.algo = True
m.login = 2; recusa(clique(), "desligada"); m.login = 1
F.lock.acquire(); recusa(clique(), "ocupado"); F.lock.release()
print("TUDO OK,", len(m.enviados), "pedidos no MT5 falso")
