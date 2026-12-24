"""Testa o radar e os trades de cada operador no EURUSD (e no XAUUSD para os de diário)."""
import traceback

from backend import app as A
from backend import operadores as O
from backend import radar as R

for op in O.OPERADORES:
    sym = "EURUSD"
    try:
        rd = R.radar(A.feed, op, sym)
        n = 600 if op["tf"] in ("D1", "H4") else 1500
        tr = op["fn"](A.feed, sym, op["tf"], n)
        print(f"{op['emoji']} {op['nome'][:22]:22} {op['tf']:4} trades={len(tr):4} linhas={len(rd['linhas'])} series={len(rd['series'])} caixas={len(rd['caixas'])}")
        for t in rd["texto"]:
            print("     ·", t)
    except Exception:
        print(f"ERRO em {op['id']}")
        traceback.print_exc()
