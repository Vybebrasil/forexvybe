"""Robustez do trend following no ouro (sem escolher o melhor parâmetro).

1. Outros metais: XAGUSD (prata) e XAUEUR (ouro em euro) com os parâmetros clássicos.
2. Vizinhança de parâmetros no XAUUSD: se só o valor clássico funciona, é sorte.
   Critério: a maioria (>= 70%) da grade precisa ser positiva nos dois períodos.
"""
from itertools import product

from backend import app as A
from backend import tendencia as T


def exp(tr):
    return (round(sum(t["r"] for t in tr) / len(tr), 3), len(tr)) if tr else (None, 0)


def split(bars, tr):
    corte = bars[0]["time"] + 0.6 * (bars[-1]["time"] - bars[0]["time"])
    return exp([t for t in tr if t["entrada_t"] < corte]), exp([t for t in tr if t["entrada_t"] >= corte])


print("== Outros metais (parâmetros clássicos)")
for s in ["XAUUSD", "XAGUSD", "XAUEUR"]:
    bars = A.feed.candles(s, "D1", 10000)
    c = A.feed.cost(s, bars)
    for nome, fn in T.ESTRATEGIAS.items():
        (ei, ni), (eo, no) = split(bars, fn(bars, c))
        print(f"  {s:7} {nome:15} IS {ei} (n={ni:3})  OOS {eo} (n={no:3})")

bars = A.feed.candles("XAUUSD", "D1", 10000)
c = A.feed.cost("XAUUSD", bars)

print("\n== Vizinhança Donchian no XAUUSD (entrada x saída x stop ATR)")
res = []
for ent, sai, st in product([40, 55, 70], [15, 20, 25], [1.5, 2.0, 3.0]):
    (ei, _), (eo, _) = split(bars, T.donchian(bars, c, ent, sai, st))
    res.append((ent, sai, st, ei, eo))
    print(f"  {ent}/{sai} stop {st}: IS {ei}  OOS {eo}")
ok = sum(1 for r in res if (r[3] or -1) > 0 and (r[4] or -1) > 0)
print(f"  positivas nos dois períodos: {ok}/{len(res)} ({ok / len(res):.0%})")

print("\n== Vizinhança EMA no XAUUSD (rápida/lenta x stop ATR)")
res2 = []
for (f, l), st in product([(20, 100), (30, 150), (50, 200), (75, 250), (100, 300)], [2.0, 3.0, 4.0]):
    (ei, ni), (eo, no) = split(bars, T.ema_cross(bars, c, f, l, st))
    res2.append((f, l, st, ei, eo))
    print(f"  {f}/{l} stop {st}: IS {ei} (n={ni})  OOS {eo} (n={no})")
ok2 = sum(1 for r in res2 if (r[3] or -1) > 0 and (r[4] or -1) > 0)
print(f"  positivas nos dois períodos: {ok2}/{len(res2)} ({ok2 / len(res2):.0%})")
