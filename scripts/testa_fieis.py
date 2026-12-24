"""Versões fiéis aos autores contra as que estão operando.   python -m scripts.testa_fieis PASTA
Passa só quem ganha depois dos custos no tempo todo, nos três pedaços do tempo, em pares novos e com o custo dobrado.
t por mês: trades de vários pares no mesmo mês andam juntos e não contam como provas separadas."""
import json, math, pickle, statistics as st, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from backend import brooks, fieis as F, operadores as O
from backend.feed import TF_SECONDS
from scripts.pesquisa_robos import Guardado

M, N, MET = O.MAJORS, ["USDCAD", "USDCHF", "NZDUSD", "EURJPY"], ["XAUUSD", "XAGUSD"]
# nome: (função, tempo, robô que opera hoje)
T = {"Tartarugas": (F.tartarugas, "D1", "dennis"), "Seykota": (F.seykota, "D1", "seykota"), "Tudor Jones 200": (F.media200, "D1", "tudor_jones"),
     "Holy Grail D1": (F.holy_grail, "D1", None), "Holy Grail H1": (F.holy_grail, "H1", "raschke_grail"), "Turtle Soup +1": (F.turtle_soup_mais_um, "D1", "raschke_soup"),
     "Donchian": (F.donchian4s, "D1", None), "Fundos de tendência": (F.clenow, "D1", None), "Andrea Unger": (F.unger, "H1", None), "Connors": (F.connors, "D1", "connors"), "Bollinger": (F.bollinger, "D1", "bollinger"), "Larry": (F.larry, "H1", "larry_fiel")}
for tf in ("H1", "M15"):
    T |= {f"{n} {tf}": (f, tf, None) for n, f in (("Reversão", F.brooks_reversao), ("Cunha", F.brooks_cunha), ("Bandeira final", F.brooks_bandeira_final), ("Clímax", F.brooks_climax))}
BR = [i for i in O.POR_ID if i.startswith(("brooks_", "caca_", "spike_"))]


def um(a):
    pasta, nome, at = a
    f = Guardado(pasta)
    if nome in T or nome in ("EURUSD sessões", "Ouro 24 meses"):
        fn, tf = T[nome][:2] if nome in T else (F.sessoes_eurusd, "H1") if nome[0] == "E" else (F.ouro24, "D1")
        b = f.candles(at, tf, 10**9); c = f.cost(at, b)
        return nome, [(t["entrada_t"], t["r"], c / abs(t["entrada"] - t["stop"]), at) for t in fn(b, c) if t["status"] == "fechado"]
    oid, modo = nome.split("|")             # mesmas entradas do robô Brooks, com e sem a saída no movimento contrário
    op = O.POR_ID[oid]; tf = op["tf"]; b = f.candles(at, tf, 10**9); c = f.cost(at, b)
    pos, contra, out = {x["time"]: i for i, x in enumerate(b)}, F.contra_forte(b) if modo == "com" else None, []
    for t in op["fn"](f, at, tf, 10**9):
        i = pos.get(t["entrada_t"])
        if i is None or t["status"] != "fechado":
            continue
        r = F.levar(b, i, t["dir"], t["entrada"], t["stop"], t["alvo"], c, 100, contra)
        if r["r"] is not None:
            out.append((t["entrada_t"], r["r"], c / abs(t["entrada"] - t["stop"]), at))
    return nome, out


def res(l, extra=0):
    if len(l) < 10:
        return len(l), 0, 0
    r = [x[1] - extra * x[2] for x in l]; mes = {}
    for x, y in zip(l, r):
        k = time.gmtime(x[0])[:2]; mes[k] = mes.get(k, 0) + y
    v = list(mes.values())
    return len(l), st.mean(r), st.mean(v) / (st.stdev(v) / math.sqrt(len(v))) if len(v) > 2 and st.stdev(v) else 0


ORIG = {"Tartarugas": "Tartarugas, regra original", "Seykota": "Ed Seykota, regra original", "Tudor Jones 200": "Tudor Jones, só a média de 200 dias",
        "Holy Grail D1": "Holy Grail, regra original", "Holy Grail H1": "Holy Grail, regra original", "Turtle Soup +1": "Turtle Soup, regra original",
        "Connors": "Connors RSI(2), regra original", "Bollinger": "Bollinger Squeeze, regra original", "EURUSD sessões": "Euro por horário do dia",
        "Donchian": "Richard Donchian, 4 semanas", "Fundos de tendência": "Fundos de tendência (Clenow)", "Andrea Unger": "Andrea Unger, rompe a máxima de ontem"}


def ranking(D, velho):
    """Robôs que operam e versões originais, medidos igual, para a página Testes."""
    out = []

    def poe(nome, tf, meus, novos, tipo):
        n, liq, t = res(meus)
        if n < 30:
            return
        a, z = min(x[0] for x in meus), max(x[0] for x in meus); c = [a + (z - a) * q for q in (.5, .75)]
        ps = [res([x for x in meus if i <= x[0] < f])[1] for i, f in ((a, c[0]), (c[0], c[1]), (c[1], z + 1))]
        nv = res(novos)[1]
        falhas = [m for m, ruim in (("perde em pares novos", nv <= 0), ("não ganhou em todos os períodos", min(ps) <= 0), ("ganho pequeno demais para descartar sorte", t < 2)) if ruim]
        if nome.startswith("Andrea Unger"):      # medido: na conta pessimista dá -0,035 (H1) e, em M15, perde em pares novos
            falhas.append("só ganha se a dúvida contar a favor")
        out.append({"nome": nome, "tf": tf, "tipo": tipo, "trades": n, "desde": time.gmtime(a).tm_year, "por100": round(liq * 100, 1) + 0.0, "t": round(t, 1),
                    "passou": not falhas and res(meus, 1)[1] > 0, "motivo": "zero a zero" if abs(liq) < .005 else "perde dinheiro" if liq <= 0 else falhas[0] if falhas else ""})
    for o in O.OPERADORES:
        if o["grupo"] != "quebraram" and o["id"] not in ("larry_fiel", "unger"):
            l = [(x["t"], x["r"], x["custo"], x["ativo"]) for x in velho.get(o["id"], [])]
            poe(o["nome"], o["tf"], [x for x in l if x[3] in o["ativos"]], [x for x in l if x[3] not in o["ativos"]], "regua" if o["id"] == "acaso" else "robo")
    for n, l in D.items():
        if "|" not in n:
            meus = {"EURUSD sessões": ["EURUSD"], "Ouro 24 meses": ["XAUUSD"]}.get(n, M + MET)
            tf = T[n][1] if n in T else "H1"
            nome = "Larry Williams" if n == "Larry" else ORIG.get(n) or "Brooks: " + n.rsplit(" ", 1)[0].lower()
            poe(nome, tf, [x for x in l if x[3] in meus], [x for x in l if x[3] not in meus], "robo" if n in ("Larry", "Andrea Unger") else "original")
    out.sort(key=lambda x: (-x["passou"], -(x["por100"] > 0), -x["t"]))
    Path("backend/ranking_testes.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf8")


if __name__ == "__main__":
    P = sys.argv[1]; D = {}
    jobs = [(P, n, a) for n in T for a in M + N + (MET if T[n][1] == "D1" else ["XAUUSD"])]
    jobs += [(P, "EURUSD sessões", a) for a in ("EURUSD", "GBPUSD", "AUDUSD", "NZDUSD")] + [(P, "Ouro 24 meses", a) for a in MET]
    jobs += [(P, f"{o}|{m}", a) for o in BR for m in ("sem", "com") for a in M + N]
    with ProcessPoolExecutor(6) as ex:
        for n, l in ex.map(um, jobs):
            D.setdefault(n, []).extend(l)
    (Path(P) / "fieis.pickle").write_bytes(pickle.dumps(D))
    velho = pickle.loads((Path(P) / "trades.pickle").read_bytes())
    ranking(D, velho)
    print(f"{'':26}{'n':>6} {'líquido':>8} {'t mês':>6} {'bruto':>7} | {'50%':>7} {'25%':>7} {'25%':>7} | {'novos':>7} {'2xcusto':>8} | hoje")
    for n, l in D.items():
        l.sort(); t0, t1 = l[0][0], l[-1][0]; cort = [t0 + (t1 - t0) * q for q in (.5, .75)]
        meus = {"EURUSD sessões": ["EURUSD"], "Ouro 24 meses": ["XAUUSD"]}.get(n, M + MET)
        q, nov = [x for x in l if x[3] in meus], [x for x in l if x[3] not in meus]
        ps = [[x for x in q if x[0] < cort[0]], [x for x in q if cort[0] <= x[0] < cort[1]], [x for x in q if x[0] >= cort[1]]]
        a, b, c = res(q); pc = [res(x)[1] for x in ps]; nv = res(nov)[1]; dc = res(q, 1)[1]
        h = ""
        if n in T and T[n][2]:
            v = res([(x["t"], x["r"], x["custo"], x["ativo"]) for x in velho[T[n][2]] if x["ativo"] in O.POR_ID[T[n][2]]["ativos"]]); h = f"{v[1]:+.3f} (n={v[0]}, t={v[2]:+.1f})"
        ok = "  PASSA" if min(pc) > 0 and nv > 0 and dc > 0 and c >= 2 else ""
        print(f"{n:26}{a:6} {b:+8.3f} {c:+6.1f} {res(q, -1)[1]:+7.3f} | {pc[0]:+7.3f} {pc[1]:+7.3f} {pc[2]:+7.3f} | {nv:+7.3f} {dc:+8.3f} | {h}{ok}")
