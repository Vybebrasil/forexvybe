"""Pesquisa da Zona de Toque (backend/camadas.py: zona_toque), protocolo anti-overfitting.

REGRAS DEFINIDAS ANTES DE RODAR:
1. Dados: M5, M15 e H1; EURUSD, GBPUSD, USDJPY, AUDUSD; até 50.000 barras por par; custos da conta.
2. Primeiros 60% do tempo = IN-SAMPLE (IS); últimos 40% = OUT-OF-SAMPLE (OOS).
3. A cada barra i, as zonas usam SÓ barras até i-1 (as mesmas que o indicador mostraria naquela hora).
4. Entradas (preço vindo de fora da zona):
     rejeicao    toca a zona e fecha de volta para fora, com corpo a favor; entra na abertura seguinte
     limite      ordem limitada na borda da zona; stop 0,5 ATR além da zona
     rompimento  fecha do outro lado da zona; entra a favor na abertura seguinte
   Gestão: alvo 1R ou 2R; máximo de 100 barras; uma posição por vez em cada par.
   Filtros: força 2+ ou 3+; todos ou só a favor da EMA100.  Total: 24 variantes por tempo gráfico.
5. Barra que toca stop e alvo conta como stop. Na entrada limitada, o alvo não vale na própria barra.
6. Seleção só no IS: expectativa > +0,05R e n >= 150.
7. Aprovação no OOS: expectativa > 0 e positiva em pelo menos 3 dos 4 pares.
8. Controle (não aprova nada): as mesmas regras com as zonas deslocadas 0,75 a 1,5 ATR ao acaso.
   Se a zona real não vai melhor que a deslocada, a região "mais tocada" não traz informação.
LTA/LTB não entram neste teste.

RODADAS: a 1ª e a 2ª (dados/pesquisa_toque_*.json e *_v2.json) testaram as versões antigas da zona.
Este script é a 3ª: só viradas grandes, com força de 1 a 5 (sem somar tempo maior nem confluência).
No filtro, "força 2+ / 3+" entra no lugar de "2+ / 3+ toques". Os critérios são os mesmos.

Uso: .venv\\Scripts\\python.exe -u -m scripts.pesquisa_toque M15
"""
import json
import math
import random
import sys
import time
from itertools import product
from pathlib import Path

from backend import app as A
from backend.brooks import atr
from backend.camadas import ZT_JANELA, perto, viradas, zona_toque, zonas_de

PARES = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"]
N, MAXB = 50000, 100
ENTRADAS, ALVOS = ["rejeicao", "limite", "rompimento"], [1, 2]


def zonas_por_barra(bars, at):
    """{j: zonas conhecidas no fechamento da barra j}, pela mesma função do gráfico."""
    H, L, C = ([b[c] for b in bars] for c in ("high", "low", "close"))
    out = {}
    for j in range(ZT_JANELA + 200, len(bars)):
        zs = zonas_de(viradas(H, L, at, j - ZT_JANELA + 1, j), at[j], C[j])
        out[j] = [(z["de"], z["ate"], z["forca"], z["ini"]) for z in perto(zs, C[j], 2)]
    return out


def conferir(bars, at, zonas, par):
    """As zonas do teste têm de ser idênticas às do gráfico, calculadas sem nenhuma barra futura."""
    for j in random.Random(1).sample(sorted(zonas)[:-2], 40):
        ref = [(z["de"], z["ate"], z["forca"]) for z in zona_toque(bars[: j + 2], at[: j + 2])["zonas"]]
        assert ref == [z[:3] for z in zonas[j]], (par, j, ref, zonas[j])


def deslocar(zs, a, preco):
    out = []
    for de, ate, t, sem, *_ in zs:
        r = random.Random(sem)
        d = r.choice((-1, 1)) * r.uniform(0.75, 1.5) * a
        out.append((de + d, ate + d, t, sem))
    return out


def sair(bars, k, d, ent, stop, alvo, alvo_na_entrada):
    """(barra de saída, resultado bruto em R) ou None se ainda aberto."""
    R = abs(ent - stop)
    for i in range(k, min(len(bars), k + MAXB + 1)):
        b = bars[i]
        if (b["low"] <= stop) if d == 1 else (b["high"] >= stop):
            pior = min(stop, b["open"]) if d == 1 else max(stop, b["open"])   # gap passa do stop
            return i, ((pior if i > k else stop) - ent) * d / R
        if (i > k or alvo_na_entrada) and ((b["high"] >= alvo) if d == 1 else (b["low"] <= alvo)):
            return i, abs(alvo - ent) / R
    if k + MAXB < len(bars):
        return k + MAXB, (bars[k + MAXB]["close"] - ent) * d / R
    return None


def sinais(bars, at, ema, zonas, controle):
    """Por tipo de entrada: (barra de entrada, direção, entrada, stop, toques, a favor da EMA)."""
    out = {e: [] for e in ENTRADAS}
    n = len(bars)
    for j, zs in zonas.items():
        i = j + 1
        if i + 1 >= n:
            continue
        a, c0, b = at[j], bars[j]["close"], bars[i]
        if controle:
            zs = deslocar(zs, a, c0)
        feito = set()
        for de, ate, t, *_ in sorted(zs, key=lambda z: min(abs(z[0] - c0), abs(z[1] - c0))):
            if ate < c0:
                d, perto, longe, tocou = 1, ate, de, b["low"] <= ate
            elif de > c0:
                d, perto, longe, tocou = -1, de, ate, b["high"] >= de
            else:
                continue
            if not tocou:
                continue
            tend = 1 if c0 > ema[j] else -1
            abre = bars[i + 1]["open"]
            if "limite" not in feito:
                ent = min(perto, b["open"]) if d == 1 else max(perto, b["open"])
                stop = longe - d * 0.5 * a
                if (ent - stop) * d > 0.2 * a:
                    out["limite"].append((i, d, ent, stop, t, tend == d))
                    feito.add("limite")
            if "rejeicao" not in feito and (b["close"] - perto) * d > 0 and (b["close"] - b["open"]) * d > 0:
                ext = min(b["low"], de) if d == 1 else max(b["high"], ate)
                stop = ext - d * 0.25 * a
                if (abre - stop) * d > 0.2 * a:
                    out["rejeicao"].append((i + 1, d, abre, stop, t, tend == d))
                    feito.add("rejeicao")
            if "rompimento" not in feito and (longe - b["close"]) * d > 0:
                stop = perto + d * 0.25 * a
                if (stop - abre) * d > 0.2 * a:
                    out["rompimento"].append((i + 1, -d, abre, stop, t, tend == -d))
                    feito.add("rompimento")
    return out


def est(rs):
    n = len(rs)
    if not n:
        return None, 0, None
    m = sum(rs) / n
    dp = math.sqrt(sum((r - m) ** 2 for r in rs) / (n - 1)) if n > 1 else 0
    return m, n, (m / (dp / math.sqrt(n)) if dp else None)


def main():
    tf = sys.argv[1] if len(sys.argv) > 1 else "M15"
    assert type(A.feed).__name__ == "MT5Feed", "precisa do MT5 aberto: dados sintéticos não servem"
    trades = {}      # (real?, entrada, alvo, toques, ctx) -> [(par, IS/OOS, líquido, bruto)]
    info = {}
    for par in PARES:
        t0 = time.time()
        bars = A.feed.candles(par, tf, N)[:-1]
        custo, at = A.feed.cost(par, bars), atr(bars)
        ema, e = [], bars[0]["close"]
        for b in bars:
            e += (b["close"] - e) * 2 / 101
            ema.append(e)
        corte = bars[0]["time"] + 0.6 * (bars[-1]["time"] - bars[0]["time"])
        zonas = zonas_por_barra(bars, at)
        conferir(bars, at, zonas, par)
        for real in (True, False):
            sg = sinais(bars, at, ema, zonas, not real)
            for en, al, tq, cx in product(ENTRADAS, ALVOS, (2, 3), ("todos", "a_favor")):
                livre, lst = 0, trades.setdefault((real, en, al, tq, cx), [])
                for k, d, ent, stop, t, fav in sg[en]:
                    if k <= livre or t < tq or (cx == "a_favor" and not fav):
                        continue
                    s = sair(bars, k, d, ent, stop, ent + (ent - stop) * al, en != "limite")
                    if s is None:
                        continue
                    livre = s[0]
                    lst.append((par, "IS" if bars[k]["time"] < corte else "OOS", s[1] - custo / abs(ent - stop), s[1]))
        anos = (bars[-1]["time"] - bars[0]["time"]) / 86400 / 365.25
        info[par] = {"barras": len(bars), "anos": round(anos, 1), "custo": custo}
        print(f"  {par} {tf} {len(bars)} barras ({anos:.1f} anos) custo={custo:.5f} zonas conferidas {time.time() - t0:.0f}s")

    linhas, aprovadas = [], []
    for en, al, tq, cx in product(ENTRADAS, ALVOS, (2, 3), ("todos", "a_favor")):
        tr, ct = trades[(True, en, al, tq, cx)], trades[(False, en, al, tq, cx)]
        e_is, n_is, _ = est([t[2] for t in tr if t[1] == "IS"])
        e_oos, n_oos, t_oos = est([t[2] for t in tr if t[1] == "OOS"])
        pp = {p: est([t[2] for t in tr if t[1] == "OOS" and t[0] == p])[:2] for p in PARES}
        l = {"familia": en, "gestao": f"{al}R", "grau": f"força {tq}+", "contexto": cx,
             "exp_IS": e_is, "n_IS": n_is, "exp_OOS": e_oos, "n_OOS": n_oos, "t_OOS": t_oos,
             "bruto": est([t[3] for t in tr])[0], "bruto_controle": est([t[3] for t in ct])[0], "n_controle": len(ct),
             "liquido_controle": est([t[2] for t in ct])[0], "oos_por_par": pp}
        linhas.append(l)
        l["selecionada"] = bool(e_is is not None and e_is > 0.05 and n_is >= 150)
        if l["selecionada"] and e_oos and e_oos > 0 and sum(1 for v in pp.values() if v[0] and v[0] > 0) >= 3:
            aprovadas.append(l)
    f = lambda x: "  -   " if x is None else f"{x:+.3f}"
    print(f"\n{'entrada':11}{'alvo':5}{'toques':10}{'ctx':8}| exp IS     n | exp OOS    n     t | bruto  controle | OOS por par")
    for l in sorted(linhas, key=lambda l: -(l["exp_IS"] or -9)):
        print(f"{l['familia']:11}{l['gestao']:5}{l['grau']:10}{l['contexto']:8}| {f(l['exp_IS'])} {l['n_IS']:5} | {f(l['exp_OOS'])} {l['n_OOS']:5} "
              f"{l['t_OOS'] or 0:+5.1f} | {f(l['bruto'])} {f(l['bruto_controle'])} | " + " ".join(f"{p[:3]}{f(v[0])}" for p, v in l["oos_por_par"].items()))
    print(f"\nSelecionadas no IS: {sum(l['selecionada'] for l in linhas)} | Aprovadas no OOS: {len(aprovadas)}")
    out = Path(__file__).resolve().parent.parent / "dados" / f"pesquisa_toque_{tf.lower()}_v3.json"
    out.write_text(json.dumps({"info": info, "linhas": linhas, "aprovadas": aprovadas}, indent=1, ensure_ascii=False), "utf-8")


if __name__ == "__main__":
    main()
