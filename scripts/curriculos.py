"""Calcula (ou recalcula) o currículo de cada operador virtual e mostra um placar."""
import time

from backend import app as A
from backend import operadores as O

for op in O.OPERADORES:
    t = time.time()
    c = O.curriculo(A.feed, op["id"], 0)
    q = "  QUEBROU" if c.get("quebrou_em") else ""
    js = c.get("janelas", {})
    q += "  | US$100 -> " + " ".join(
        f"{d}d:{'-' if js.get(d) is None else ('QUEBROU' if js[d]['quebrou_em'] else round(js[d]['banca'], 2))}" for d in ("30", "60", "90", "180"))
    print(f"{op['emoji']} {op['nome'][:24]:24} {c['dias']:5} dias  trades={c['trades']:5}  acerto={c['acerto']}  "
          f"exp={c['exp_r']}R  retorno={c['retorno_pct']}%  DD={c['max_dd_pct']}%{q}  ({time.time() - t:.1f}s)")
