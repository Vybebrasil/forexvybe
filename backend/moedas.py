"""Página Moedas: pares de cada moeda (MT5), força, agenda explicada e manchetes.

Só lê. Os preços vêm do MT5; as manchetes, dos canais RSS públicos do Investing.com e do InvestingLive;
a agenda, do calendário do MT5 (arquivo escrito pelo indicador ForexVybe, com o resultado) ou, sem ele,
do calendário da semana. As explicações são regras fixas, escritas aqui: não há inteligência artificial.
"""
from __future__ import annotations

import html
import re
import threading
import time
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

from . import calendario
from .brooks import atr, ema
from .lendas import rsi

MOEDAS = {
    "USD": ("Dólar americano", "Banco central: Fed", "Juros do Fed, emprego e inflação dos EUA. Costuma subir quando o mercado foge de risco."),
    "EUR": ("Euro", "Banco central: BCE", "Juros do BCE, inflação da zona do euro e a economia da Alemanha. Anda quase sempre no sentido contrário do dólar."),
    "GBP": ("Libra", "Banco central: Banco da Inglaterra", "Juros, inflação e salários do Reino Unido. Costuma ter movimentos maiores que os do euro."),
    "JPY": ("Iene", "Banco central: Banco do Japão", "Diferença de juros com os EUA. Costuma subir quando o mercado foge de risco."),
    "CHF": ("Franco suíço", "Banco central: SNB", "Moeda de refúgio: costuma subir em crise. O SNB às vezes age para segurar a alta."),
    "CAD": ("Dólar canadense", "Banco central: Banco do Canadá", "Juros do Canadá, preço do petróleo e a economia dos EUA."),
    "AUD": ("Dólar australiano", "Banco central: RBA", "Minério de ferro, economia da China e apetite por risco."),
    "NZD": ("Dólar neozelandês", "Banco central: RBNZ", "Preço do leite, economia da China e apetite por risco."),
}
CAMBIO = set(MOEDAS) | {"MXN", "ZAR", "TRY", "SEK", "NOK", "PLN", "SGD", "CNH", "HKD", "DKK", "HUF", "CZK", "BRL"}
VALE = {"D1": 60, "H4": 300, "H1": 120}
PERIODOS = {"semana": 5, "mes": 21, "tri": 63, "ano": 252}      # em dias de mercado
_barras: dict = {}
_fila: set = set()
_lock = threading.Lock()
_cal: tuple = (None, None)


# ------------------------------------------------------------------ pares
def _encher(feed):
    while True:
        with _lock:
            if not _fila:
                return
            s, tf = next(iter(_fila))
        try:
            b = feed.candles(s, tf, 270 if tf == "D1" else 120, mostrar=False)
        except Exception as e:
            print(f"[moedas] {s} {tf}: {type(e).__name__}")
            b = []
        with _lock:
            _barras[(s, tf)] = (time.time(), b)
            _fila.discard((s, tf))
        time.sleep(0.02)          # deixa o resto da plataforma usar o MT5 entre um pedido e outro


def _pega(feed, s, tf):
    """O que já está na memória; o que falta ou envelheceu é buscado em segundo plano."""
    t, b = _barras.get((s, tf), (0, None))
    if time.time() - t > VALE[tf]:
        with _lock:
            novo = not _fila
            _fila.add((s, tf))
        if novo:
            threading.Thread(target=_encher, args=(feed,), daemon=True).start()
    return b


def _var(b, n, preco):
    return round((preco / b[-1 - n]["close"] - 1) * 100, 3) if len(b) > n and b[-1 - n]["close"] else None


def _tec(b):
    if not b or len(b) < 60:
        return None
    c = [x["close"] for x in b]
    e20, e50 = ema(c, 20)[-1], ema(c, 50)[-1]
    return 1 if c[-1] > e20 > e50 else -1 if c[-1] < e20 < e50 else 0


def pares(feed, moeda: str, todos: bool = False) -> dict:
    out, falta = [], 0
    for p in feed.pares_cambio(CAMBIO):
        if moeda not in (p["base"], p["cota"]):
            continue
        outra = p["cota"] if p["base"] == moeda else p["base"]
        principal = outra in MOEDAS
        if not principal and not todos:
            continue
        d1 = _pega(feed, p["symbol"], "D1")
        h = {tf: _pega(feed, p["symbol"], tf) for tf in ("H1", "H4")}
        q = feed.quote(p["symbol"], mostrar=False)
        if not d1 or len(d1) < 3 or not q or not q["bid"]:
            falta += d1 is None
            continue
        x, u, dg = q["bid"], d1[-1], q["digits"]
        pip = 0.01 if dg <= 3 else 0.0001
        normal = atr(d1, 14)[-2]
        hoje = _var(d1, 1, x)
        out.append({"symbol": p["symbol"], "outra": outra, "principal": principal, "lado": 1 if p["base"] == moeda else -1, "digits": dg,
                    "bid": x, "ask": q["ask"], "spread": round((q["ask"] - x) / pip, 1), "max": max(u["high"], x), "min": min(u["low"], x),
                    "pips": round((x - d1[-2]["close"]) / pip, 1), "hoje": hoje, **{k: _var(d1, n, x) for k, n in PERIODOS.items()},
                    "andou": round((max(u["high"], x) - min(u["low"], x)) / normal * 100) if normal else None, "hora": q["time"],
                    "tec": {"H1": _tec(h["H1"]), "H4": _tec(h["H4"]), "D1": _tec(d1)},
                    "rsi": round(rsi([b["close"] for b in d1], 14)[-1] or 50) if len(d1) > 30 else None})
        falta += any(v is None for v in h.values())
    ordem = list(MOEDAS)
    out.sort(key=lambda r: (not r["principal"], ordem.index(r["outra"]) if r["principal"] else 0, r["symbol"]))
    return {"pares": out, "falta": falta}


def forca(feed) -> dict:
    """Quanto cada moeda subiu, em média, contra as outras 7. Sai dos 7 pares com o dólar."""
    ps = {}
    for p in feed.pares_cambio(set(MOEDAS)):
        if "USD" in (p["base"], p["cota"]):
            ps[p["cota"] if p["base"] == "USD" else p["base"]] = (p["symbol"], 1 if p["cota"] == "USD" else -1)
    per = {"hoje": 1, "semana": 5, "mes": 21}
    val = {k: {"USD": 0.0} for k in per}
    for m, (s, lado) in ps.items():
        b = _pega(feed, s, "D1")
        if not b:
            continue
        for k, n in per.items():
            v = _var(b, n, b[-1]["close"])
            if v is not None:
                r = 1 + v / 100
                val[k][m] = (r if lado == 1 else 1 / r) * 100 - 100        # quanto a moeda subiu contra o dólar
    if any(len(v) < 8 for v in val.values()):
        return {"falta": True, "moedas": []}
    return {"falta": False, "moedas": [{"id": m, "nome": MOEDAS[m][0], **{k: round((8 * v[m] - sum(v.values())) / 7, 2) for k, v in val.items()}} for m in MOEDAS]}


# ------------------------------------------------------------------ agenda
BANCO = {"BOC": "Banco do Canadá", "FOMC": "Fed", "FED": "Fed", "ECB": "BCE", "RBA": "RBA", "RBNZ": "RBNZ", "BOJ": "Banco do Japão", "SNB": "SNB", "MPC": "Banco da Inglaterra", "BOE": "Banco da Inglaterra"}
# (trecho em inglês, nome em português, efeito de vir ACIMA do previsto na moeda, o que é)
REGRAS = [
    (r"unemployment claims|jobless claims|claimant count", "Pedidos de seguro-desemprego", -1, "Quantas pessoas pediram seguro-desemprego."),
    (r"unemployment rate|^unemployment$", "Taxa de desemprego", -1, "Parte da população que procura emprego e não acha."),
    (r"rate votes", "Votos da decisão de juros", 0, "Como cada diretor votou. Mais votos por juros altos costuma ajudar a moeda."),
    (r"non-?farm|adp|employment change|payrolls", "Criação de empregos", 1, "Vagas criadas no período."),
    (r"average (hourly )?earnings|wage", "Salários", 1, "Salário subindo pressiona a inflação e os juros."),
    (r"interest rate|refinancing rate|bank rate|policy rate|cash rate|funds rate|overnight rate", "Decisão de juros", 1, "O evento que mais mexe com a moeda."),
    (r"monetary policy|rate statement|meeting minutes|\bminutes\b", "Comunicado do banco central", 2, "O texto mostra se os próximos juros tendem a subir ou cair."),
    (r"press conference", "Entrevista do banco central", 2, "O presidente explica a decisão e responde perguntas."),
    (r"inflation expectations", "Expectativa de inflação", 1, "Quanto as pessoas acham que os preços vão subir."),
    (r"\bcpi\b|\bhicp\b|consumer price index|inflation rate|\brpi\b", "Inflação ao consumidor", 1, "Inflação alta empurra o banco central a subir ou segurar os juros."),
    (r"\bpce\b", "Inflação PCE", 1, "A medida de inflação preferida do Fed."),
    (r"\bppi\b|\bippi\b|\brmpi\b|\bwpi\b|producer price|import prices", "Preços ao produtor", 1, "Custo das empresas. Costuma aparecer depois na inflação."),
    (r"core retail sales|retail sales", "Vendas no varejo", 1, "Quanto as pessoas estão gastando."),
    (r"\bgdp\b|gross domestic product", "PIB", 1, "Quanto a economia cresceu."),
    (r"\bpmi\b|manufacturing index|ism |ifo|tankan|business confidence|business climate|industrial order", "Confiança das empresas", 1, "Pesquisa com empresas sobre o ritmo dos negócios."),
    (r"consumer (sentiment|confidence|climate)|economic sentiment", "Confiança do consumidor ou do mercado", 1, "Pesquisa sobre a confiança na economia."),
    (r"trade balance|current account", "Balança comercial", 1, "Exportações menos importações."),
    (r"industrial production|manufacturing sales|factory orders|durable goods|machinery orders|wholesale sales|capacity utilization", "Produção e vendas da indústria", 1, "Ritmo das fábricas e do atacado."),
    (r"crude oil", "Estoques de petróleo", 0, "Estoque acima do previsto costuma derrubar o petróleo, e o dólar canadense pode cair junto."),
    (r"housing|building permits|home sales|\bhpi\b|\bnhpi\b|home prices", "Mercado de casas", 1, "Ritmo das construções e vendas de imóveis."),
    (r"economic summit", "Cúpula da União Europeia", 0, "Reunião dos líderes. Só mexe se sair alguma decisão."),
    (r"gdt price", "Preço do leite", 1, "Principal produto que a Nova Zelândia exporta."),
]


def _explica(titulo: str, m: str, pt: str = "") -> dict:
    t = titulo.lower()
    quem = re.match(r"^(\w+)\b.*?(\w+)\s+(speaks|speech|testifies)", titulo, re.I)
    if quem:
        b = BANCO.get(quem[1].upper(), MOEDAS[m][1].split(": ")[1] if m in MOEDAS else quem[1])
        return {"nome": f"Discurso de {quem[2].capitalize()} ({b})", "fala": True, "oque": "O mercado procura pistas sobre os próximos juros."}
    for padrao, nome, efeito, oque in REGRAS:
        if re.search(padrao, t):
            extra = " (núcleo)" if re.search(r"\bcore\b|trimmed|median|\bex\b", t) else ""
            extra += {"mm": " no mês", "qq": " no trimestre", "yy": " em 12 meses"}.get(t.split()[-1], "")
            if re.search(r"\bpmi\b|tankan|index$", t) and nome.startswith("Confiança das"):
                extra = " de serviços" if re.search(r"non.?manufact|services", t) else " da indústria" if "manufact" in t else ""
                nome = "PMI" if "pmi" in t else nome
            pais = next((p for k, p in (("german", "Alemanha"), ("french", "França"), ("italian", "Itália"), ("spanish", "Espanha"), ("belgian", "Bélgica"), ("tokyo", "Tóquio")) if k in t), "")
            extra += f", {pais}" if pais else ""
            return {"nome": nome + extra, "fala": efeito == 2, "efeito": efeito if efeito != 2 else 0, "oque": oque}
    return {"nome": pt or titulo, "fala": False, "efeito": 0, "oque": ""}


def _do_mt5(feed) -> list[dict] | None:
    """Calendário do MT5 escrito pelo indicador em MQL5/Files: os próximos dias (a cada 5 min) e 2 anos (1 vez por dia).
    None = não há ou está velho."""
    global _cal
    try:
        base = Path(feed.pasta_dados()) / "MQL5" / "Files"
        arqs = [base / "forexlin_calendario.txt", base / "forexlin_historico.txt"]
        if time.time() - arqs[0].stat().st_mtime > 6 * 3600:
            return None
        arqs = [a for a in arqs if a.exists()]
        chave = tuple(a.stat().st_mtime for a in arqs) + (feed.offset,)
        if _cal[0] == chave:
            return _cal[1]
        linhas = [l for a in arqs for l in a.read_text("utf-8-sig", errors="replace").splitlines()]
    except (OSError, TypeError, AttributeError):
        return None
    out, vistos = [], set()
    for l in linhas:
        ch = tuple(l.split("\t")[:3])
        if ch in vistos:
            continue
        vistos.add(ch)
        c = l.split("\t")
        if len(c) != 12:
            continue
        try:
            out.append({"moeda": c[0], "time": int(c[1]) - feed.offset, "codigo": c[2].replace("-", " "), "titulo": c[3], "impacto": int(c[4]),
                        "saiu": c[5], "previsao": c[6], "anterior": c[7], "sentido": int(c[8]), "dia_todo": c[9] == "1", "unidade": c[10], "pais": c[11]})
        except ValueError:
            continue
    _cal = (chave, out or None)
    return _cal[1]


def agenda(feed, moeda: str, agora: float | None = None) -> dict:
    agora = agora or time.time()
    mt5 = _do_mt5(feed)
    base = [e for e in (mt5 or calendario.eventos()["eventos"]) if e["moeda"] == moeda]
    ev = []
    for e in base:
        if not (agora - 86400 < e["time"] < agora + 8 * 86400) or e.get("dia_todo") or e["impacto"] < 1:
            continue
        x = _explica(e.get("codigo") or e["titulo"], moeda, e["titulo"])
        ev.append({"time": e["time"], "impacto": e["impacto"], "original": e["titulo"], "previsao": e["previsao"], "anterior": e["anterior"],
                   "saiu": e.get("saiu", ""), "sentido": e.get("sentido", 0), **x})
    ev.sort(key=lambda e: (e["time"], -e["impacto"]))
    nums = []
    if mt5:
        for nome, padrao in (("Juros", r"(interest|cash|funds|bank|policy|deposit) rate( decision)?$|rate decision"), ("Inflação em 12 meses", r"^cpi yy|\bcpi yy$|\bcpi y y$|inflation rate yy"),
                             ("Desemprego", r"unemployment rate$"), ("PIB", r"gdp (qq|yy|mm)")):
            c = [e for e in base if e["saiu"] and e["time"] <= agora and re.search(padrao, e["codigo"]) and (moeda != "EUR" or e["pais"] == "EU")]
            if c:
                u = max(c, key=lambda e: e["time"])
                nums.append({"nome": nome, "valor": u["saiu"], "anterior": u["anterior"], "time": u["time"]})
    return {"eventos": ev, "numeros": nums, "fonte": "MT5" if mt5 else "semana"}


# ------------------------------------------------------------------ manchetes
FONTES = [("Investing.com", "https://br.investing.com/rss/news_1.rss", "pt"), ("Investing.com", "https://br.investing.com/rss/news_95.rss", "pt"),
          ("InvestingLive", "https://investinglive.com/feed/", "en")]
PALAVRAS = {
    "USD": r"d[óo]lar(?! (canadense|australiano|neozeland))|\bfed\b|\beua\b|\bus\b|u\.s\.|\busd\b|dollar(?! canad)|treasur|fomc|powell",
    "EUR": r"\beuro\b|zona do euro|\bbce\b|\becb\b|\beur\b|eur/|lagarde|german|alem|eurozone|fran[çc]a|french",
    "GBP": r"\blibra\b|reino unido|\bboe\b|\bgbp\b|gbp/|sterling|\buk\b|\bbritish|inglaterra|bank of england",
    "JPY": r"\biene\b|jap[ãa]o|\bboj\b|\bjpy\b|/jpy|\byen\b|japan|ueda",
    "CHF": r"\bfranco\b|su[íi][çc]|\bsnb\b|\bchf\b|swiss|switzerland",
    "CAD": r"canad|\bboc\b|\bcad\b|/cad|macklem|loonie|petr[óo]leo|crude|\boil\b",
    "AUD": r"austr[áa]li|\brba\b|\baud\b|aud/|aussie|min[ée]rio|\bchina",
    "NZD": r"nova zel|neozel|\brbnz\b|\bnzd\b|nzd/|kiwi|new zealand|\bchina",
}
_news: dict = {}


def _baixar(url: str) -> list[dict]:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; agente-local)"})
    with urllib.request.urlopen(req, timeout=10) as r:
        txt = r.read(2_000_000).decode("utf-8", "replace")
    out = []
    for it in re.findall(r"<item\b.*?</item>", txt, re.S)[:60]:
        def campo(n):
            m = re.search(rf"<{n}>(.*?)</{n}>", it, re.S)
            return html.unescape(re.sub(r"^<!\[CDATA\[|\]\]>$", "", m[1].strip())).strip() if m else ""
        link, quando = campo("link"), campo("pubDate")
        try:
            t = datetime.strptime(quando, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp() if quando[:4].isdigit() else parsedate_to_datetime(quando).timestamp()
        except (ValueError, TypeError):
            continue
        if link.startswith("https://") and campo("title"):
            out.append({"titulo": campo("title")[:220], "link": link, "time": int(t)})
    return out


def manchetes(moeda: str) -> dict:
    todas, erro = {}, 0
    for nome, url, lingua in FONTES:
        t, l = _news.get(url, (0, []))
        if time.time() - t > 600:
            try:
                novas = _baixar(url)
                vistos = {x["link"] for x in novas}
                l = novas + [x for x in l if x["link"] not in vistos and x["time"] > time.time() - 3 * 86400]
                _news[url] = (time.time(), l)
            except Exception:
                erro += 1
                _news[url] = (time.time() - 540, l)          # tenta de novo em 1 minuto
        for x in l:
            todas.setdefault(x["link"], {**x, "fonte": nome, "lingua": lingua})
    l = sorted((x for x in todas.values() if re.search(PALAVRAS[moeda], x["titulo"], re.I)), key=lambda x: -x["time"])
    pt, en = [x for x in l if x["lingua"] == "pt"][:6], [x for x in l if x["lingua"] == "en"][:6]
    return {"manchetes": sorted(pt + en, key=lambda x: -x["time"])[:9], "erro": erro == len(FONTES)}
