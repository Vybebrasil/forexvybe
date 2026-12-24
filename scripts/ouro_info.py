"""Metais disponíveis no MT5 + quanto custa (em risco) 1 lote mínimo de ouro com stop 2 ATR."""
from backend import app as A
from backend.brooks import atr

syms = A.feed.symbols()
metais = [s for s in syms if s.startswith(("XAU", "XAG", "XPT", "XPD", "GOLD", "SILVER"))]
print("Metais:", metais)
for s in metais:
    b = A.feed.candles(s, "D1", 10000)
    print(f"  {s}: {len(b)} dias" + (f" desde {__import__('datetime').datetime.utcfromtimestamp(b[0]['time']).year}" if b else ""))

bars = A.feed.candles("XAUUSD", "D1", 300)
a = atr(bars, 20)[-1]
stop = 2 * a
lot = A.feed.lot_size("XAUUSD", bars[-1]["close"], bars[-1]["close"] - stop, 1.0)
print(f"\nXAUUSD: preço {bars[-1]['close']:.2f}, ATR20 D1 = {a:.2f}, stop 2 ATR = {stop:.2f}")
print(f"Perda com lote mínimo (0,01): US$ {lot['perda_por_lote'] * 0.01:.2f}")
for risco in (0.5, 1.0, 2.0):
    print(f"  conta necessária p/ lote 0,01 com risco {risco}%: US$ {lot['perda_por_lote'] * 0.01 / (risco / 100):,.0f}")
