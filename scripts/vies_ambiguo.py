"""Mede o viés da barra ambígua (toca stop e alvo): pior caso x melhor caso."""
from backend import app as A
from backend import brooks as B

PARES = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"]
FAM = {"S1-H1": "S1-1", "S1-L1": "S1-1", "S1-H2": "S1-2", "S1-L2": "S1-2",
       "S2-C": "S2", "S2-V": "S2", "S4-C": "S4", "S4-V": "S4"}

for tf in ["H1", "M15"]:
    for g in ["scalp1R", "swing2R"]:
        res = {}
        for modo in ["stop", "alvo"]:
            B.AMBIGUO = modo
            por = {}
            for par in PARES:
                bars = A.feed.candles(par, tf, 50000)
                _, ctx = A._ctx(par, tf, len(bars))
                r = B.analyze(bars, A.TF_SECONDS[tf], A.feed.digits(par), A.feed.cost(par, bars), ctx, False, g)
                for s in r["sinais"]:
                    if s["resultado"].get("status") == "fechado":
                        por.setdefault(FAM[s["setup"]], []).append(s["resultado"]["r"])
            res[modo] = {k: sum(v) / len(v) for k, v in por.items()}
            n = {k: len(v) for k, v in por.items()}
        print(f"\n{tf} {g}: expectativa por trade (R)  pior caso -> melhor caso")
        for k in sorted(res["stop"]):
            print(f"  {k:5} n={n[k]:5}  {res['stop'][k]:+.3f}  ->  {res['alvo'][k]:+.3f}")
B.AMBIGUO = "stop"
