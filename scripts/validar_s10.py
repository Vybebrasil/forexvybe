"""Validação independente do S10 (spike e canal) em pares que NÃO participaram da seleção.
Variante congelada antes de rodar: M15, gestão swing2R, sem filtros (a única selecionada no IS)."""
from backend import app as A

PARES_NOVOS = ["USDCAD", "USDCHF", "NZDUSD", "EURJPY"]
TF, N = "M15", 50000
total = []
for par in PARES_NOVOS:
    bars = A.feed.candles(par, TF, N)
    if not bars:
        print(par, "sem dados"); continue
    _, ctx = A._ctx(par, TF, len(bars))
    res = A.brooks.analyze(bars, A.TF_SECONDS[TF], A.feed.digits(par), A.feed.cost(par, bars), ctx, False, "swing2R")
    rs = [s["resultado"]["r"] for s in res["sinais"] if s["setup"].startswith("S10") and s["resultado"].get("status") == "fechado"]
    total += rs
    anos = (bars[-1]["time"] - bars[0]["time"]) / 86400 / 365
    print(f"{par}: {len(rs)} trades em {anos:.1f} anos · média {sum(rs) / len(rs) if rs else 0:+.3f}x · soma {sum(rs):+.1f}x")
print(f"\nTOTAL pares novos: {len(total)} trades · média {sum(total) / len(total) if total else 0:+.3f}x")
