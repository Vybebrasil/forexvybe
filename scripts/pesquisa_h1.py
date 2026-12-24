"""Pesquisa de melhorias do motor Brooks no H1 (protocolo anti-overfitting).

REGRAS DEFINIDAS ANTES DE RODAR:
1. Dados: H1, 4 pares (EURUSD, GBPUSD, USDJPY, AUDUSD), até 50.000 barras cada, custos Raw.
2. Divisão por tempo: primeiros 60% de cada par = IN-SAMPLE (IS); últimos 40% = OUT-OF-SAMPLE (OOS).
3. Variantes (hipóteses do playbook, sem otimizar números):
     família  : S1-1 (H1/L1), S1-2 (H2/L2), S2, S4
     gestão   : parcial | swing2R | scalp1R
     grau     : todos | só A/B
     contexto : todos | só a favor do H4
4. Seleção SÓ no IS (4 pares juntos): expectativa > +0,05R e pelo menos 150 trades.
5. Aprovação no OOS: expectativa OOS (4 pares juntos) > 0 E positiva em pelo menos 3 dos 4 pares.
   (Com 48 variantes testadas, alguma vai parecer boa por acaso. Por isso o OOS decide.)

Uso: .venv\\Scripts\\python.exe -m scripts.pesquisa_h1
"""
import json
import time
from itertools import product
from pathlib import Path

from backend import app as A

import sys

PARES = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"]
TF = sys.argv[1] if len(sys.argv) > 1 else "H1"
N = 50000
GESTOES = ["parcial", "swing2R", "scalp1R", "brooks", "mm"]
FAMILIA = {"S1-H1": "S1-1", "S1-L1": "S1-1", "S1-H2": "S1-2", "S1-L2": "S1-2",
           "S2-C": "S2", "S2-V": "S2", "S4-C": "S4", "S4-V": "S4",
           "S1F-H2": "S1F", "S1F-L2": "S1F", "S4F-C": "S4F", "S4F-V": "S4F",
           "S5-H1": "S5", "S5-L1": "S5", "S7-C": "S7", "S7-V": "S7", "S8-H2": "S8", "S8-L2": "S8",
           "S9-C": "S9", "S9-V": "S9", "S10-C": "S10", "S10-V": "S10"}
FAMILIAS = sys.argv[2].split(",") if len(sys.argv) > 2 else sorted(set(FAMILIA.values()))


def coletar():
    trades = []  # (par, gestao, familia, grau, a_favor, is_oos, r)
    for par in PARES:
        for g in GESTOES:
            t0 = time.time()
            bars = A.feed.candles(par, TF, N)
            if not bars:
                print("sem dados", par)
                break
            ctf, ctx = A._ctx(par, TF, len(bars))
            custo = A.feed.cost(par, bars)
            res = A.brooks.analyze(bars, A.TF_SECONDS[TF], A.feed.digits(par), custo, ctx, False, g)
            corte = bars[0]["time"] + 0.6 * (bars[-1]["time"] - bars[0]["time"])
            n = 0
            for s in res["sinais"]:
                if s["resultado"].get("status") != "fechado":
                    continue
                trades.append((par, g, FAMILIA[s["setup"]], s.get("apertado", False), s["a_favor_ctx"] is True,
                               "IS" if s["time"] < corte else "OOS", s["resultado"]["r"]))
                n += 1
            anos = (bars[-1]["time"] - bars[0]["time"]) / 86400 / 365
            print(f"  {par} {g:8} {len(bars)} barras ({anos:.1f} anos) custo={custo:.5f} trades={n} {time.time() - t0:.0f}s")
    return trades


def exp(rs):
    return (sum(rs) / len(rs), len(rs)) if rs else (None, 0)


def main():
    print("Coletando...")
    trades = coletar()
    linhas = []
    # 2º filtro agora é o anti-barbwire (livro: não operar dentro de range apertado)
    for fam, g, grau_f, ctx_f in product(FAMILIAS, GESTOES, ["todos", "s/apert"], ["todos", "a_favor"]):
        sel = [t for t in trades if t[2] == fam and t[1] == g
               and (grau_f == "todos" or not t[3])
               and (ctx_f == "todos" or t[4])]
        e_is, n_is = exp([t[6] for t in sel if t[5] == "IS"])
        e_oos, n_oos = exp([t[6] for t in sel if t[5] == "OOS"])
        por_par = {p: exp([t[6] for t in sel if t[5] == "OOS" and t[0] == p]) for p in PARES}
        linhas.append({"familia": fam, "gestao": g, "grau": grau_f, "contexto": ctx_f,
                       "exp_IS": e_is, "n_IS": n_is, "exp_OOS": e_oos, "n_OOS": n_oos,
                       "oos_por_par": {p: (round(v[0], 3) if v[0] is not None else None, v[1]) for p, v in por_par.items()}})

    f = lambda x: "   -  " if x is None else f"{x:+.3f}"
    print(f"\n{'família':6} {'gestão':8} {'grau':5} {'ctx':7} | {'exp IS':>7} {'n':>5} | {'exp OOS':>7} {'n':>5} | OOS por par")
    for l in sorted(linhas, key=lambda l: -(l["exp_IS"] or -9)):
        pp = " ".join(f"{p[:3]}{f(v[0])}" for p, v in l["oos_por_par"].items())
        print(f"{l['familia']:6} {l['gestao']:8} {l['grau']:5} {l['contexto']:7} | {f(l['exp_IS']):>7} {l['n_IS']:>5} | "
              f"{f(l['exp_OOS']):>7} {l['n_OOS']:>5} | {pp}")

    sel = [l for l in linhas if l["exp_IS"] is not None and l["exp_IS"] > 0.05 and l["n_IS"] >= 150]
    print(f"\nSelecionadas no IS (exp > +0,05R e n >= 150): {len(sel)}")
    aprovadas = []
    for l in sel:
        pos = sum(1 for v in l["oos_por_par"].values() if v[0] is not None and v[0] > 0)
        ok = l["exp_OOS"] is not None and l["exp_OOS"] > 0 and pos >= 3
        print(f"  {l['familia']} {l['gestao']} {l['grau']} {l['contexto']}: OOS {f(l['exp_OOS'])} ({l['n_OOS']}), "
              f"{pos}/4 pares positivos -> {'APROVADA' if ok else 'reprovada'}")
        if ok:
            aprovadas.append(l)
    out = Path(__file__).resolve().parent.parent / "dados" / f"pesquisa_{TF.lower()}_{'_'.join(FAMILIAS)}.json"
    out.write_text(json.dumps({"linhas": linhas, "aprovadas": aprovadas}, indent=1, ensure_ascii=False), "utf-8")
    print(f"\nAprovadas: {len(aprovadas)}. Resultado salvo em {out}")


if __name__ == "__main__":
    main()
