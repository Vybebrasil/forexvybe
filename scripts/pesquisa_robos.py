"""Por que cada robô ganha ou perde, e se um filtro simples melhora.

Uso:  python -m scripts.pesquisa_robos baixar PASTA   (guarda as velas)
      python -m scripts.pesquisa_robos rodar  PASTA   (gera os trades de cada robô)
Cada trade sai com o resultado sem custo e com custo, e com o contexto conhecido ANTES da entrada.
"""
import pickle
import statistics
import sys
import time
from bisect import bisect_right
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from backend import operadores as O
from backend.brooks import atr, ema
from backend.feed import TF_SECONDS

NOVOS = ["USDCAD", "USDCHF", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP"]      # pares em que nenhum robô opera
TODOS = O.MAJORS + ["XAUUSD", "XAGUSD"] + NOVOS
LIMPO = 1546300800        # 01/01/2019
MAIOR = {"M5": ["M15", "H1"], "M15": ["H1", "H4"], "H1": ["H4"], "H4": [], "D1": []}     # o mesmo método em tempos maiores
QTD = {"M5": 100000, "M15": 100000, "H1": 60000, "H4": 30000, "D1": 8000}


class Guardado:
    """Feed de velas salvas em arquivo."""
    def __init__(self, pasta):
        self.p = Path(pasta)
        self.m = {}

    def _l(self, a):
        if a not in self.m:
            d = pickle.loads((self.p / f"{a}.pkl").read_bytes())
            # antes de 2019 a corretora entrega vela DIÁRIA dentro de H1 e H4: fora
            d["velas"] = {tf: v if tf == "D1" else [b for b in v if b["time"] >= LIMPO] for tf, v in d["velas"].items()}
            self.m[a] = d
        return self.m[a]

    def candles(self, a, tf, n, mostrar=False):
        return self._l(a)["velas"][tf][-n:]

    def cost(self, a, bars):
        d = self._l(a)
        sp = sorted(b["spread"] for b in bars[-2000:])
        return sp[len(sp) // 2] * d["point"] + d["fixo"]

    def digits(self, a):
        return self._l(a)["digits"]


def baixar(pasta):
    from backend.feed import make_feed
    f = make_feed()
    for a in TODOS:
        t, v = time.time(), {}
        for tf, n in QTD.items():
            while n >= 2000:
                v[tf] = f.candles(a, tf, n, mostrar=False)
                if len(v[tf]):
                    break
                n //= 2
        with f.lock:
            i = f.mt5.symbol_info(a)
        zero = [{**b, "spread": 0} for b in v["H1"][-5:]]
        (Path(pasta) / f"{a}.pkl").write_bytes(pickle.dumps({"velas": v, "point": i.point, "digits": i.digits, "fixo": f.cost(a, zero)}))
        print(a, {tf: (len(b), time.strftime("%Y-%m", time.gmtime(b[0]["time"]))) for tf, b in v.items()}, round(time.time() - t, 1), flush=True)


def contexto(f, a, tf):
    """Função que devolve o contexto só com velas já fechadas no instante t."""
    b, d = f.candles(a, tf, 10**9), f.candles(a, "D1", 10**9)
    tb, td, cb, cd = [x["time"] for x in b], [x["time"] for x in d], [x["close"] for x in b], [x["close"] for x in d]
    at, e50, e200, dat = atr(b, 14), ema(cd, 50), ema(cd, 200), atr(d, 14)
    sec = TF_SECONDS[tf]

    def ctx(t, lado, risco, custo):
        i, j = bisect_right(tb, t - sec) - 1, bisect_right(td, t - 86400) - 1
        if i < 260 or j < 205 or not at[i] or not e200[j] or not dat[j]:
            return None
        anda = sum(abs(cb[k] - cb[k - 1]) for k in range(i - 19, i + 1))
        g = time.gmtime(t)
        return {"custo": custo / risco if risco else 9, "d50": lado * (1 if cd[j] > e50[j] else -1), "d200": lado * (1 if cd[j] > e200[j] else -1),
                "er": abs(cb[i] - cb[i - 20]) / anda if anda else 0, "lado20": lado * (1 if cb[i] > cb[i - 20] else -1),
                "vol": at[i] / (statistics.median(x for x in at[i - 250:i] if x) or 1), "hora": g.tm_hour, "dia": g.tm_wday, "risco_d": risco / dat[j]}
    return ctx


def um(arg):
    pasta, oid, a, tf = arg
    f, op = Guardado(pasta), {**O.POR_ID[oid], "tf": tf}
    oid = oid if tf == O.POR_ID[oid]["tf"] else f"{oid}@{tf}"
    try:
        tr = op["fn"](f, a, op["tf"], 10**9)
        ctx, out = contexto(f, a, op["tf"]), []
        c = f.cost(a, f.candles(a, op["tf"], 10**9))
        vela = {b["time"]: b for b in f.candles(a, op["tf"], 10**9)}
        for t in tr:
            if t["status"] != "fechado" or t["r"] is None:
                continue
            R = abs(t["entrada"] - t["stop"])
            x = ctx(t["entrada_t"], t["dir"], R, c)
            if x:
                # stop e alvo na mesma vela: a simulação conta stop. "sorte" = o que mudaria se o alvo tivesse vindo antes
                b, alvo, d = vela.get(t["saida_t"]), t.get("alvo"), t["dir"]
                ambos = b and alvo and t["r"] < 0 and (b["high"] >= alvo if d == 1 else b["low"] <= alvo) and (b["low"] <= t["stop"] if d == 1 else b["high"] >= t["stop"])
                x["sorte"] = abs(alvo - t["entrada"]) / R + 1 if ambos else 0
                out.append({"t": t["entrada_t"], "fim": t["saida_t"], "dir": t["dir"], "r": t["r"], "bruto": t["r"] + x["custo"], "m": t.get("risco_mult", 1), "ativo": a, **x})
        return oid, a, out, None
    except Exception as e:
        return oid, a, [], f"{type(e).__name__}: {e}"


def rodar(pasta):
    tudo, t0 = {}, time.time()
    jobs = [(pasta, o["id"], a, tf) for o in O.OPERADORES for tf in [o["tf"]] + ([] if o["id"].startswith("londres") else MAIOR[o["tf"]]) for a in dict.fromkeys(o["ativos"] + NOVOS) if (Path(pasta) / f"{a}.pkl").exists()]
    with ProcessPoolExecutor(max_workers=6) as ex:
        for oid, a, out, erro in ex.map(um, jobs):
            tudo.setdefault(oid, []).extend(out)
            if erro:
                print("ERRO", oid, a, erro, flush=True)
    (Path(pasta) / "trades.pickle").write_bytes(pickle.dumps(tudo))
    print("pronto em", round(time.time() - t0), "s", {k: len(v) for k, v in tudo.items()})


if __name__ == "__main__":
    {"baixar": baixar, "rodar": rodar}[sys.argv[1]](sys.argv[2])
