"""Lê os trades de pesquisa_robos: separa o que é técnica do que é custo e testa filtros sem se enganar.

Como: escolhe o filtro nos primeiros 50% do tempo, confirma nos 25% seguintes e só então olha os 25% finais.
Além disso, tem de funcionar em pares que o robô nunca operou.   python -m scripts.analise_robos PASTA
"""
import json
import math
import pickle
import statistics as st
import sys
import time
from pathlib import Path

from backend import operadores as O

# o que a conta automática não sabe dizer (scripts/testa_fieis.py, 15/12/2026)
NOTA = {"larry_fiel": "Melhor resultado entre as 22 versões testadas, mas pequeno: cerca de 6% do valor arriscado por operação. Positivo em velas de 15 minutos "
                      "desde dez/2024, mesmo contando as dúvidas contra ele, mas zero a zero nos últimos 10 meses. De 2019 a 2024 só há vela de 1 hora, e o resultado depende de como se contam as dúvidas. Ainda pode ser sorte.",
        "unger": "Ganha pouco e não passou em tudo. Quando não dá para saber o que veio primeiro dentro da vela e a dúvida conta contra ele, o ganho cai pela metade, "
                 "e em pares novos ele perde. Quase todo o lucro veio do dólar/iene e do ouro.",
        "equipe": "Ganha pouco, e juntar não fez milagre: Larry Williams e Andrea Unger costumam ganhar e perder nos mesmos meses. Ainda pode ser sorte."}
FILTROS = {
    "custo até 10% do risco": lambda x: x["custo"] <= .10, "custo até 5% do risco": lambda x: x["custo"] <= .05,
    "a favor da média de 50 dias": lambda x: x["d50"] == 1, "contra a média de 50 dias": lambda x: x["d50"] == -1,
    "a favor da média de 200 dias": lambda x: x["d200"] == 1, "contra a média de 200 dias": lambda x: x["d200"] == -1,
    "mercado andando reto": lambda x: x["er"] >= .35, "mercado de lado": lambda x: x["er"] <= .20,
    "volatilidade alta": lambda x: x["vol"] >= 1.15, "volatilidade baixa": lambda x: x["vol"] <= .9,
    "Londres e Nova York": lambda x: 7 <= x["hora"] < 16, "fora de Londres e Nova York": lambda x: not 7 <= x["hora"] < 16,
    "contra o movimento recente": lambda x: x["lado20"] == -1, "a favor do movimento recente": lambda x: x["lado20"] == 1,
}


def m(l, k="r"):
    if len(l) < 2:
        return len(l), 0, 0
    r = [x[k] for x in l]
    return len(r), st.mean(r), st.mean(r) / (st.stdev(r) / math.sqrt(len(r)) or 1)


def veredito(meus, novos):
    """O que o teste longo permite dizer, em palavras. t acima de 2 (ou abaixo de -2) = difícil de ser só sorte."""
    (n, b, tb), (_, r, tr), (_, rn, _t) = m(meus, "bruto"), m(meus), m(novos)
    # no melhor caso, toda vela que tocou stop e alvo teria pegado o alvo primeiro
    bom = [{"r": x["r"] + x["sorte"], "bruto": x["bruto"] + x["sorte"]} for x in meus]
    trm, tbm = m(bom)[2], m(bom, "bruto")[2]
    if tr >= 2:
        return "ganhou", "Ganhou nos pares dele" + (" e também em pares novos." if rn > 0 else ", mas perdeu em pares que nunca tinha operado. Ainda pode ser sorte.")
    if tr <= -2 and trm <= -2:
        return ("tecnica", "As entradas já perdem antes de pagar custos.") if tbm <= -2 else ("custo", "Sem custos ele empata. Spread e comissão fazem ele perder.")
    return "empate", "Não dá para separar de sorte: sem vantagem provada."


def gravar(T):
    out = {}
    for o in O.OPERADORES:
        l = T.get(o["id"]) or []; meus = [x for x in l if x["ativo"] in o["ativos"]]; novos = [x for x in l if x["ativo"] not in o["ativos"]]
        if len(meus) < 30 or o["grupo"] == "quebraram":
            continue
        tipo, txt = veredito(meus, novos)
        txt = NOTA.get(o["id"], txt)
        out[o["id"]] = {"tipo": tipo, "txt": txt, "trades": len(meus), "desde": time.gmtime(min(x["t"] for x in meus)).tm_year,
                        "liquido": round(m(meus)[1], 3), "bruto": round(m(meus, "bruto")[1], 3)}
    Path("backend/robos_longo.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf8")
    for o in O.OPERADORES:
        if (k := o["id"]) in out:
            l = [{**x, "bruto": x["bruto"] + x["sorte"]} for x in T[k] if x["ativo"] in o["ativos"]]
            print(f"{k:20} {out[k]['tipo']:8} sem custo: pior {out[k]['bruto']:+.3f} melhor {m(l, 'bruto')[1]:+.3f} (t={m(l, 'bruto')[2]:+.1f}) | mesma vela {sum(x['sorte'] > 0 for x in l) / len(l):.1%}")


if __name__ == "__main__":
    T = pickle.loads((Path(sys.argv[1]) / "trades.pickle").read_bytes())
    gravar(T)
    def linha(k, o):
        l = T.get(k) or []; meus = [x for x in l if x["ativo"] in o["ativos"]]; novos = [x for x in l if x["ativo"] not in o["ativos"]]
        n, b, tb = m(meus, "bruto"); _, r, tr = m(meus); nn, rn, tn = m(novos)
        print(f"{k:22}{n:>6} {b:>8.3f}{tb:>6.1f} {b - r:>7.3f} {r:>8.3f}{tr:>6.1f}  | {nn:>6} {rn:>7.3f} {tn:>5.1f}")
    print(f"{'robô':22}{'n':>6} {'s/custo':>8}{'t':>6} {'custo':>7} {'líquido':>8}{'t':>6}  | pares novos, líquido, t")
    for o in O.OPERADORES:
        for k in [o["id"]] + [k for k in T if k.startswith(o["id"] + "@")]:
            linha(k, o)
    print("\nFILTROS: escolhidos nos primeiros 50% dos trades; só aparece quem seguiu positivo na confirmação")
    testes = 0
    for o in O.OPERADORES:
        if o["grupo"] in ("quebraram", "referencia"):
            continue
        for k in [o["id"]] + [k for k in T if k.startswith(o["id"] + "@")]:
            l = sorted(T.get(k) or [], key=lambda x: x["t"]); meus = [x for x in l if x["ativo"] in o["ativos"]]; novos = [x for x in l if x["ativo"] not in o["ativos"]]
            if len(meus) < 120:
                print(f"{k}: só {len(meus)} trades"); continue
            a, b = meus[len(meus) // 2]["t"], meus[len(meus) * 3 // 4]["t"]
            cand, nomes = [(m([x for x in meus if x["t"] < a])[2], "como é hoje", None, meus)], list(FILTROS)
            for i, f1 in enumerate(nomes):
                for f2 in [None] + nomes[i + 1:]:
                    ok = [x for x in meus if FILTROS[f1](x) and (f2 is None or FILTROS[f2](x))]
                    tre = [x for x in ok if x["t"] < a]
                    if len(tre) >= 60:
                        cand.append((m(tre)[2], f1, f2, ok)); testes += 1
            tt, f1, f2, ok = max(cand, key=lambda c: c[0])
            passa = lambda x: f1 == "como é hoje" or (FILTROS[f1](x) and (f2 is None or FILTROS[f2](x)))
            c, f = m([x for x in ok if a <= x["t"] < b]), m([x for x in ok if x["t"] >= b]); nv = m([x for x in novos if passa(x)])
            p = lambda z: "{:+.3f} (n={}, t={:+.1f})".format(z[1], z[0], z[2])
            veredito = "PASSOU" if tt > 1 and c[1] > 0 and f[1] > 0 and nv[1] > 0 else "não"
            print(f"{veredito:7}{k:22} {f1}{' + ' + f2 if f2 else ''}: escolha {p(m([x for x in ok if x['t'] < a]))} confirma {p(c)} final {p(f)} novos {p(nv)}")
    print("combinações testadas:", testes)
