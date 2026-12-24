"""Trend following D1: teste com protocolo IS/OOS.

REGRAS DEFINIDAS ANTES DE RODAR:
- Estratégias com parâmetros clássicos fixos (backend/tendencia.py). Nada é otimizado.
- Universo: 11 pares + ouro, todo o histórico D1 disponível no MT5.
- IS = primeiros 60% do tempo de cada ativo; OOS = 40% finais.
- Aprovação: expectativa OOS do portfólio > 0, profit factor OOS > 1,1 e
  OOS positivo em pelo menos 60% dos ativos.
Limitação: swap (carry) não incluído.

Uso: .venv\\Scripts\\python.exe -m scripts.pesquisa_d1
"""
import json
from datetime import datetime, timezone
from pathlib import Path

from backend import app as A
from backend import tendencia as T

ATIVOS = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD",
          "EURJPY", "GBPJPY", "EURGBP", "AUDJPY", "XAUUSD"]


def resumo(rs):
    if not rs:
        return {"n": 0}
    g, p = [r for r in rs if r > 0], [r for r in rs if r < 0]
    return {"n": len(rs), "exp": round(sum(rs) / len(rs), 3), "acerto": round(len(g) / len(rs), 3),
            "pf": round(sum(g) / -sum(p), 2) if p else None, "soma": round(sum(rs), 1)}


def max_dd(trades):
    eq = pico = dd = 0.0
    for t in sorted(trades, key=lambda t: t["saida_t"]):
        eq += t["r"]
        pico = max(pico, eq)
        dd = min(dd, eq - pico)
    return round(dd, 1)


def main():
    dados = {}
    for s in ATIVOS:
        bars = A.feed.candles(s, "D1", 10000)
        if not bars:
            print("sem dados", s)
            continue
        dados[s] = (bars, A.feed.cost(s, bars))
        de = datetime.fromtimestamp(bars[0]["time"], timezone.utc).year
        print(f"  {s}: {len(bars)} dias desde {de}, custo {dados[s][1]:.5f}")

    saida = {}
    for nome, fn in T.ESTRATEGIAS.items():
        todos = {"IS": [], "OOS": []}
        por_ativo = {}
        for s, (bars, custo) in dados.items():
            tr = fn(bars, custo)
            corte = bars[0]["time"] + 0.6 * (bars[-1]["time"] - bars[0]["time"])
            for t in tr:
                t["ativo"] = s
                todos["IS" if t["entrada_t"] < corte else "OOS"].append(t)
            por_ativo[s] = {"IS": resumo([t["r"] for t in tr if t["entrada_t"] < corte]),
                            "OOS": resumo([t["r"] for t in tr if t["entrada_t"] >= corte])}
        ris = resumo([t["r"] for t in todos["IS"]])
        roos = resumo([t["r"] for t in todos["OOS"]])
        pos = sum(1 for v in por_ativo.values() if v["OOS"].get("exp", -1) > 0)
        ok = roos.get("exp", -1) > 0 and (roos.get("pf") or 0) > 1.1 and pos >= 0.6 * len(por_ativo)
        anos = {}
        for t in todos["IS"] + todos["OOS"]:
            y = datetime.fromtimestamp(t["saida_t"], timezone.utc).year
            anos[y] = round(anos.get(y, 0) + t["r"], 1)
        print(f"\n=== {nome}")
        print(f"  IS : {ris}  maxDD {max_dd(todos['IS'])}R")
        print(f"  OOS: {roos}  maxDD {max_dd(todos['OOS'])}R")
        print(f"  OOS positivo em {pos}/{len(por_ativo)} ativos -> {'APROVADA' if ok else 'reprovada'}")
        for s, v in por_ativo.items():
            print(f"    {s:7} IS exp {v['IS'].get('exp', '-'):>6} (n={v['IS']['n']:3})  OOS exp {v['OOS'].get('exp', '-'):>6} (n={v['OOS']['n']:3})")
        print("  R por ano:", " ".join(f"{y}:{r:+}" for y, r in sorted(anos.items())))
        saida[nome] = {"IS": ris, "OOS": roos, "maxDD_IS": max_dd(todos["IS"]), "maxDD_OOS": max_dd(todos["OOS"]),
                       "ativos_oos_positivos": pos, "aprovada": ok, "por_ativo": por_ativo, "r_por_ano": anos}
    out = Path(__file__).resolve().parent.parent / "dados" / "pesquisa_d1.json"
    out.write_text(json.dumps(saida, indent=1), "utf-8")
    print("\nsalvo em", out)


if __name__ == "__main__":
    main()
