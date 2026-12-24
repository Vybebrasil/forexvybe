"""Torneio de operadores virtuais.

Cada operador tem um estilo, gatilhos próprios e uma BANCA VIRTUAL de US$ 100, com lote de verdade:
mira o risco do perfil escolhido (1%, 2% ou 5%), arredonda para baixo no passo do lote e nunca menos que o mínimo (0,01). Duas coisas separadas, sempre:

- AO VIVO (forward): só trades com entrada DEPOIS do registro do operador. Cada trade é
  gravado em dados/operadores/<id>.json e CONGELADO quando fecha: se o cálculo mudar depois,
  o registro não muda. É isso que conta para confiar em alguém.
- CURRÍCULO: o que a mesma regra teria feito no histórico recente (simulação). Serve de
  referência, mas é fácil um currículo ser bonito por sorte.

O operador "Acaso" entra para lado sorteado com a mesma gestão: é a régua. Quem não bate
o Acaso ao vivo, com amostra decente, não tem vantagem demonstrada.
"""
from __future__ import annotations

import heapq
import json
import math
import statistics
import time
from pathlib import Path

from . import brooks, estrategias as E, fieis as Fi, guarda, lendas as Lg, tendencia as T
from .feed import TF_SECONDS

DIR = Path(__file__).resolve().parent.parent / "dados" / "operadores"
DIR.mkdir(parents=True, exist_ok=True)
BANCA_INICIAL = 100.0
# perfil: (quanto mira arriscar por trade, teto quando o lote mínimo obriga a arriscar mais)
PERFIS = {"cauteloso": (0.01, 0.02), "equilibrado": (0.02, 0.05), "agressivo": (0.05, 0.10)}
PADRAO = "equilibrado"
JANELAS = (30, 60, 90, 180)   # dias
CV_VERSAO = 4                 # muda quando a conta do currículo muda: refaz os salvos
CTX_TF = {"M1": "M15", "M5": "H1", "M15": "H4", "M30": "H4", "H1": "H4", "H4": "D1", "D1": "W1"}
MAJORS = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"]


# ------------------------------------------------------------------ geradores de trades
def _brooks(feed, ativo, tf, n, setups, gestao, so_a_favor=False, horas_utc=None):
    bars = feed.candles(ativo, tf, n)
    if len(bars) < 100:
        return []
    ctx = None
    ctf = CTX_TF.get(tf)
    if ctf:
        cb = feed.candles(ativo, ctf, min(20000, n * TF_SECONDS[tf] // TF_SECONDS[ctf] + 150))
        ctx = brooks.ctx_always_in(cb, TF_SECONDS[ctf])
    sec = TF_SECONDS[tf]
    res = brooks.analyze(bars, sec, feed.digits(ativo), feed.cost(ativo, bars), ctx, False, gestao)
    out = []
    for s in res["sinais"]:
        if s["setup"] not in setups:
            continue
        if so_a_favor and s["a_favor_ctx"] is not True:
            continue
        if horas_utc and not (horas_utc[0] <= time.gmtime(s["time"] + sec).tm_hour < horas_utc[1]):
            continue
        st = s["resultado"].get("status")
        base = {"dir": s["dir"], "entrada_t": s["time"] + sec, "entrada": s["entrada"], "stop": s["stop"],
                "alvo": s["alvo2"] if gestao in ("parcial", "mm") else s["alvo1"] if gestao == "scalp1R" else
                s["entrada"] + s["dir"] * 2 * abs(s["entrada"] - s["stop"]), "setup": s["setup"]}
        if st == "fechado":
            out.append({**base, "status": "fechado", "r": s["resultado"]["r"],
                        "saida_t": s["time"] + sec * (s["resultado"].get("barras", 1) + 1), "saida": None})
        elif st == "em_andamento":
            out.append({**base, "status": "aberto", "r": None, "saida_t": None, "saida": None})
        elif st == "aguardando":
            out.append({**base, "status": "pendente", "r": None, "saida_t": None, "saida": None})
    return out


def _tartaruga(feed, ativo, tf, n):
    bars = feed.candles(ativo, tf, n)
    if len(bars) < 80:
        return []
    e = T.donchian_estado(bars, feed.cost(ativo, bars))
    out = [{"dir": t["dir"], "entrada_t": t["entrada_t"], "entrada": t["entrada"], "stop": t["stop"], "alvo": None,
            "status": "fechado", "r": t["r"], "saida_t": t["saida_t"], "saida": t["saida"]} for t in e["trades"]]
    if e["aberta"]:
        a = e["aberta"]
        out.append({"dir": a["dir"], "entrada_t": a["entrada_t"], "entrada": a["entrada"], "stop": a["stop"],
                    "alvo": None, "status": "aberto", "r": None, "r_atual": a["r_atual"], "saida_t": None, "saida": None})
    return out


def _londres(feed, ativo, tf, n):
    bars = feed.candles(ativo, tf, n)
    return E.rompimento_londres(bars, feed.cost(ativo, bars), feed.digits(ativo)) if len(bars) > 200 else []


def dia_parado(feed, ativo, n_h1=700) -> dict[int, float]:
    """{dia UTC: quanto o dia útil ANTERIOR andou, em relação à média de 14 dias}. Só usa dias já fechados.
    Mesma conta do teste de 2011 a 2026: dia de 00h a 24h UTC, sem fim de semana."""
    dias: dict[int, list] = {}
    for b in feed.candles(ativo, "H1", n_h1):
        d = b["time"] // 86400
        if (d + 3) % 7 < 5:
            x = dias.setdefault(d, [b["high"], b["low"], b["close"]])
            x[0], x[1], x[2] = max(x[0], b["high"]), min(x[1], b["low"]), b["close"]
    ds = sorted(dias)[1:]                  # o primeiro pode estar pela metade
    out, tr = {}, []
    for i, d in enumerate(ds):
        if i >= 15 and len(tr) >= 14:
            h, l, _ = dias[ds[i - 1]]
            out[d] = (h - l) / (sum(tr[-14:]) / 14)
        if i:
            h, l, _ = dias[d]
            f = dias[ds[i - 1]][2]
            tr.append(max(h, f) - min(l, f))
    return out


def _londres_parado(feed, ativo, tf, n):
    ts = _londres(feed, ativo, tf, n)
    k = dia_parado(feed, ativo, n // 4 + 700) if ts else {}
    return [t for t in ts if k.get(t["entrada_t"] // 86400, 9) < 0.5]


def _elastico(feed, ativo, tf, n):
    bars = feed.candles(ativo, tf, n)
    return E.reversao_media(bars, feed.cost(ativo, bars)) if len(bars) > 100 else []


def _acaso(feed, ativo, tf, n):
    bars = feed.candles(ativo, tf, n)
    return E.acaso(bars, feed.cost(ativo, bars), ativo) if len(bars) > 100 else []


def _com_barras(fn, minimo=250, precisa_ativo=False):
    """Adapta uma estratégia fn(bars, custo[, ativo]) ao formato dos operadores."""
    def gerar(f, a, tf, n):
        bars = f.candles(a, tf, n)
        if len(bars) < minimo:
            return []
        c = f.cost(a, bars)
        return fn(bars, c, a) if precisa_ativo else fn(bars, c)
    return gerar


def _arredonda(f, a, ts):
    d = f.digits(a)
    return [{**t, "entrada": round(t["entrada"], d), "stop": round(t["stop"], d)} for t in ts]


def _equipe(f, a, tf, n):
    """Larry, Unger e Connors na mesma banca. Se dois entram juntos para o mesmo lado, conta uma vez."""
    out = {}
    for nome, fn, tfx, nx in (("larry", lambda b, c: Fi.larry(b, c, True), tf, n), ("unger", lambda b, c: Fi.unger(b, c, True), tf, n),
                              ("connors", Lg.connors_rsi2, "H4", n // 16 + 300)):
        for t in _com_barras(fn)(f, a, tfx, nx):
            out.setdefault((t["entrada_t"], t["dir"]), {**t, "setup": "eq-" + nome})
    return _arredonda(f, a, sorted(out.values(), key=lambda t: t["entrada_t"]))


def _tendencia(n_ent, n_sai, stop):
    def gerar(f, a, tf, n):
        bars = f.candles(a, tf, n)
        if len(bars) < 80:
            return []
        e = T.donchian_estado(bars, f.cost(a, bars), n_ent, n_sai, stop)
        out = [{"dir": t["dir"], "entrada_t": t["entrada_t"], "entrada": t["entrada"], "stop": t["stop"], "alvo": None,
                "status": "fechado", "r": t["r"], "saida_t": t["saida_t"], "saida": t["saida"]} for t in e["trades"]]
        if e["aberta"]:
            x = e["aberta"]
            out.append({"dir": x["dir"], "entrada_t": x["entrada_t"], "entrada": x["entrada"], "stop": x["stop"], "alvo": None,
                        "status": "aberto", "r": None, "r_atual": x["r_atual"], "saida_t": None, "saida": None})
        return out
    return gerar


def _seykota(f, a, tf, n):
    bars = f.candles(a, tf, n)
    if len(bars) < 200:
        return []
    return [{**t, "alvo": None, "status": "fechado"} for t in T.ema_cross(bars, f.cost(a, bars), 15, 150, 3.0)]


MAJ_OURO = MAJORS + ["XAUUSD"]

LENDAS = [
    {"id": "kotegawa", "nome": "Takashi Kotegawa", "emoji": "🇯🇵", "grupo": "lendas", "estilo": "Compra o exagero (desvio da média de 25)",
     "bio": "Trader japonês conhecido como BNF. Segundo relatos, transformou cerca de 1,6 milhão de ienes em mais de 20 bilhões nos anos 2000. "
            "Ficou famoso pelo caso J-Com (2005), quando lucrou com uma ordem errada de outro banco. Seu método mais citado é a 'taxa de desvio': "
            "comprar ações muito abaixo da média de 25 dias.",
     "regras": "Só inspirado: ele comprava ações no diário. Aqui, forex no H4, nos dois lados: quando o preço se afasta mais de 3,5 ATR da média de 25, entra contra o exagero. "
               "Alvo: volta à média. Stop de 2 ATR. Sai em 30 barras.",
     "tf": "H4", "ativos": MAJ_OURO, "n_vivo": 1500, "n_cv": 6000, "fn": _com_barras(Lg.kotegawa)},
    {"id": "tudor_jones", "nome": "Paul Tudor Jones", "emoji": "🎩", "grupo": "lendas", "estilo": "Só a favor da média de 200 dias",
     "bio": "Gestor macro americano, fundador da Tudor Investment. Ficou famoso por prever e lucrar com o crash de 1987. Sua regra mais citada: "
            "'nada de bom acontece abaixo da média de 200 dias'. Obsessivo com defesa: 'a defesa é dez vezes mais importante que o ataque'.",
     "regras": "D1: só compra com o preço acima da média de 200 (só vende abaixo). Entra no rompimento de 10 dias a favor, stop de 3 ATR, "
               "sai quando o fechamento cruza a média de 50. Dele é só a média de 200; o resto é adaptação nossa.",
     "tf": "D1", "ativos": MAJ_OURO, "n_vivo": 600, "n_cv": 3000, "fn": _com_barras(Lg.tudor_jones)},
    {"id": "dennis", "nome": "Richard Dennis", "emoji": "🐢", "grupo": "lendas", "estilo": "Tartarugas, sistema 1 (20/10)",
     "bio": "Trader de commodities de Chicago. Em 1983 apostou com William Eckhardt que trading podia ser ensinado: treinou as 'Tartarugas' com "
            "regras fixas de rompimento, e várias delas ganharam milhões. Também teve grandes perdas em 1987–88.",
     "regras": "Sistema 1 das Tartarugas, no D1: compra o rompimento de 20 dias, vende o rompimento de 20 dias para baixo, sai no rompimento contrário "
               "de 10 dias. Stop de 2 ATR. (A 🐢 Tartaruga original usa o sistema 2, de 55/20.)",
     "tf": "D1", "ativos": ["XAUUSD", "XAGUSD"] + MAJORS, "n_vivo": 400, "n_cv": 3000, "fn": _tendencia(20, 10, 2.0)},
    {"id": "seykota", "nome": "Ed Seykota", "emoji": "🖥️", "grupo": "lendas", "estilo": "Pioneiro do trend following por computador",
     "bio": "Engenheiro do MIT, pioneiro dos sistemas de tendência computadorizados nos anos 1970, entrevistado no livro Market Wizards. "
            "Frase famosa: 'a tendência é sua amiga, até o fim quando ela vira'. Defende cortar perdas rápido e deixar o lucro correr.",
     "regras": "D1: cruzamento das médias exponenciais de 15 e 150 dias. Compra quando a curta cruza para cima, vende quando cruza para baixo. "
               "Stop de 3 ATR. No original ele só compra ou fica de fora, sem stop.",
     "tf": "D1", "ativos": MAJ_OURO, "n_vivo": 600, "n_cv": 3000, "fn": _seykota},
    {"id": "raschke_grail", "nome": "Linda Raschke · Holy Grail", "emoji": "🏆", "grupo": "lendas", "estilo": "Pullback na média em tendência forte",
     "bio": "Trader americana de curto prazo, entrevistada em New Market Wizards e coautora de Street Smarts (1995), com Larry Connors. "
            "O 'Holy Grail' é um dos setups mais conhecidos do livro.",
     "regras": "H1: com a tendência forte (ADX acima de 30), espera o preço recuar até a média exponencial de 20 e entra no rompimento da barra "
               "que tocou a média, a favor da tendência. Stop na outra ponta da barra, alvo de 2x o risco.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000, "fn": _com_barras(Lg.holy_grail)},
    {"id": "raschke_soup", "nome": "Linda Raschke · Turtle Soup", "emoji": "🥣", "grupo": "lendas", "estilo": "Contra o rompimento das Tartarugas",
     "bio": "Também do Street Smarts: em vez de comprar o rompimento de 20 dias como as Tartarugas, aposta que ele falha e entra contra.",
     "regras": "H4: o preço faz nova mínima (ou máxima) de 20 barras, mas fecha de volta para dentro, e a anterior foi há 4 barras ou mais. "
               "Entra contra na abertura seguinte. Stop além do novo extremo, alvo de 2x o risco.",
     "tf": "H4", "ativos": MAJ_OURO, "n_vivo": 1500, "n_cv": 6000, "fn": _com_barras(Lg.turtle_soup)},
    {"id": "larry_fiel", "nome": "Larry Williams", "emoji": "🚀", "grupo": "lendas", "estilo": "Rompimento de volatilidade no dia",
     "bio": "Trader americano que venceu o campeonato Robbins World Cup de 1987, transformando US$ 10 mil em mais de US$ 1,1 milhão em um ano "
            "(cerca de 11.000%). Conhecido pelo 'rompimento de volatilidade' e pelo indicador Williams %R.",
     "regras": "Compra quando o preço sobe metade do tamanho do dia anterior a partir da abertura do dia; vende quando cai a metade. "
               "Stop na abertura do dia. Sai na primeira abertura de dia em que estiver no lucro, ou no 5º dia. "
               "Versão refeita em 15/12/2026 a partir do método original (a antiga pulava as segundas-feiras e saía cedo demais); o placar ao vivo começou do zero.",
     "tf": "M15", "ativos": MAJ_OURO, "n_vivo": 3000, "n_cv": 20000, "fn": lambda f, a, tf, n: _arredonda(f, a, _com_barras(lambda b, c: Fi.larry(b, c, True))(f, a, tf, n))},
    {"id": "unger", "nome": "Andrea Unger", "emoji": "🏆", "grupo": "lendas", "estilo": "Rompe a máxima de ontem depois de um dia indeciso",
     "bio": "Engenheiro italiano, várias vezes campeão do World Cup Trading Championships, com dinheiro real: 672% em 2008, 115% em 2009 e 240% em 2010. "
            "Só opera por sistema. Esses anos foram de campeonato, com risco muito alto por trade.",
     "regras": "Se ontem foi um dia indeciso (o corpo do dia ocupou até metade do tamanho dele), compra no rompimento da máxima de ontem ou vende no da mínima. "
               "Stop de metade do tamanho de ontem. Sai no fim do dia. A ideia é dele; o tamanho do stop é escolha nossa, porque ele usa um valor fixo em dinheiro.",
     "tf": "M15", "ativos": MAJ_OURO, "n_vivo": 3000, "n_cv": 20000, "fn": lambda f, a, tf, n: _arredonda(f, a, _com_barras(lambda b, c: Fi.unger(b, c, True))(f, a, tf, n))},
    {"id": "connors", "nome": "Larry Connors · RSI(2)", "emoji": "📉", "grupo": "lendas", "estilo": "Compra a queda curta dentro da tendência",
     "bio": "Autor de 'Short Term Trading Strategies That Work'. Popularizou o RSI de 2 períodos: comprar quedas curtas e exageradas "
            "dentro de uma tendência de alta.",
     "regras": "H4: acima da média de 200 e com RSI(2) abaixo de 10, compra (vende no espelho: abaixo da média e RSI acima de 90). "
               "Sai quando fecha do outro lado da média de 5, stop de 3 ATR, máximo de 20 barras. O original é no diário, com RSI até 5 e sem stop.",
     "tf": "H4", "ativos": MAJ_OURO, "n_vivo": 1500, "n_cv": 6000, "fn": _com_barras(Lg.connors_rsi2)},
    {"id": "bollinger", "nome": "John Bollinger · Squeeze", "emoji": "📊", "grupo": "lendas", "estilo": "Explosão depois do aperto",
     "bio": "Criador das Bandas de Bollinger nos anos 1980. O 'squeeze' é a ideia de que períodos de volatilidade muito baixa antecedem "
            "movimentos fortes.",
     "regras": "H1: quando as bandas ficam no aperto mais estreito dos últimos 120 períodos e o preço fecha fora delas, entra a favor. "
               "Stop na média de 20, alvo de 2x o risco.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000, "fn": _com_barras(Lg.bollinger_squeeze)},
    {"id": "livermore", "nome": "Jesse Livermore", "emoji": "📜", "grupo": "lendas", "estilo": "Rompimento depois da compressão",
     "bio": "O especulador mais famoso do início do século 20, retratado em 'Reminiscências de um Operador da Bolsa'. Ganhou fortunas, "
            "inclusive vendendo no crash de 1929, e quebrou várias vezes por excesso de alavancagem.",
     "regras": "D1: quando o range de 20 dias fica muito comprimido (menos de 60% do normal no último ano) e o preço rompe, entra a favor. "
               "Stop de 2 ATR, sai quando perde a mínima (ou máxima) de 10 dias.",
     "tf": "D1", "ativos": MAJ_OURO, "n_vivo": 600, "n_cv": 3000, "fn": _com_barras(Lg.livermore, 300)},
]

QUEBRADORES = [
    {"id": "leeson", "nome": "Nick Leeson", "emoji": "💣", "grupo": "quebraram", "estilo": "Martingale: dobra a aposta para recuperar",
     "bio": "Operador do Barings Bank em Singapura. Escondeu perdas numa conta secreta (a '88888') e, depois do terremoto de Kobe em 1995, "
            "dobrou as apostas no Nikkei para recuperar. O prejuízo, de cerca de 827 milhões de libras, quebrou o banco mais antigo da Inglaterra.",
     "regras": "Entradas sorteadas, como o Acaso, mas DOBRA o risco depois de cada perda (1%, 2%, 4%, 8%...) e volta a 1% depois de um ganho. "
               "Parece funcionar até a sequência ruim que leva a conta inteira.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000, "fn": _com_barras(Lg.leeson_martingale, 100, True)},
    {"id": "niederhoffer", "nome": "Victor Niederhoffer", "emoji": "🧨", "grupo": "quebraram", "estilo": "Aposta contra o exagero, sem stop",
     "bio": "Gestor e campeão de squash, muito respeitado nos anos 1990. Quebrou o fundo em 1997 (crise asiática e venda de opções no S&P) "
            "e de novo em 2007. Em comum: apostar que o exagero volta e se recusar a cortar a perda.",
     "regras": "H4: o preço passa 2 desvios da média de 20 e ele entra contra. Só sai quando o preço volta à média. Não usa stop: o único "
               "limite é a chamada de margem, 15 ATR adiante.",
     "tf": "H4", "ativos": MAJ_OURO, "n_vivo": 1500, "n_cv": 6000, "fn": _com_barras(Lg.niederhoffer, 100)},
    {"id": "ltcm", "nome": "LTCM", "emoji": "🏦", "grupo": "quebraram", "estilo": "Centavos na frente do rolo compressor",
     "bio": "Fundo de 1994–1998 com dois ganhadores do Nobel (Merton e Scholes). Ganhava pouco por operação com alavancagem enorme, "
            "apostando que pequenas distorções se corrigem. Com o calote russo de 1998, as distorções aumentaram e o fundo quebrou; o Fed de Nova York "
            "organizou um resgate de cerca de US$ 3,6 bilhões.",
     "regras": "H1: preço 1,5 desvio fora da média, entra contra com alvo minúsculo (0,3 ATR) e stop longe (4 ATR), arriscando 3x o normal. "
               "Ganha quase sempre, pouco; quando perde, perde muito.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000, "fn": _com_barras(Lg.ltcm, 100)},
]

OPERADORES = [
    {"id": "tartaruga", "nome": "Tartaruga", "emoji": "🐢", "estilo": "Segue tendência no diário",
     "regras": "Compra quando o fechamento rompe a máxima de 55 dias e vende quando rompe a mínima. Sai quando perde a mínima "
               "(ou máxima) de 20 dias. Stop inicial de 2 ATR. Poucos trades, longos. Perde muitas vezes pouco e ganha raramente muito.",
     "tf": "D1", "ativos": ["XAUUSD", "XAGUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD"], "n_vivo": 400, "n_cv": 2000,
     "fn": lambda f, a, tf, n: _tartaruga(f, a, tf, n)},
    {"id": "brooks_scalper", "nome": "Brooks Scalper", "emoji": "⚡", "estilo": "Pullbacks rápidos no M5",
     "regras": "Opera o pullback em 2 pernas (H2/L2) a favor da tendência no M5, inclusive a versão confirmada. Entra com ordem stop "
               "na barra de sinal, realiza metade em 1x o risco e deixa o resto correr até o alvo 2.",
     "tf": "M5", "ativos": ["EURUSD", "GBPUSD"], "n_vivo": 1500, "n_cv": 56000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S1-H2", "S1-L2", "S1F-H2", "S1F-L2"}, "parcial")},
    {"id": "brooks_swing", "nome": "Brooks Swing", "emoji": "🌊", "estilo": "Setups confirmados no H1",
     "regras": "Só setups mais exigentes no H1: pullback confirmado (toque na média + barra de reversão forte) e a 2ª falha de "
               "rompimento. Posição inteira com alvo de 2x o risco.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S1F-H2", "S1F-L2", "S4F-C", "S4F-V"}, "swing2R")},
    {"id": "caca_falso", "nome": "Caça-Falso", "emoji": "🪤", "estilo": "Falsos rompimentos no M15",
     "regras": "Quando o preço rompe a borda de uma lateralização e volta para dentro com barra fraca, entra no sentido contrário "
               "(o Brooks diz que a maioria dos rompimentos de lateral falha). Alvo de 1x o risco.",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S4-C", "S4-V", "S4F-C", "S4F-V"}, "scalp1R")},
    {"id": "londres", "nome": "Londres", "emoji": "🇬🇧", "estilo": "Rompimento da abertura de Londres",
     "regras": "Marca a faixa da sessão asiática (21h–4h de Brasília, no horário de inverno de lá). Entre 4h e 7h, entra no primeiro rompimento da faixa, "
               "stop no outro lado, alvo de 1x o risco. Encerra às 13h se nada acontecer.",
     "tf": "M15", "ativos": ["EURUSD", "GBPUSD"], "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: _londres(f, a, tf, n)},
    {"id": "londres_parado", "nome": "Londres após dia parado", "emoji": "🌙", "estilo": "O Londres, só depois de um dia muito parado",
     "regras": "Mesmas entradas, stop e alvo do Londres, mas só opera quando o dia anterior andou menos da metade do normal "
               "(a média dos últimos 14 dias). Opera pouco: cerca de 39 vezes por ano nos 4 pares. "
               "O corte foi escolhido olhando o passado, então o que vale é o resultado ao vivo, a partir de 15/12/2026.",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000, "fn": _londres_parado},
    {"id": "londres_inv", "nome": "Londres Invertido", "emoji": "🔁", "estilo": "Aposta que o rompimento de Londres falha",
     "regras": "Mesma faixa asiática e mesma janela do Londres. Se a barra rompe a faixa mas FECHA de volta dentro, entra contra "
               "o rompimento. Stop logo além da barra, alvo no meio da faixa (no mínimo 1x o risco). Encerra às 13h. "
               "Criado depois da pesquisa: o único teste sistemático do rompimento de Londres no GBP/USD foi negativo.",
     "tf": "M15", "ativos": ["EURUSD", "GBPUSD"], "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: (lambda b: E.londres_invertido(b, f.cost(a, b), f.digits(a)) if len(b) > 200 else [])(f.candles(a, tf, n))},
    {"id": "brooks_disciplinado", "nome": "Brooks Disciplinado", "emoji": "🎯", "estilo": "H2/L2 só a favor do tempo maior, alvo 2R",
     "regras": "O que o próprio Al Brooks recomenda a quem está começando: só o pullback em 2 pernas (H2/L2) A FAVOR da tendência do "
               "tempo maior, só entre 4h e 13h de Brasília (Londres e Nova York), posição inteira com alvo de 2x o risco (swing, não scalp).",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S1-H2", "S1-L2", "S1F-H2", "S1F-L2"}, "swing2R", True, (7, 16))},
    {"id": "brooks_fiel", "nome": "Brooks Fiel", "emoji": "📘", "estilo": "H2/L2 contado como no livro, alvo medido",
     "regras": "Contagem do livro Trading Ranges: só compra o H2 depois que o pullback volta a cair abaixo da barra do H1 (nova perna), "
               "sem barra forte contra no pullback e sem ir fundo demais abaixo da média. Só a favor do tempo maior. Stop na barra de sinal; "
               "alvo no movimento medido (perna 2 = perna 1), zero a zero na metade do caminho.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S8-H2", "S8-L2"}, "mm", True)},
    {"id": "spike_canal", "nome": "Spike e Canal", "emoji": "📐", "estilo": "Fim do canal, alvo no início dele",
     "regras": "Do livro Trends (cap. 22): depois de um spike vem um canal. Quando o canal quebra (fecha do outro lado da média de 20) e "
               "surge a 2ª entrada (topo mais baixo depois de alta, ou fundo mais alto depois de queda), entra contra, com alvo no início "
               "do canal. Foi o único setup Brooks positivo fora da amostra no M15, mas caiu na validação em pares novos.",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S10-C", "S10-V"}, "swing2R")},
    {"id": "brooks_forca", "nome": "Brooks Tendência Forte", "emoji": "💪", "estilo": "1º pullback quando a tendência é forte",
     "regras": "Do livro Trends (cap. 19): conta 6 sinais de força nas últimas 10 barras (barras a favor, sombras pequenas, micro gaps, "
               "nenhuma barra forte contra, preço do lado certo da média, novo extremo). Com 4 ou mais, compra o primeiro pullback (H1) "
               "ou vende o L1. Alvo de 2x o risco.",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S5-H1", "S5-L1"}, "swing2R")},
    {"id": "brooks_range", "nome": "Brooks Range", "emoji": "↔️", "estilo": "Compra embaixo, vende em cima, na 2ª tentativa",
     "regras": "Do livro Trading Ranges (cap. 21): dentro de uma lateralização, espera a 2ª tentativa de virar perto da borda "
               "(fundo duplo no terço de baixo, topo duplo no terço de cima) com barra de reversão forte. Alvo no meio do range, "
               "com ganho pelo menos igual ao risco.",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: _brooks(f, a, tf, n, {"S7-C", "S7-V"}, "scalp1R")},
    {"id": "elastico", "nome": "Elástico", "emoji": "🪀", "estilo": "Reversão à média no H1",
     "regras": "Quando o preço estica para fora da banda de Bollinger (20, 2) e volta para dentro, aposta no retorno à média. "
               "Alvo na média de 20, stop de 1,5 ATR, sai em 24 horas.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000,
     "fn": lambda f, a, tf, n: _elastico(f, a, tf, n)},
    {"id": "smc", "nome": "SMC / ICT", "emoji": "🧲", "estilo": "Volta ao FVG a favor da tendência",
     "regras": "Conceitos do ICT/Smart Money, simplificados: quando se forma um FVG (vazio entre 3 barras) a favor da tendência "
               "(preço do lado certo da média de 50), espera a primeira volta do preço até o vazio e entra a favor, se ele não fechar além. "
               "Stop logo além do vazio, alvo de 2x o risco. Popular nas redes, mas sem evidência independente: está aqui para ser testado.",
     "tf": "M15", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 20000,
     "fn": lambda f, a, tf, n: (lambda b: Lg.smc_fvg(b, f.cost(a, b)) if len(b) > 200 else [])(f.candles(a, tf, n))},
    {"id": "acaso", "nome": "Acaso", "emoji": "🎲", "estilo": "Referência: entradas sorteadas",
     "regras": "Uma entrada por dia em hora e direção SORTEADAS, com a mesma gestão (stop 1,5 ATR, alvo 1x). Não tem técnica "
               "nenhuma: é a régua. Quem não ganha do Acaso não tem vantagem real.",
     "tf": "H1", "ativos": MAJORS, "n_vivo": 1500, "n_cv": 9000,
     "fn": lambda f, a, tf, n: _acaso(f, a, tf, n)},
    {"id": "equipe", "nome": "Equipe", "emoji": "⚖️", "estilo": "Larry Williams, Andrea Unger e Larry Connors na mesma banca",
     "regras": "Junta três jeitos de operar: Larry Williams e Andrea Unger entram em rompimentos, Larry Connors compra a queda curta dentro da tendência. "
               "Quando um vai mal, outro pode segurar. Se dois entram juntos para o mesmo lado, conta um trade só.",
     "tf": "M15", "ativos": MAJORS + ["XAUUSD"], "n_vivo": 3000, "n_cv": 20000, "fn": _equipe},
]
for _o in OPERADORES:
    _o.setdefault("grupo", "referencia" if _o["id"] == "acaso" else "sistemas")
    _o.setdefault("bio", "")
OPERADORES += LENDAS + QUEBRADORES
POR_ID = {o["id"]: o for o in OPERADORES}


# ------------------------------------------------------------------ registro ao vivo
def _arquivo(op_id):
    return DIR / f"{op_id}.json"


def _carregar(op_id):
    return guarda.ler(_arquivo(op_id), {"inicio": int(time.time()), "trades": {}})


SEG_TF = {"M1": 60, "M5": 300, "M15": 900, "M30": 1800, "H1": 3600, "H4": 14400, "D1": 86400, "W1": 604800}
PAUSA_MAX = 300   # sem ciclo por mais que isso = o servidor não estava acompanhando


def _visto_ao_vivo(entrada_t: int, agora: int, ultimo_ciclo: int | None, tf: str) -> bool:
    """O trade apareceu enquanto o servidor acompanhava o mercado?
    Exige ciclo anterior recente (senão é o preenchimento depois de uma pausa) e entrada recente
    (senão é histórico que chegou atrasado, ex: terminal que ficou sem conexão)."""
    if not ultimo_ciclo or agora - ultimo_ciclo > PAUSA_MAX:
        return False
    limite = 2 * SEG_TF[tf] + PAUSA_MAX
    dias = range(entrada_t // 86400, agora // 86400 + 1)
    if any((d + 3) % 7 == 5 for d in dias):       # passou por um sábado: mercado fechado
        limite += 52 * 3600
    return agora - entrada_t <= limite


def atualizar(feed, op_id) -> dict:
    """Roda o operador no histórico recente e grava os trades com entrada após o registro.
    Trade fechado no registro fica congelado. `ao_vivo` é decidido uma vez, quando o trade aparece."""
    op = POR_ID[op_id]
    reg = _carregar(op_id)
    ultimo_ciclo = reg.get("atualizado")
    pendentes = []
    for ativo in op["ativos"]:
        try:
            trades = op["fn"](feed, ativo, op["tf"], op["n_vivo"])
        except Exception as e:  # um ativo com problema não derruba o operador
            print(f"[operadores] {op_id} {ativo}: {e}")
            continue
        for t in trades:
            if t["entrada_t"] < reg["inicio"]:
                continue
            if t["status"] == "pendente":
                pendentes.append({**t, "ativo": ativo})
                continue
            chave = f'{ativo}|{t["entrada_t"]}|{t["dir"]}'
            atual = reg["trades"].get(chave)
            if atual and atual["status"] == "fechado":
                continue                       # congelado
            agora = int(time.time())
            reg["trades"][chave] = {
                **t, "ativo": ativo, "registrado": atual.get("registrado") if atual else agora,
                "ao_vivo": atual.get("ao_vivo", False) if atual
                else _visto_ao_vivo(t["entrada_t"], agora, ultimo_ciclo, op["tf"])}
    reg["pendentes"] = pendentes
    reg["atualizado"] = int(time.time())
    guarda.gravar(_arquivo(op_id), json.dumps(reg, ensure_ascii=False))
    return reg


_specs: dict[str, dict] = {}


def _spec(feed, ativo) -> dict | None:
    """Dólares que 1 lote perde por 1,0 de preço, lote mínimo e passo. Usa o câmbio de hoje também para o passado."""
    c = _specs.get(ativo)
    if c and time.time() - c["t"] < 3600:
        return c
    v = feed.valores(ativo)
    if not v:
        return c
    usd = v.get("usd") or 1.0       # quanto vale US$ 1 na moeda da conta
    conta = feed.account() or {}
    _specs[ativo] = {"t": time.time(), "alav": conta.get("alavancagem") or 100, "preco": v["tick_valor"] / v["tick"] / usd, "min": v["lote_min"], "passo": v["passo"]}
    return _specs[ativo]


def _lote(sp, entrada, stop, banca, mult=1.0, perfil=PADRAO) -> tuple[float, float, bool]:
    """(lote, risco em US$, cabe). Mira o risco do perfil x mult; se der menos que o mínimo, usa o mínimo até o teto x mult.
    Nunca mais do que a margem da conta permite abrir."""
    alvo, limite = PERFIS[perfil]
    por_lote = abs(entrada - stop) * sp["preco"]
    teto = math.floor(banca * sp["alav"] / (entrada * sp["preco"]) / sp["passo"]) * sp["passo"]
    lote = math.floor(banca * alvo * mult / por_lote / sp["passo"] + 1e-9) * sp["passo"] if por_lote > 0 else 0
    lote = min(lote, teto)
    if lote >= sp["min"]:
        return round(lote, 2), lote * por_lote, True
    risco = sp["min"] * por_lote
    return sp["min"], risco, teto >= sp["min"] and 0 < risco <= banca * limite * mult


def _metricas(feed, trades: list[dict], perfil=PADRAO) -> tuple[dict, list[dict]]:
    """Opera os trades com uma banca de US$ 100 e lote real. O lote sai da banca que existe na hora da entrada.
    Devolve o resumo e os trades com lote, risco, lucro e banca (ou cabe=False, quando o lote mínimo arrisca demais)."""
    banca = pico = BANCA_INICIAL
    dd, curva, quebrou_em, out, abertos, usados = 0.0, [], None, [], [], []

    def fecha(ate):
        nonlocal banca, pico, dd, quebrou_em
        while abertos and abertos[0][0] <= ate:
            _, _, t = heapq.heappop(abertos)
            if quebrou_em:
                t["cabe"] = False
                continue
            banca += t["lucro"]
            if banca <= BANCA_INICIAL * 0.01:          # sobrou menos de US$ 1: quebrou
                banca, quebrou_em = 0.0, t["saida_t"]
            t["banca"] = round(banca, 2)
            usados.append(t)
            pico = max(pico, banca)
            dd = min(dd, banca / pico - 1)
            curva.append([t["saida_t"], round(banca, 2)])

    ideal = []
    for n, t in enumerate(sorted(trades, key=lambda t: t["entrada_t"])):
        fecha(t["entrada_t"])
        t = {**t, "cabe": False, "lote": None}
        out.append(t)
        sp = _spec(feed, t["ativo"])
        if not sp:
            continue
        mult, dist = t.get("risco_mult", 1), abs(t["entrada"] - t["stop"])
        ideal.append(dist * sp["preco"] * sp["min"] / PERFIS[perfil][0] / mult)
        if quebrou_em:
            continue
        lote, risco, cabe = _lote(sp, t["entrada"], t["stop"], banca, mult, perfil)
        t |= {"lote": lote, "risco": round(risco, 2), "risco_pct": round(risco / banca * 100, 1) if banca else None, "cabe": cabe}
        if cabe and t["status"] == "fechado":
            t["lucro"] = round(t["r"] * risco, 2)
            heapq.heappush(abertos, (t["saida_t"] or t["entrada_t"], n, t))
    fecha(float("inf"))
    feitos, rs = len(usados), [t["r"] for t in trades if t["status"] == "fechado"]
    g, p = [t["lucro"] for t in usados if t["r"] > 0], [t["lucro"] for t in usados if t["r"] <= 0]
    exato = 1.0
    for t in sorted((t for t in trades if t["status"] == "fechado"), key=lambda t: t["saida_t"] or 0):
        exato *= max(0.0, 1 + PERFIS[perfil][0] * t.get("risco_mult", 1) * t["r"])
    lotes = [t["lote"] for t in usados]
    return {
        "banca": round(banca, 2), "retorno_pct": round((banca / BANCA_INICIAL - 1) * 100, 2),
        "trades": feitos, "sinais": len(rs), "fora": len(rs) - feitos, "acerto": round(len(g) / feitos, 3) if feitos else None,
        "exp_r": round(sum(rs) / len(rs), 3) if rs else None,
        "profit_factor": round(sum(g) / -sum(p), 2) if sum(p) < 0 else None,
        "max_dd_pct": round(dd * 100, 2), "curva": curva, "quebrou_em": quebrou_em,
        "maior_risco": max((t["risco_pct"] for t in usados), default=None),
        "risco_medio": round(sum(t["risco_pct"] for t in usados) / feitos, 1) if feitos else None,
        "lote_de": min(lotes, default=None), "lote_ate": max(lotes, default=None),
        "exato_pct": round((exato - 1) * 100, 1) if rs else None,                      # se desse para arriscar o alvo exato
        "banca_ideal": round(statistics.median(ideal)) if ideal else None,             # banca em que o lote mínimo é o risco alvo
        "alvo": PERFIS[perfil][0] * 100, "teto": PERFIS[perfil][1] * 100,
    }, out


def confianca(n: int) -> str:
    return "nenhuma" if n == 0 else "muito pouca" if n < 30 else "pouca" if n < 100 else "razoável" if n < 300 else "boa"


# ------------------------------------------------------------------ currículo (simulação)
_cv_cache: dict[str, dict] = {}
CV_PATH = DIR / "curriculo.json"
try:
    _cv_cache = json.loads(CV_PATH.read_text("utf-8"))
except (OSError, ValueError):
    _cv_cache = {}


def _do_zero(op_id, trades: list[dict]) -> list[dict]:
    """O Leeson dobra a aposta a cada perda. Quem começa no meio de uma sequência começa em 1%, não em 64%."""
    if op_id != "leeson":
        return trades
    base, out = {}, []
    for t in sorted(trades, key=lambda t: t["entrada_t"]):
        m = t.get("risco_mult", 1)
        b = base.setdefault(t["ativo"], m)
        if m < b:
            b = base[t["ativo"]] = 1
        out.append({**t, "risco_mult": m / b})
    return out


def _cv_perfil(feed, op_id, todos, de, agora, perfil) -> dict:
    m, _ = _metricas(feed, todos, perfil)
    m["curva"] = m["curva"][:: max(1, len(m["curva"]) // 200)]   # amostra para o gráfico
    # janelas pedidas pelo operador: começando com US$ 100 há 30/60/90/180 dias
    janelas, ultimos = {}, []
    for dias in JANELAS:
        ini = agora - dias * 86400
        if de is None or de > ini + 3 * 86400:        # histórico não cobre a janela inteira
            janelas[str(dias)] = None
            continue
        w, ultimos = _metricas(feed, _do_zero(op_id, [t for t in todos if t["entrada_t"] >= ini]), perfil)
        janelas[str(dias)] = {**w, "curva": w["curva"][:: max(1, len(w["curva"]) // 80)]}
    if not janelas["180"]:         # histórico menor que 6 meses: a tabela mostra o que houver
        ultimos = _metricas(feed, todos, perfil)[1]
    # a tabela é a mesma conta dos 6 meses (a última janela)
    ultimos = [{k: t.get(k) for k in ("ativo", "dir", "entrada_t", "saida_t", "entrada", "stop", "alvo", "r", "setup",
                                      "lote", "risco", "risco_pct", "lucro", "banca", "cabe")} for t in reversed(ultimos)][:400]
    return {**m, "janelas": janelas, "ultimos_trades": ultimos}


def _plano(cv, perfil) -> dict:
    """O currículo visto num perfil, mais o resultado de 6 meses dos três lado a lado."""
    comp = {k: (p["janelas"].get("180") or p) for k, p in cv["perfis"].items()}
    return {**{k: v for k, v in cv.items() if k != "perfis"}, **cv["perfis"][perfil],
            "comparar": {k: {x: w[x] for x in ("banca", "trades", "sinais", "max_dd_pct", "quebrou_em", "alvo", "teto")} for k, w in comp.items()}}


def curriculo(feed, op_id, max_idade_h=12, perfil=PADRAO) -> dict:
    c = _cv_cache.get(op_id)
    if c and c.get("v") == CV_VERSAO and time.time() - c["calculado"] < max_idade_h * 3600:
        return _plano(c, perfil)
    op = POR_ID[op_id]
    todos, de = [], None
    for ativo in op["ativos"]:
        try:
            tr = op["fn"](feed, ativo, op["tf"], op["n_cv"])
        except Exception as e:
            print(f"[curriculo] {op_id} {ativo}: {e}")
            continue
        for t in tr:
            if t["status"] == "fechado":
                todos.append({**t, "ativo": ativo})
    if todos:
        de = min(t["entrada_t"] for t in todos)
    agora = time.time()
    c = {"v": CV_VERSAO, "de": de, "dias": round((agora - de) / 86400) if de else 0, "calculado": int(agora),
         "perfis": {p: _cv_perfil(feed, op_id, todos, de, agora, p) for p in PERFIS}}
    _cv_cache[op_id] = c
    CV_PATH.write_text(json.dumps(_cv_cache), "utf-8")
    return _plano(c, perfil)


# ------------------------------------------------------------------ resumo para a interface
def volume(feed, op_id, ativo, entrada, stop, perfil=PADRAO) -> dict | None:
    """Lote que o robô usaria agora nesta entrada, com a banca ao vivo dele."""
    sp = _spec(feed, ativo)
    if not sp or entrada is None or stop is None:
        return None
    banca = _metricas(feed, [{**t} for t in _carregar(op_id)["trades"].values() if t.get("ao_vivo")], perfil)[0]["banca"]
    lote, risco, cabe = _lote(sp, entrada, stop, banca, 3 if op_id == "ltcm" else 1, perfil)
    return {"lote": lote, "risco": round(risco, 2), "risco_pct": round(risco / banca * 100, 1) if banca else None, "cabe": cabe, "banca": banca}


def resumo(feed, op_id, com_trades=False, perfil=PADRAO) -> dict:
    op = POR_ID[op_id]
    reg = _carregar(op_id)
    # sem a marca = registrado antes da separação existir: conta como retroativo
    trades = [{**t, "ao_vivo": t.get("ao_vivo", False)} for t in reg["trades"].values()]
    m, vivos = _metricas(feed, [t for t in trades if t["ao_vivo"]], perfil)
    retro, antigos = _metricas(feed, [t for t in trades if not t["ao_vivo"]], perfil)
    trades = vivos + antigos
    abertos = [t for t in trades if t["status"] == "aberto"]
    retro.pop("curva")
    cv = _cv_cache.get(op_id)
    cv = _plano(cv, perfil) if cv and cv.get("v") == CV_VERSAO else None
    out = {
        "id": op_id, "nome": op["nome"], "emoji": op["emoji"], "estilo": op["estilo"], "regras": op["regras"],
        "grupo": op["grupo"], "bio": op["bio"],
        "tf": op["tf"], "ativos": op["ativos"], "inicio": reg["inicio"], "atualizado": reg.get("atualizado"),
        "vivo": m, "retro": retro, "confianca": confianca(m["sinais"]), "abertos": abertos, "pendentes": reg.get("pendentes", []),
        "curriculo": ({**cv, "curva": cv["curva"] if com_trades else cv["curva"][:: max(1, len(cv["curva"]) // 60)],
                       "ultimos_trades": cv.get("ultimos_trades", []) if com_trades else None}
                      if cv else None),
    }
    if com_trades:
        out["trades"] = sorted(trades, key=lambda t: t["entrada_t"], reverse=True)
    return out


def atualizar_todos(feed):
    for op in OPERADORES:
        try:
            atualizar(feed, op["id"])
        except Exception as e:
            print(f"[operadores] falha em {op['id']}: {e}")
