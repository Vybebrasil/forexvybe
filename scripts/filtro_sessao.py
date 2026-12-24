"""Testa a regra do playbook: só operar na sobreposição Londres+NY (12h-16h UTC = 09h-13h BRT).
Mostra a expectativa por família e por metade do histórico (1ª metade x 2ª metade)."""
from datetime import datetime, timezone

from backend import app as A

PARES = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"]
FAM = {"S1-H1": "S1-1", "S1-L1": "S1-1", "S1-H2": "S1-2", "S1-L2": "S1-2",
       "S2-C": "S2", "S2-V": "S2", "S4-C": "S4", "S4-V": "S4"}

for tf in ["M5", "M15", "H1"]:
    for g in ["parcial", "scalp1R", "swing2R"]:
        acc = {}
        for par in PARES:
            bars = A.feed.candles(par, tf, 50000)
            _, ctx = A._ctx(par, tf, len(bars))
            r = A.brooks.analyze(bars, A.TF_SECONDS[tf], A.feed.digits(par), A.feed.cost(par, bars), ctx, False, g)
            meio = (bars[0]["time"] + bars[-1]["time"]) / 2
            for s in r["sinais"]:
                if s["resultado"].get("status") != "fechado":
                    continue
                h = datetime.fromtimestamp(s["time"] + A.TF_SECONDS[tf], timezone.utc).hour
                if not 12 <= h < 16:
                    continue
                k = (FAM[s["setup"]], "1a" if s["time"] < meio else "2a")
                acc.setdefault(k, []).append(s["resultado"]["r"])
        print(f"\n{tf} {g} | só 12h-16h UTC")
        for fam in ["S1-1", "S1-2", "S2", "S4"]:
            a, b = acc.get((fam, "1a"), []), acc.get((fam, "2a"), [])
            f = lambda v: f"{sum(v) / len(v):+.3f} (n={len(v)})" if v else "   -"
            print(f"  {fam:5} 1ª metade {f(a):18} 2ª metade {f(b)}")
