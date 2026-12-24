"""Verifica quanto histórico H1 o MT5 entrega por par (e força o download)."""
import time

import MetaTrader5 as mt5

mt5.initialize()
for s in ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"]:
    mt5.symbol_select(s, True)
    for n in (50000, 30000, 10000):
        r = None
        for _ in range(5):  # o terminal baixa o histórico sob demanda; tenta algumas vezes
            r = mt5.copy_rates_from_pos(s, mt5.TIMEFRAME_H1, 0, n)
            if r is not None and len(r) > 0:
                break
            time.sleep(2)
        print(s, n, None if r is None else len(r), mt5.last_error())
        if r is not None and len(r):
            break
