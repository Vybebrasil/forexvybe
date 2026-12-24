"""Teste da gestão de banca e do diário com uma conta FALSA (não toca no MT5 nem nos seus dados)."""
import tempfile
import time
from pathlib import Path

from backend import gestao as G


class FeedFalso:
    def __init__(self, deals, saldo=1000.0, aberto=0.0):
        self.deals, self.saldo, self.aberto = deals, saldo, aberto

    def account(self):
        return {"saldo": self.saldo, "patrimonio": self.saldo + self.aberto, "lucro_aberto": self.aberto,
                "margem": 0, "margem_livre": self.saldo, "moeda": "USD", "alavancagem": 100}

    def deals_since(self, ts):
        return [d for d in self.deals if d["time"] >= ts]

    def positions(self):
        return []

    def caixa_desde(self, ts):
        return []

    def valores(self, symbol):
        return {}


def deal(pid, t, entrada, resultado, tipo="compra"):
    return {"time": t, "symbol": "EURUSD", "tipo": tipo, "entrada": entrada, "volume": 0.1,
            "preco": 1.1, "position_id": pid, "resultado": resultado, "comentario": ""}


tmp = Path(tempfile.mkdtemp())
G.CONFIG_PATH = tmp / "config.json"
G.DIARIO_PATH = tmp / "diario.json"
agora = int(time.time())

# 3 perdas seguidas hoje de US$ 8 (+ comissão) -> deve bloquear por perdas seguidas
deals = []
for i in range(3):
    deals += [deal(i + 1, agora - 3000 + i * 600, "in", -0.6), deal(i + 1, agora - 2900 + i * 600, "out", -8.0)]
r = G.resumo(FeedFalso(deals, saldo=1000 - 25.8))
assert r["dia"]["trades"] == 3 and r["dia"]["perdas_seguidas"] == 3, r["dia"]
assert r["status"] == "BLOQUEADO" and any("perdas seguidas" in b for b in r["bloqueios"]), r
print("OK bloqueio por perdas seguidas:", r["bloqueios"])

# stop loss diário: perda aberta grande
r = G.resumo(FeedFalso([], saldo=1000, aberto=-31))
assert r["status"] == "BLOQUEADO" and "Stop loss diário" in r["bloqueios"][0], r
assert r["dia"]["risco_por_trade"] == 0.0
print("OK stop loss diário; risco por trade zerado:", r["dia"]["risco_por_trade"])

# folga: perdeu 2,5% -> risco por trade limitado ao que falta (0,5% = US$ 5)
r = G.resumo(FeedFalso([], saldo=1000, aberto=-25))
assert r["status"] == "LIBERADO" and r["dia"]["risco_por_trade"] == 5.0, r["dia"]
print("OK risco limitado pela folga do dia:", r["dia"]["risco_por_trade"])

# meta
r = G.resumo(FeedFalso([], saldo=1000, aberto=45))
assert r["status"] == "META", r["status"]
print("OK meta batida")

# diário
G.save_diario_entry(1, {"setup": "S4 falha de rompimento", "seguiu_plano": True, "nota": "teste"})
G.save_diario_entry(2, {"setup": "S4 falha de rompimento", "seguiu_plano": False})
h = G.historico(FeedFalso(deals), 30)
ps = {g["grupo"]: g for g in h["por_setup"]}
assert ps["S4 falha de rompimento"]["trades"] == 2 and ps["Sem classificação"]["trades"] == 1, ps
assert {g["grupo"] for g in h["por_disciplina"]} == {"Seguiu o plano", "Fora do plano"}
try:
    G.save_diario_entry(3, {"setup": "inventado"})
    raise AssertionError("aceitou setup inválido")
except ValueError:
    pass
print("OK diário por setup e disciplina:", [(g["grupo"], g["trades"], g["total"]) for g in h["por_setup"]])
print("TUDO OK")
