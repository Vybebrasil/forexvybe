"""Pesquisa dos padrões de reversão (backend/padroes.py), protocolo anti-overfitting.

REGRAS DEFINIDAS ANTES DE RODAR (as definições dos padrões também, e não foram ajustadas depois):
1. Dados: M5, M15 e H1; EURUSD, GBPUSD, USDJPY, AUDUSD; até 50.000 barras por par; custos da conta.
2. Primeiros 60% do tempo = IN-SAMPLE (IS); últimos 40% = OUT-OF-SAMPLE (OOS).
3. Entrada na abertura da barra seguinte à confirmação (figura: fechamento além do pescoço; candle: fechamento dele).
   Stop: último topo/fundo da figura + 0,25 ATR, ou extremo do candle + 0,1 ATR. Stop menor que 0,3 ATR: sem trade.
   Alvo 1R, 2R ou, nas figuras, a altura projetada ("medido"). Máximo de 100 barras. Uma posição por vez em cada par.
   Contexto: todos, ou só a favor da EMA100.  Total: 24 variantes por tempo gráfico.
4. Barra que toca stop e alvo conta como stop.
5. Seleção só no IS: expectativa > +0,05R e n >= 150.
6. Aprovação no OOS: expectativa > 0 e positiva em pelo menos 3 dos 4 pares.
7. Controle (não aprova nada): mesma direção e mesmo stop em ATR, em barras sorteadas.

Nota: o teste rodou 2 vezes. Na 1ª, um OCO ainda não confirmado só era anulado se o preço fechasse além da cabeça; na 2ª,
basta fechar além do ombro direito. A troca veio da leitura do gráfico, não do resultado. As outras regras não mudaram.

Uso: .venv\\Scripts\\python.exe -u -m scripts.pesquisa_padroes M15
"""
import json
import random
import sys
import time
from itertools import product
from pathlib import Path

from backend import app as A
from backend import padroes as P
from backend.brooks import atr
from scripts.pesquisa_toque import N, PARES, est, sair

FAMILIAS = {"oco": (1, 2, "medido"), "duplo": (1, 2, "medido"), "pavio": (1, 2), "engolfo": (1, 2), "estrela": (1, 2)}
VARS = [(f, al, cx) for f, als in FAMILIAS.items() for al, cx in product(als, ("todos", "a_favor"))]


def so_do_tempo(bars, seg):
    """Nos anos antigos o MT5 entrega barras diárias dentro do H4 (e do H1). Começa onde as barras são mesmo deste tempo."""
    if seg >= 86400:
        return bars
    for i in range(0, len(bars) - 200, 50):
        if bars[i + 200]["time"] - bars[i]["time"] < 200 * seg * 1.8:
            return bars[i:]
    return bars


def conferir(bars, at, figs, cands, par):
    """Cortando o histórico na barra da confirmação, o padrão já tem de existir, igual: sem olhar o futuro."""
    r = random.Random(1)
    conf = [f for f in figs if f["conf"] is not None]
    for f in r.sample(conf, min(25, len(conf))):
        c = f["conf"] + 1
        ok = [g for g in P.figuras(bars[:c], at[:c]) if g["conf"] == f["conf"] and g["pts"] == f["pts"] and g["estado"] == "confirmado"]
        assert ok, (par, f)
    for x in r.sample(cands, min(25, len(cands))):
        assert P.candles(bars[: x["i"] + 1], at[: x["i"] + 1], x["i"]) == [x], (par, x)


def main():
    tf = sys.argv[1] if len(sys.argv) > 1 else "M15"
    assert type(A.feed).__name__ == "MT5Feed", "precisa do MT5 aberto: dados sintéticos não servem"
    trades, info = {}, {}
    for par in PARES:
        t0 = time.time()
        bars = so_do_tempo(A.feed.candles(par, tf, N)[:-1], A.TF_SECONDS[tf])
        custo, at = A.feed.cost(par, bars), atr(bars)
        ema, e = [], bars[0]["close"]
        for b in bars:
            e += (b["close"] - e) * 2 / 101
            ema.append(e)
        corte = bars[0]["time"] + 0.6 * (bars[-1]["time"] - bars[0]["time"])
        figs, cands = P.figuras(bars, at), P.candles(bars, at, 200)
        conferir(bars, at, figs, cands, par)
        sg = {f: [] for f in FAMILIAS}                # (barra do sinal, direção, stop, alvo medido)
        for f in figs:
            if f["conf"] is not None:
                sg[f["tipo"]].append((f["conf"], f["dir"], f["stop"] - f["dir"] * 0.25 * at[f["conf"]], f["alvo"]))
        for c in cands:
            sg[c["tipo"]].append((c["i"], c["dir"], c["extremo"] - c["dir"] * 0.1 * at[c["i"]], None))
        rnd = random.Random(7)
        for fam, al, cx in VARS:
            for real in (True, False):
                livre, lst = 0, trades.setdefault((real, fam, al, cx), [])
                for j, d, stop, medido in sorted(sg[fam], key=lambda x: x[0]):
                    if j + 1 >= len(bars) or (cx == "a_favor" and (bars[j]["close"] - ema[j]) * d <= 0):
                        continue
                    ent = bars[j + 1]["open"]
                    R = (ent - stop) * d
                    if R < 0.3 * at[j] or (al == "medido" and (medido - ent) * d <= 0):
                        continue
                    dist = R * al if al != "medido" else (medido - ent) * d
                    k = j + 1
                    if not real:                      # mesmo trade, em ATR, numa barra sorteada
                        q = rnd.randrange(200, len(bars) - 102)
                        R, dist = R / at[j] * at[q], dist / at[j] * at[q]
                        k, ent = q + 1, bars[q + 1]["open"]
                    elif k <= livre:
                        continue
                    s = sair(bars, k, d, ent, ent - d * R, ent + d * dist, True)
                    if s is None:
                        continue
                    if real:
                        livre = s[0]
                    lst.append((par, "IS" if bars[k]["time"] < corte else "OOS", s[1] - custo / R, s[1]))
        info[par] = {"barras": len(bars), "anos": round((bars[-1]["time"] - bars[0]["time"]) / 86400 / 365.25, 1), "custo": custo,
                     "padroes": {f: len(v) for f, v in sg.items()}}
        print(f"  {par} {tf} {len(bars)} barras, {info[par]['anos']} anos, {info[par]['padroes']}, conferido {time.time() - t0:.0f}s")

    linhas, aprovadas, resumo = [], [], []
    for fam, al, cx in VARS:
        tr, ct = trades[(True, fam, al, cx)], trades[(False, fam, al, cx)]
        e_is, n_is, _ = est([t[2] for t in tr if t[1] == "IS"])
        e_oos, n_oos, t_oos = est([t[2] for t in tr if t[1] == "OOS"])
        pp = {p: est([t[2] for t in tr if t[1] == "OOS" and t[0] == p])[:2] for p in PARES}
        l = {"familia": fam, "gestao": str(al), "contexto": cx, "exp_IS": e_is, "n_IS": n_is, "exp_OOS": e_oos, "n_OOS": n_oos,
             "t_OOS": t_oos, "bruto": est([t[3] for t in tr])[0], "bruto_controle": est([t[3] for t in ct])[0], "oos_por_par": pp}
        l["selecionada"] = bool(e_is is not None and e_is > 0.05 and n_is >= 150)
        linhas.append(l)
        if l["selecionada"] and e_oos and e_oos > 0 and sum(1 for v in pp.values() if v[0] and v[0] > 0) >= 3:
            aprovadas.append(l)
        if al == 1 and cx == "todos" and tr:          # o que o painel mostra: todos os casos, alvo 1x o risco
            resumo.append({"familia": fam, "exp": round(est([t[2] for t in tr])[0], 3), "n": len(tr),
                           "acerto": round(sum(t[3] > 0 for t in tr) / len(tr), 3)})
    f = lambda x: "  -   " if x is None else f"{x:+.3f}"
    print(f"\n{'padrão':9}{'alvo':8}{'ctx':9}| exp IS     n | exp OOS    n     t | bruto  controle | OOS por par")
    for l in sorted(linhas, key=lambda l: -(l["exp_IS"] or -9)):
        print(f"{l['familia']:9}{l['gestao']:8}{l['contexto']:9}| {f(l['exp_IS'])} {l['n_IS']:5} | {f(l['exp_OOS'])} {l['n_OOS']:5} "
              f"{l['t_OOS'] or 0:+5.1f} | {f(l['bruto'])} {f(l['bruto_controle'])} | " + " ".join(f"{p[:3]}{f(v[0])}" for p, v in l["oos_por_par"].items()))
    print(f"\nSelecionadas no IS: {sum(l['selecionada'] for l in linhas)} | Aprovadas no OOS: {len(aprovadas)}\n{resumo}")
    (Path(__file__).resolve().parent.parent / "dados" / f"pesquisa_padroes_{tf.lower()}.json").write_text(
        json.dumps({"info": info, "linhas": linhas, "aprovadas": aprovadas, "resumo": resumo}, indent=1, ensure_ascii=False), "utf-8")


if __name__ == "__main__":
    main()
