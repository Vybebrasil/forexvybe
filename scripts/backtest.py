"""Backtest dos setups Brooks com dados do MT5 (terminal aberto e logado).

Uso:  .venv\\Scripts\\python.exe -m scripts.backtest EURUSD M5 50000
"""
import sys
import time
from collections import Counter

from backend import app as A


def main():
    symbol = sys.argv[1] if len(sys.argv) > 1 else "EURUSD"
    tfs = sys.argv[2].split(",") if len(sys.argv) > 2 else ["M5", "H1"]
    count = int(sys.argv[3]) if len(sys.argv) > 3 else 50000
    for tf in tfs:
        t = time.time()
        r = A._analisar(symbol, tf, count, False)
        if not r:
            print(f"sem dados para {symbol} {tf}")
            continue
        bars, digits, res = r
        dias = (bars[-1]["time"] - bars[0]["time"]) / 86400
        pip = 0.01 if digits <= 3 else 0.0001
        rs = res["resumo"]
        print(f"\n== {symbol} {tf}: {len(bars)} barras ({dias:.0f} dias) | contexto {rs['tf_ctx']} | "
              f"custo {rs['custo'] / pip:.2f} pips | {time.time() - t:.1f}s")
        print(f"   {'setup':7} {'trades':>6} {'acerto1R':>8} {'exp R':>7} {'PF':>5} {'pior seq':>8}"
              f" {'a favor':>8} {'contra':>7} {'grau A':>7}")
        for k, v in sorted(res["stats"].items()):
            f = lambda x: "-" if x is None else f"{x:+.2f}" if isinstance(x, float) else str(x)
            print(f"   {k:7} {v['trades']:>6} {f(v['acerto_1R']):>8} {f(v['expectativa_R']):>7} "
                  f"{f(v['profit_factor']):>5} {v['pior_sequencia']:>8} {f(v['exp_a_favor_ctx']):>8} "
                  f"{f(v['exp_contra_ctx']):>7} {f(v['exp_grau_A']):>7}")
        print("   status:", dict(Counter(s["resultado"].get("status") for s in res["sinais"])))


if __name__ == "__main__":
    main()
