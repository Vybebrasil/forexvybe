"""Notícias e aberturas no gráfico, e o que coincidiu com os movimentos grandes das últimas 24 h.

Coincidir no horário não prova causa: a interface diz "na hora de", nunca "por causa de".
"""
from datetime import datetime, timedelta, timezone
from statistics import median
from zoneinfo import ZoneInfo

# horário local de cada praça: o fuso cuida do horário de verão
ABERTURAS = [("Abre Tóquio", "Asia/Tokyo", 9, 0), ("Abre Londres", "Europe/London", 8, 0),
             ("Abre bolsa de NY", "America/New_York", 9, 30), ("Fixing de Londres", "Europe/London", 16, 0)]
# do mais específico para o mais geral
TRADUCAO = [("Core PPI", "Inflação ao produtor, núcleo (PPI)"), ("PPI", "Inflação ao produtor (PPI)"),
            ("Core PCE", "Inflação PCE, núcleo"), ("Core CPI", "Inflação, núcleo (CPI)"), ("CPI", "Inflação (CPI)"),
            ("Non-Farm Employment Change", "Payroll"), ("ADP", "Emprego privado (ADP)"), ("Unemployment Claims", "Pedidos de seguro-desemprego"),
            ("Unemployment Rate", "Taxa de desemprego"), ("Employment Change", "Emprego"), ("Average Hourly Earnings", "Salários"),
            ("Average Earnings", "Salários"), ("Core Retail Sales", "Vendas no varejo, núcleo"), ("Retail Sales", "Vendas no varejo"),
            ("Federal Funds Rate", "Juros do Fed"), ("FOMC", "Fed"), ("Official Bank Rate", "Juros do Banco da Inglaterra"),
            ("Main Refinancing Rate", "Juros do BCE"), ("Monetary Policy", "Política monetária"), ("Manufacturing PMI", "PMI da indústria"),
            ("Services PMI", "PMI de serviços"), ("GDP", "PIB"), ("Consumer Confidence", "Confiança do consumidor"),
            ("Consumer Sentiment", "Confiança do consumidor"), ("Crude Oil Inventories", "Estoques de petróleo")]


def moedas(symbol):
    return ["USD"] if symbol.startswith(("XAU", "XAG")) else [symbol[:3], symbol[3:6]]


def traduzir(t):
    nome = next((pt for en, pt in TRADUCAO if en.lower() in t.lower()), None)
    if not nome:
        return t
    pais = next((p for k, p in (("German", "Alemanha"), ("French", "França")) if k in t), "")
    return nome + (f", {pais}" if pais else "")


def marcos(symbol, eventos, agora):
    """Notícias de médio e alto impacto das moedas do par e aberturas: das últimas 24 h às próximas 12 h."""
    t0, t1 = agora - 86400, agora + 43200
    out = []
    for e in eventos:
        if t0 <= e["time"] <= t1 and (e["impacto"] >= 2 or "Speaks" in e["titulo"]) and e["moeda"] in moedas(symbol):
            out.append({"time": e["time"], "tipo": "noticia", "nome": traduzir(e["titulo"]), "original": e["titulo"], "moeda": e["moeda"],
                        "impacto": e["impacto"], "previsao": e["previsao"], "anterior": e["anterior"]})
    for nome, tz, h, m in ABERTURAS:
        dia = datetime.fromtimestamp(t0, timezone.utc).astimezone(ZoneInfo(tz)).replace(hour=h, minute=m, second=0, microsecond=0)
        for k in range(3):
            d = dia + timedelta(days=k)
            if d.weekday() < 5 and t0 <= d.timestamp() <= t1:
                out.append({"time": int(d.timestamp()), "tipo": "abertura", "nome": nome, "impacto": 0})
    return sorted(out, key=lambda x: (x["time"], -x["impacto"]))


def movimentos(bars, sec, ms, agora, maximo=5):
    """Barras de pelo menos 2,2x o tamanho normal nas últimas 24 h e o que aconteceu nessa hora."""
    if len(bars) < 60 or sec > 3600:
        return []
    normal = median(b["high"] - b["low"] for b in bars[-300:-1])
    if normal <= 0:
        return []
    grandes = []
    for b in bars:
        x = (b["high"] - b["low"]) / normal
        if b["time"] < agora - 86400 or x < 2.2:
            continue
        # o evento precisa cair dentro da barra ou pouco antes dela
        perto = [m for m in ms if b["time"] - max(sec, 600) < m["time"] < b["time"] + sec]
        perto.sort(key=lambda m: (-(m["impacto"] if m["impacto"] >= 3 else 2.5 if m["tipo"] == "abertura" else m["impacto"]), -m["time"]))
        grandes.append({"time": b["time"], "vezes": round(x, 1), "dir": 1 if b["close"] >= b["open"] else -1,
                        "tamanho": b["high"] - b["low"], "evento": perto[0] if perto else None})
    # velas grandes coladas contam como um movimento só: fica a maior
    out = []
    for g in sorted(grandes, key=lambda g: -g["vezes"]):
        if all(abs(g["time"] - o["time"]) > max(2 * sec, 900) for o in out):
            out.append(g)
    return sorted(out[:maximo], key=lambda g: -g["time"])
