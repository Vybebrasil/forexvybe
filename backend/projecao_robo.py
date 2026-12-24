"""Próxima entrada de um robô: a vela atual é levada, na conta, para preços acima e abaixo até a PRÓPRIA
regra dele disparar. Entrada, stop e alvo saem do código do robô, não de uma estimativa à parte.
Não prevê o preço: diz o que o método fará SE o preço chegar lá."""
from __future__ import annotations

import time

from .brooks import atr, ema
from .feed import TF_SECONDS

SORTEIO = {"acaso", "leeson"}
PASSOS = [0.25 * i for i in range(1, 13)] + [3.5, 4, 4.5, 5, 5.5, 6]      # em barras médias (ATR)
_cache: dict = {}


class _Feed:
    """O mesmo feed, com a última vela trocada e uma vela vazia depois dela (a "próxima")."""

    def __init__(self, feed, ativo, tf, bars):
        self.f, self.ativo, self.tf, self.bars, self.x = feed, ativo, tf, bars, None
        self.custo, self.dig, self.outros = feed.cost(ativo, bars), feed.digits(ativo), {}

    def candles(self, ativo, tf, n):
        if (ativo, tf) != (self.ativo, self.tf):
            if (ativo, tf) not in self.outros:
                self.outros[(ativo, tf)] = self.f.candles(ativo, tf, n)
            return self.outros[(ativo, tf)]
        if self.x is None:
            return self.bars
        u, x = self.bars[-1], self.x
        prox = {**u, "time": u["time"] + TF_SECONDS[tf], "open": x, "high": x, "low": x, "close": x}
        return self.bars[:-1] + [{**u, "close": x, "high": max(u["high"], x), "low": min(u["low"], x)}, prox]

    def cost(self, *_):
        return self.custo

    def digits(self, *_):
        return self.dig


def _busca(feed, op, ativo, bars) -> list[dict]:
    fk = _Feed(feed, ativo, op["tf"], bars)
    u, A, n = bars[-1], atr(bars, 14)[-2], len(bars)
    antes = {(t["entrada_t"], t["dir"]) for t in op["fn"](fk, ativo, op["tf"], n)}

    def novo(x):
        fk.x = x
        ts = [t for t in op["fn"](fk, ativo, op["tf"], n) if t["entrada_t"] >= u["time"] and (t["entrada_t"], t["dir"]) not in antes]
        return ts[-1] if ts else None

    def plano(x, t, agora=False):
        toca = t["entrada_t"] == u["time"] or t["status"] == "pendente"
        return {"dir": t["dir"], "gatilho": round(x, fk.dig), "entrada": t["entrada"], "stop": t["stop"], "alvo": t.get("alvo"),
                "setup": t.get("setup"), "toca": toca, "agora": agora}

    t = novo(u["close"])
    if t:
        return [plano(u["close"], t, True)]
    out = []
    for lado in (1, -1):
        ant = 0.0
        for p in PASSOS:
            t = novo(u["close"] + lado * p * A)
            if not t:
                ant = p
                continue
            lo, hi = ant, p                          # refina: menor caminho que já dispara
            for _ in range(6):
                m = (lo + hi) / 2
                tm = novo(u["close"] + lado * m * A)
                if tm:
                    hi, t = m, tm
                else:
                    lo = m
            out.append(plano(u["close"] + lado * hi * A, t))
            break
    return out


def _espera(oid, bars, rd) -> dict | None:
    """Métodos em dois passos: a região aonde o preço precisa ir antes."""
    c = [b["close"] for b in bars]
    if oid in ("brooks_scalper", "brooks_swing", "brooks_disciplinado", "brooks_fiel", "brooks_forca", "raschke_grail"):
        return {"preco": ema(c, 20)[-2], "txt": "Espera o preço recuar até a média de 20 e virar a favor da tendência."}
    if oid == "spike_canal":
        return {"preco": ema(c, 20)[-2], "txt": "Espera o canal quebrar (fechar do outro lado da média de 20) e dar a 2ª entrada."}
    if oid in ("caca_falso", "brooks_range"):
        hi, lo = max(b["high"] for b in bars[-22:-2]), min(b["low"] for b in bars[-22:-2])
        return {"preco": hi if hi - c[-1] < c[-1] - lo else lo, "txt": "Espera o preço testar a borda da lateral e voltar para dentro."}
    if oid in ("elastico", "raschke_soup"):
        l = [x["preco"] for x in rd["linhas"]]
        return {"preco": min(l, key=lambda p: abs(p - c[-1])), "txt": "Espera o preço fechar fora da faixa e depois fechar de volta para dentro." if oid == "elastico" else "Espera o preço furar a máxima ou a mínima de 20 barras e fechar de volta."} if l else None
    if oid == "smc" and rd["caixas"]:
        lado = rd.get("lado")
        z = [x for x in rd["caixas"] if (x["cor"] == "green") == (lado == 1)]
        if z:
            b = min(z, key=lambda x: abs((x["hi"] + x["lo"]) / 2 - c[-1]))
            return {"preco": b["hi"] if lado == 1 else b["lo"], "txt": "Espera o preço voltar até o vazio (FVG) a favor da tendência."}
    return None


SAIDA = {     # quem não tem alvo fixo
    "tartaruga": "ao perder o canal de 20 dias", "dennis": "ao perder o canal de 10 dias", "livermore": "ao perder o canal de 10 dias",
    "tudor_jones": "ao cruzar a média de 50", "seykota": "no cruzamento contrário das médias", "larry_fiel": "na primeira abertura de dia com lucro",
    "connors": "ao cruzar a média de 5", "unger": "no fim do dia", "equipe": "cada um sai pela própria regra",
}
SEM = {
    "seykota": "Ele só age quando as médias de 15 e 150 se cruzam, e elas ainda estão longe disso.",
    "londres": "Só entra entre 4h e 7h de Brasília, quando o preço rompe a faixa da Ásia, uma vez por dia.",
    "londres_parado": "Só entra entre 4h e 7h de Brasília, no rompimento da faixa da Ásia, e só se o dia anterior andou menos da metade do normal.",
    "londres_inv": "Só entra entre 4h e 7h de Brasília, quando o rompimento da faixa da Ásia falha, uma vez por dia.",
    "larry_fiel": "Uma entrada por dia. A próxima conta começa na abertura do dia seguinte.",
    "unger": "Só entra se ontem foi um dia indeciso, no rompimento da máxima ou da mínima de ontem. Uma entrada por dia.",
    "equipe": "Nenhum dos três tem gatilho por perto agora.",
    "bollinger": "As faixas não estão apertadas o bastante. Sem aperto, ele não entra.",
    "livermore": "O preço não está comprimido o bastante. Sem compressão, ele não entra.",
    "acaso": "Sorteia a hora e o lado. Não existe próxima entrada para mostrar.",
    "leeson": "Sorteia a hora e o lado. Não existe próxima entrada para mostrar.",
}


def proxima(feed, op, ativo, bars, trades, rd) -> dict:
    """{tipo: aberto | ordem | gatilho | espera | nada, planos, txt}"""
    ab = [t for t in trades if t["status"] == "aberto"]
    if ab:
        t = ab[-1]
        varias = op["id"].startswith("brooks") or op["id"] in ("caca_falso", "spike_canal", "equipe")     # estes não esperam a anterior fechar
        return {"tipo": "aberto", "txt": "" if varias else "Só procura outra entrada depois de sair desta.",
                "planos": [{k: t.get(k) for k in ("dir", "entrada", "stop", "alvo", "setup", "entrada_t")}]}
    pe = [t for t in trades if t["status"] == "pendente"]
    if pe:
        return {"tipo": "ordem", "txt": "", "planos": [{**{k: t.get(k) for k in ("dir", "entrada", "stop", "alvo", "setup")}, "gatilho": t["entrada"], "toca": True} for t in pe[-1:]]}
    oid = op["id"]
    if oid in SORTEIO or len(bars) < 60:
        return {"tipo": "nada", "txt": SEM.get(oid, "Sem dados suficientes."), "planos": []}
    ch = (oid, ativo)
    c = _cache.get(ch)
    if not c or c[0] != bars[-1]["time"] or time.time() - c[1] > 60:
        c = _cache[ch] = (bars[-1]["time"], time.time(), _busca(feed, op, ativo, bars[-700:]))
    if c[2]:
        return {"tipo": "gatilho", "txt": "Se a vela fechar além do vazio, ele não entra." if oid == "smc" else "", "planos": c[2]}
    e = _espera(oid, bars, rd)
    if e and e["preco"]:
        return {"tipo": "espera", "txt": e["txt"], "preco": e["preco"], "planos": []}
    return {"tipo": "nada", "txt": SEM.get(oid, "Nenhum preço próximo dispara uma entrada agora."), "planos": []}


# ------------------------------------------------------------------ por que entrou
_SETUP = {
    "S1-H1": "recuo curto numa tendência firme", "S1-H2": "o preço recuou em duas pernas e tentou retomar a tendência",
    "S1F-H2": "o preço recuou até a média de 20 e fez uma barra forte a favor da tendência",
    "S4-C": "o preço furou a borda da lateral, não teve força e voltou para dentro", "S4F-C": "o preço tentou furar a borda da lateral pela 2ª vez e falhou",
    "S5-H1": "primeiro recuo numa tendência forte", "S7-C": "2ª tentativa de virar na borda da lateral",
    "S8-H2": "recuo em duas pernas contado como no livro, a favor do tempo maior", "S10-C": "o canal quebrou e veio a 2ª entrada no sentido contrário",
}
_EQ = {"eq-larry": "larry_fiel", "eq-unger": "unger", "eq-connors": "connors"}
for _a, _b in (("S1-L1", "S1-H1"), ("S1-L2", "S1-H2"), ("S1F-L2", "S1F-H2"), ("S4-V", "S4-C"), ("S4F-V", "S4F-C"), ("S5-L1", "S5-H1"),
               ("S7-V", "S7-C"), ("S8-L2", "S8-H2"), ("S10-V", "S10-C")):
    _SETUP[_a] = _SETUP[_b]
_ROBO = {     # (compra, venda)
    "unger": ("rompeu a máxima de ontem, que foi um dia indeciso", "rompeu a mínima de ontem, que foi um dia indeciso"),
    "tartaruga": ("fechou acima da máxima de 55 dias", "fechou abaixo da mínima de 55 dias"),
    "dennis": ("fechou acima da máxima de 20 dias", "fechou abaixo da mínima de 20 dias"),
    "tudor_jones": ("acima da média de 200 dias e rompeu a máxima de 10 dias", "abaixo da média de 200 dias e rompeu a mínima de 10 dias"),
    "seykota": ("a média de 15 cruzou para cima da de 150", "a média de 15 cruzou para baixo da de 150"),
    "kotegawa": ("o preço caiu demais, 3,5 barras médias abaixo da média de 25", "o preço subiu demais, 3,5 barras médias acima da média de 25"),
    "raschke_grail": ("tendência de alta forte, recuo até a média de 20 e rompimento da barra do toque", "tendência de queda forte, recuo até a média de 20 e rompimento da barra do toque"),
    "raschke_soup": ("fez nova mínima de 20 barras, mas fechou de volta acima", "fez nova máxima de 20 barras, mas fechou de volta abaixo"),
    "larry_fiel": ("subiu metade do tamanho do dia anterior a partir da abertura", "caiu metade do tamanho do dia anterior a partir da abertura"),
    "connors": ("queda curta e exagerada dentro de uma tendência de alta", "alta curta e exagerada dentro de uma tendência de queda"),
    "bollinger": ("as faixas apertaram e o preço fechou acima delas", "as faixas apertaram e o preço fechou abaixo delas"),
    "livermore": ("o preço estava comprimido e rompeu a máxima de 20 dias", "o preço estava comprimido e rompeu a mínima de 20 dias"),
    "londres": ("rompeu o topo da faixa da Ásia na abertura de Londres", "rompeu o fundo da faixa da Ásia na abertura de Londres"),
    "londres_parado": ("depois de um dia parado, rompeu o topo da faixa da Ásia na abertura de Londres", "depois de um dia parado, rompeu o fundo da faixa da Ásia na abertura de Londres"),
    "londres_inv": ("furou o fundo da faixa da Ásia e fechou de volta dentro", "furou o topo da faixa da Ásia e fechou de volta dentro"),
    "elastico": ("saiu por baixo da faixa e fechou de volta para dentro", "saiu por cima da faixa e fechou de volta para dentro"),
    "smc": ("o preço voltou a um vazio (FVG) em tendência de alta", "o preço voltou a um vazio (FVG) em tendência de queda"),
    "niederhoffer": ("o preço caiu 2 desvios abaixo da média de 20", "o preço subiu 2 desvios acima da média de 20"),
    "ltcm": ("o preço caiu 1,5 desvio abaixo da média de 20", "o preço subiu 1,5 desvio acima da média de 20"),
}


def motivo(oid: str, t: dict) -> str:
    if oid in SORTEIO:
        return "sorteio: hora e lado sorteados, sem olhar o gráfico"
    if t.get("setup") in _EQ:
        oid = _EQ[t["setup"]]
        return {"larry_fiel": "Larry Williams", "unger": "Andrea Unger", "connors": "Larry Connors"}[oid] + ": " + _ROBO[oid][0 if t["dir"] == 1 else 1]
    if t.get("setup"):
        return _SETUP.get(t["setup"], t["setup"])
    return _ROBO.get(oid, ("", ""))[0 if t["dir"] == 1 else 1]
