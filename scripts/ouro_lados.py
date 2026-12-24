"""O edge do Donchian nos metais é só 'o ouro subiu'? Separa compras e vendas e compara com comprar e segurar."""
from backend import app as A
from backend import tendencia as T

for s in ["XAUUSD", "XAGUSD", "XAUEUR"]:
    bars = A.feed.candles(s, "D1", 10000)
    tr = T.donchian(bars, A.feed.cost(s, bars))
    corte = bars[0]["time"] + 0.6 * (bars[-1]["time"] - bars[0]["time"])
    for nome, f in [("IS", lambda t: t["entrada_t"] < corte), ("OOS", lambda t: t["entrada_t"] >= corte)]:
        for d, lado in [(1, "compras"), (-1, "vendas")]:
            x = [t["r"] for t in tr if f(t) and t["dir"] == d]
            e = f"{sum(x) / len(x):+.3f}R" if x else "-"
            print(f"  {s} {nome:3} {lado:7} n={len(x):3} exp {e}  soma {sum(x):+.1f}R")
    ini = next(b for b in bars if b["time"] >= corte)["close"]
    print(f"  {s} preço: início {bars[0]['close']:.2f} | início OOS {ini:.2f} | hoje {bars[-1]['close']:.2f}\n")
