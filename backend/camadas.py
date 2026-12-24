"""Camadas de marcação do gráfico (objetivas, calculadas só com barras fechadas):

- sessões: caixa de máxima/mínima de Ásia, Londres e Nova York por dia (UTC);
- Fibonacci: retrações/extensões da maior pernada recente do zigue-zague;
- FVG (fair value gap): vazio entre 3 barras ainda não preenchido;
- liquidez: máximas/mínimas iguais (EQH/EQL) ainda não varridas;
- cenários: "se romper X -> próximo alvo Y" com alvos tirados da estrutura.

ICT/SMC (FVG, liquidez) e Fibonacci são populares, mas sem evidência independente de edge:
aqui são referência visual; o torneio de operadores é que testa se servem para algo.
"""
from __future__ import annotations

from datetime import datetime, timezone

SESSOES_UTC = [("Ásia", 0, 7), ("Londres", 7, 12), ("Nova York", 12, 21)]


def sessoes(bars, sec, dias=3):
    if sec > 3600:
        return []
    caixas = {}
    for b in bars:
        d = datetime.fromtimestamp(b["time"], timezone.utc)
        for nome, h0, h1 in SESSOES_UTC:
            if h0 <= d.hour < h1:
                k = (d.strftime("%Y-%m-%d"), nome)
                c = caixas.get(k)
                if c is None:
                    caixas[k] = {"nome": nome, "t0": b["time"], "t1": b["time"], "hi": b["high"], "lo": b["low"]}
                else:
                    c["t1"], c["hi"], c["lo"] = b["time"], max(c["hi"], b["high"]), min(c["lo"], b["low"])
    datas = sorted({k[0] for k in caixas})[-dias:]
    return [c for k, c in caixas.items() if k[0] in datas]


def fibonacci(zigzag, atr_ref):
    """Maior pernada entre as 3 últimas do zigue-zague (precisa ter pelo menos 3 ATR)."""
    if len(zigzag) < 2:
        return None
    pernas = [(zigzag[i - 1], zigzag[i]) for i in range(max(1, len(zigzag) - 6), len(zigzag))]
    a, b = max(pernas, key=lambda p: abs(p[1]["preco"] - p[0]["preco"]))
    rng = b["preco"] - a["preco"]
    if abs(rng) < 5 * atr_ref:
        return None
    niveis = []
    for f in (0, 0.382, 0.5, 0.618, 0.786, 1):
        niveis.append({"f": f, "preco": b["preco"] - rng * f})
    for f in (1.272, 1.618):                 # extensões na direção da pernada
        niveis.append({"f": f, "preco": a["preco"] + rng * f})
    return {"de": a, "ate": b, "dir": 1 if rng > 0 else -1, "niveis": niveis}


def fvg(bars, tf, janela=200, max_por_lado=3):
    n = len(bars)
    preco = bars[-1]["close"]
    abertos = []
    for i in range(max(2, n - janela), n - 1):
        b0, b2 = bars[i - 2], bars[i]
        if b2["low"] > b0["high"]:
            z = {"tipo": "alta", "de": b0["high"], "ate": b2["low"], "t": bars[i - 1]["time"], "tf": tf}
        elif b2["high"] < b0["low"]:
            z = {"tipo": "baixa", "de": b2["high"], "ate": b0["low"], "t": bars[i - 1]["time"], "tf": tf}
        else:
            continue
        preenchido = any(x["low"] <= z["de"] if z["tipo"] == "alta" else x["high"] >= z["ate"] for x in bars[i + 1 : n - 1])
        if not preenchido and (z["ate"] - z["de"]) > 0:
            abertos.append(z)
    acima = sorted([z for z in abertos if z["de"] > preco], key=lambda z: z["de"])[:max_por_lado]
    abaixo = sorted([z for z in abertos if z["ate"] < preco], key=lambda z: -z["ate"])[:max_por_lado]
    return acima + abaixo


def liquidez(bars, zigzag, atr_ref, tol=0.15):
    """EQH/EQL: dois ou mais topos (fundos) quase iguais, ainda não ultrapassados."""
    out = []
    ult = bars[-1]
    for tipo in ("topo", "fundo"):
        pts = [p for p in zigzag if p["tipo"] == tipo][-12:]
        usados = set()
        for i in range(len(pts)):
            if i in usados:
                continue
            grupo = [pts[i]] + [pts[j] for j in range(i + 1, len(pts)) if abs(pts[j]["preco"] - pts[i]["preco"]) <= tol * atr_ref]
            if len(grupo) < 2:
                continue
            usados.update(j for j in range(i, len(pts)) if pts[j] in grupo)
            nivel = max(p["preco"] for p in grupo) if tipo == "topo" else min(p["preco"] for p in grupo)
            t_ult = max(p["time"] for p in grupo)
            varrido = any((b["high"] > nivel) if tipo == "topo" else (b["low"] < nivel) for b in bars if b["time"] > t_ult)
            if not varrido:
                out.append({"tipo": "EQH" if tipo == "topo" else "EQL", "preco": nivel, "t0": min(p["time"] for p in grupo), "toques": len(grupo)})
    return out


# ---------------------------------------------------------------- Zona de Toque
# Versão própria, inspirada no que se sabe do DonForex PerfectZones (fechado, MT4): poucas zonas, cada uma
# com um peso, e LTA/LTB com contagem de toques, pontilhadas quando rompidas. A fórmula original não é pública.
# As zonas usam o mesmo cálculo de mt5/BrooksZonaToque.mq5; linhas, canais e funis daqui são mais exigentes que os de lá.
ZT_JANELA = 1000     # barras fechadas analisadas
ZT_VIRADA = 3.0      # só conta virada em que o preço andou isto (x ATR) para o outro lado
ZT_LARGURA = 0.75    # viradas até esta distância (x ATR) formam a mesma zona
ZT_FORTE = 6.0       # reação forte (x ATR)
LT_TOQUES, LT_ROMPIDA, LT_PERTO = 3, 30, 6.0    # linha: toques para confirmar, barras que a rompida ainda aparece, distância máxima (ATR) da que não confirmou
CN_TOQUES, CN_ROMPIDO, CN_VIRADA, CN_JANELA, CN_VIRADA_MENOR = 5, 15, 2.0, 300, 1.2
ZT_ESPACO = 2.0      # distância mínima entre zonas do mesmo tempo (x ATR)


def viradas(H, L, A, s, e, virada=ZT_VIRADA):
    """Topos e fundos principais entre as barras s e e (inclusive): [(i, preço, 1 topo | -1 fundo, reação em ATR)].
    Só entram as já confirmadas: o preço precisou andar ZT_VIRADA x ATR depois delas."""
    out, d = [], 0
    hi = lo = s
    ph, pl = H[s], L[s]
    for k in range(s + 1, e + 1):
        h, l = H[k], L[k]
        if d >= 0 and h > ph:
            hi, ph = k, h
            if d:
                continue
        if d <= 0 and l < pl:
            lo, pl = k, l
            if d:
                continue
        lim = virada * A[k]
        if d >= 0 and hi < k and ph - l >= lim:
            out.append((hi, ph, 1))
            d, pl = -1, min(L[hi + 1 : k + 1])
            lo = L.index(pl, hi + 1, k + 1)
        elif d <= 0 and lo < k and h - pl >= lim:
            out.append((lo, pl, -1))
            d, ph = 1, max(H[lo + 1 : k + 1])
            hi = H.index(ph, lo + 1, k + 1)
    if not out:
        return []
    fim = [p[1] for p in out[1:]] + [ph if d == 1 else pl]
    # a 1ª virada depende de onde a janela começa: fora
    return [(i, p, t, abs(q - p) / A[i] if A[i] else 0) for (i, p, t), q in zip(out, fim)][1:]


def zonas_de(sw, a, preco):
    """Agrupa as viradas em zonas com força (1 a 5) e descarta as fracas e as coladas.
    Força = 1, +1 por virada extra (até +2), +1 se houve reação forte, -1 se o preço atravessa a zona mais
    vezes do que vira nela (lateralização). Tempo maior e confluência somam depois, em toque_multi."""
    grupos = []
    for q in sorted((p, i, n) for n, (i, p, _, _) in enumerate(sw)):
        if grupos and q[0] - grupos[-1][0][0] <= ZT_LARGURA * a:
            grupos[-1].append(q)
        else:
            grupos.append([q])
    zs = []
    for g in grupos:
        de, ate = g[0][0], g[-1][0]
        if ate - de < 0.25 * a:
            m = (de + ate) / 2
            de, ate = m - 0.125 * a, m + 0.125 * a
        ns, t = {q[2] for q in g}, len(g)
        reacao = max(sw[n][3] for n in ns)
        forca = 1 + min(2, t - 1) + (reacao >= ZT_FORTE)
        cruzou = 0
        for n in range(min(ns), len(sw)):
            if n in ns or n + 1 in ns:
                continue
            x, y = sw[n][1], sw[n + 1][1] if n + 1 < len(sw) else preco
            cruzou += min(x, y) < de and max(x, y) > ate
        forca -= cruzou > t
        if forca >= 2:
            zs.append({"de": de, "ate": ate, "toques": t, "forca": forca, "reacao": reacao, "cruzou": cruzou,
                       "ini": min(q[1] for q in g), "ult": max(q[1] for q in g), "ns": sorted(ns)})
    fica = []
    for z in sorted(zs, key=lambda z: (-z["forca"], -z["toques"], -z["ult"], z["de"])):
        if all(z["de"] - o["ate"] >= ZT_ESPACO * a or o["de"] - z["ate"] >= ZT_ESPACO * a for o in fica):
            fica.append(z)
    return sorted(fica, key=lambda z: z["de"])


def perto(zs, preco, por_lado):
    """As zonas mais próximas do preço: `por_lado` acima, `por_lado` abaixo e a que contém o preço."""
    return ([z for z in zs if z["de"] > preco][:por_lado] + [z for z in zs if z["de"] <= preco <= z["ate"]]
            + [z for z in zs if z["ate"] < preco][::-1][:por_lado])


def tendencias(sw, C, a, e):
    """LTA pelos fundos e LTB pelos topos principais. Dois pontos sempre formam uma reta: só com LT_TOQUES a linha conta
    como confirmada. A de 2 toques sai como "a confirmar", e só perto do preço. Rompida fica LT_ROMPIDA barras e some."""
    out = []
    for s, nome in ((-1, "LTA"), (1, "LTB")):
        pts, pe, rompida = [(i, p) for i, p, t, _ in sw if t == s][-8:], None, None
        for x in range(len(pts)):
            for y in range(x + 1, len(pts)):
                (i, p), (j, q) = pts[x], pts[y]
                m = (q - p) / (j - i)
                if m * s >= 0:                     # LTA sobe, LTB desce
                    continue
                furo = next((k for k in range(i, e + 1) if (C[k] - p - m * (k - i)) * s > 0.1 * a), None)
                if furo is not None and (furo <= j or e - furo > LT_ROMPIDA):
                    continue
                ate = e if furo is None else furo
                toques = sum(1 for k, v in pts[x:] if k <= ate and abs(v - p - m * (k - i)) <= 0.3 * a)
                c = ((toques, j, i), {"nome": nome, "toques": toques, "i0": i, "p0": p, "i1": ate,
                                      "p1": p + m * (ate - i), "rompida": furo is not None,
                                      "confirmada": toques >= LT_TOQUES, "longe": abs(p + m * (e - i) - C[e]) / a})
                if furo is None:
                    pe = c if pe is None or c[0] > pe[0] else pe
                else:
                    rompida = c if rompida is None or c[0] > rompida[0] else rompida
        # a rompida só interessa se tinha 3 toques: romper uma reta de 2 pontos não quer dizer nada
        if rompida and not rompida[1]["confirmada"]:
            rompida = None
        if pe and not pe[1]["confirmada"] and (rompida or pe[1]["longe"] > LT_PERTO):
            pe = None
        if pe or rompida:
            out.append((pe or rompida)[1])
    return out


def canal(sw, C, a, e, minimo=CN_TOQUES):
    """Canal (bordas paralelas) ou funil (bordas que se fecham): uma reta pelos topos e outra pelos fundos, com os
    fechamentos entre elas. Precisa de 5 toques ao todo e 2 de cada lado. Rompido há pouco, sai com o lado da saída."""
    retas = {}
    for s in (1, -1):
        pts, l = [(i, p) for i, p, t, _ in sw if t == s][-7:], []
        for x in range(len(pts)):
            for y in range(x + 1, len(pts)):
                (i, p), (j, q) = pts[x], pts[y]
                m = (q - p) / (j - i)
                furo = next((k for k in range(i, e + 1) if (C[k] - p - m * (k - i)) * s > 0.15 * a), None)
                if furo is not None and (furo <= j or e - furo > CN_ROMPIDO):
                    continue
                ate = e if furo is None else furo
                tq = [k for k, v in pts[x:] if k <= ate and abs(v - p - m * (k - i)) <= 0.35 * a]
                if len(tq) >= 2:
                    l.append((i, p, m, furo, tq))
        retas[s] = l
    melhor = None
    for i, p, m, f1, t1 in retas[1]:
        for j, q, n, f2, t2 in retas[-1]:
            if f1 is not None and f2 is not None:
                continue
            ini, fim = max(i, j), next((f for f in (f1, f2) if f is not None), e)
            toques, dur = len(t1) + len(t2), fim - ini
            # os dois lados precisam nascer mais ou menos juntos e ter sido tocados há pouco
            if toques < minimo or dur < 20 or abs(i - j) > 0.5 * (fim - min(i, j)) or fim - min(t1[-1], t2[-1]) > 0.5 * dur:
                continue
            larg = lambda k: (p + m * (k - i)) - (q + n * (k - j))
            w0, w1 = larg(ini), larg(fim)
            if w0 < 2 * a or w1 < 0.7 * a:
                continue
            razao, sobe = w1 / w0, ((m + n) / 2) * dur / w0       # quanto o meio andou, em larguras
            if razao > 1.3:
                continue                                          # abrindo: não é canal nem funil
            tipo = "funil" if razao < 0.7 else "canal"
            c = ((toques, dur), {"tipo": tipo, "inclina": 1 if sobe > 0.35 else -1 if sobe < -0.35 else 0, "toques": toques, "i0": ini, "i1": fim,
                 "cima": [p + m * (ini - i), p + m * (fim - i)], "baixo": [q + n * (ini - j), q + n * (fim - j)],
                 "rompido": 0 if fim == e and f1 is None and f2 is None else 1 if f1 is not None else -1, "largura": w1,
                 "_t": [t1, t2]})
            if melhor is None or c[0] > melhor[0]:
                melhor = c
    return melhor and melhor[1]


def canal_aproximado(H, L, C, a, e):
    """Sempre existe: a inclinação média dos fechamentos, com as bordas encostadas na máxima e na mínima mais distantes."""
    melhor = None
    for n in (40, 60, 90, 130):
        if e - n + 1 < 0:
            break
        ini = e - n + 1
        mx, my = (n - 1) / 2, sum(C[ini:e + 1]) / n
        m = sum((x - mx) * (C[ini + x] - my) for x in range(n)) / sum((x - mx) ** 2 for x in range(n))
        r = lambda k: my + m * (k - ini - mx)
        up, dn = max(H[k] - r(k) for k in range(ini, e + 1)), min(L[k] - r(k) for k in range(ini, e + 1))
        w = up - dn
        if w <= 0:
            continue
        sobe = m * (n - 1) / w
        c = (w / n ** 0.5, {"tipo": "canal", "inclina": 1 if sobe > 0.35 else -1 if sobe < -0.35 else 0, "toques": 0, "i0": ini, "i1": e,
             "cima": [r(ini) + up, r(e) + up], "baixo": [r(ini) + dn, r(e) + dn], "rompido": 0, "largura": w})
        if melhor is None or c[0] < melhor[0]:
            melhor = c
    return melhor and melhor[1]


def melhor_canal(H, L, C, at, e):
    """Do mais exigente para o menos: 5 toques, 5 toques em viradas menores, 4 toques e, por último, o aproximado.
    "grau": 2 confirmado, 1 a confirmar, 0 aproximado."""
    ini = max(0, e - CN_JANELA + 1)
    grandes, menores = (viradas(H, L, at, ini, e, v) for v in (CN_VIRADA, CN_VIRADA_MENOR))
    for sw, minimo in ((grandes, CN_TOQUES), (menores, CN_TOQUES), (grandes, 4), (menores, 4)):
        c = canal(sw, C, at[e], e, minimo)
        if c:
            c.pop("_t")
            return {**c, "grau": 2 if c["toques"] >= CN_TOQUES else 1}
    c = canal_aproximado(H, L, C, at[e], e)
    return c and {**c, "grau": 0}


def zona_toque(bars, at, por_lado=2):
    """Zonas e linhas de um tempo gráfico, só com barras fechadas. `at` = ATR de cada barra."""
    e = len(bars) - 2
    if e < 60 or at[e] <= 0:
        return {"zonas": [], "linhas": [], "canal": None}
    H, L, C = ([b[c] for b in bars] for c in ("high", "low", "close"))
    sw = viradas(H, L, at, max(0, e - ZT_JANELA + 1), e)
    T = lambda i: bars[i]["time"]
    zonas = [{**{c: z[c] for c in ("de", "ate", "toques", "forca", "cruzou")}, "reacao": round(z["reacao"], 1), "t0": T(z["ini"]),
              "topos": sum(1 for n in z["ns"] if sw[n][2] == 1), "fundos": sum(1 for n in z["ns"] if sw[n][2] == -1),
              "pontos": [{"time": T(sw[n][0]), "preco": sw[n][1], "tipo": "topo" if sw[n][2] == 1 else "fundo"} for n in z["ns"]]}
             for z in perto(zonas_de(sw, at[e], C[e]), C[e], por_lado)]
    linhas = [{**l, "t0": T(l["i0"]), "t1": T(l["i1"])} for l in tendencias(sw, C, at[e], e)]
    cn = melhor_canal(H, L, C, at, e)
    if cn:
        cn = {**cn, "t0": T(cn["i0"]), "t1": T(cn["i1"])}
    return {"zonas": zonas, "linhas": linhas, "canal": cn}


def toque_multi(series):
    """Zonas de vários tempos. `series` = [(tf, bars, atr por barra)], a primeira é a do gráfico.
    Do maior tempo para o menor. Tempo maior vale +1 de força; zona de outro tempo no mesmo lugar vira
    confluência (tfs = ["H1", "M15"]) e também vale +1. Máximo 5. Zona menor colada numa maior é descartada."""
    out, linhas, cn = [], [], None
    folga = series[0][2][-2] if series else 0
    for k in range(len(series) - 1, -1, -1):
        tf, bars, at = series[k]
        r = zona_toque(bars, at, 1 if k else 2)
        if k == 0:
            linhas = [{**l, "tf": tf} for l in r["linhas"]]
            cn = r["canal"] and {**r["canal"], "tf": tf}
        for z in r["zonas"]:
            junto = next((o for o in out if z["de"] <= o["ate"] and z["ate"] >= o["de"] and tf not in o["tfs"]), None)
            if junto:
                junto["tfs"].append(tf)
                junto["forca"] = min(5, junto["forca"] + 1)
                if k == 0:
                    junto["pontos"] = z["pontos"]
                continue
            if any(z["de"] - o["ate"] < folga and o["de"] - z["ate"] < folga for o in out):
                continue
            out.append({**z, "tfs": [tf], "maior": k > 0, "forca": min(5, z["forca"] + (k > 0)), "pontos": [] if k else z["pontos"]})
    return {"zonas": out, "linhas": linhas, "canal": cn}


def cenarios(preco, zonas, fib, atr_ref, digits):
    """Dois cenários condicionais a partir da estrutura (não é previsão de direção)."""
    def meio(z):
        return (z["de"] + z["ate"]) / 2
    acima = sorted([z for z in zonas if z["de"] > preco], key=lambda z: z["de"])
    abaixo = sorted([z for z in zonas if z["ate"] < preco], key=lambda z: -z["ate"])
    niveis_fib = [n["preco"] for n in (fib or {}).get("niveis", [])]
    out = []
    if acima:
        gatilho = acima[0]["ate"]
        alvo = next((meio(z) for z in acima[1:] if meio(z) - gatilho > 1.5 * atr_ref), None) \
            or next((p for p in sorted(niveis_fib) if p - gatilho > 1.5 * atr_ref), None) or gatilho + 3 * atr_ref
        out.append({"dir": 1, "gatilho": round(gatilho, digits), "alvo": round(alvo, digits),
                    "txt": f"Se romper {gatilho:.{digits}f} e fechar acima → próximo alvo {alvo:.{digits}f}"})
    if abaixo:
        gatilho = abaixo[0]["de"]
        alvo = next((meio(z) for z in abaixo[1:] if gatilho - meio(z) > 1.5 * atr_ref), None) \
            or next((p for p in sorted(niveis_fib, reverse=True) if gatilho - p > 1.5 * atr_ref), None) or gatilho - 3 * atr_ref
        out.append({"dir": -1, "gatilho": round(gatilho, digits), "alvo": round(alvo, digits),
                    "txt": f"Se perder {gatilho:.{digits}f} e fechar abaixo → próximo alvo {alvo:.{digits}f}"})
    return out
