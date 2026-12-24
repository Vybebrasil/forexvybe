"""O que cada operador está ENXERGANDO agora num ativo: indicadores dele, níveis que disparam
a próxima entrada e um texto em português. Tudo com barras fechadas (a última pode estar em
formação e entra só como "preço atual")."""
from __future__ import annotations

from datetime import datetime, timezone

from . import brooks, camadas
from .brooks import atr, ema
from .feed import TF_SECONDS
from .fieis import dias_fx
from .lendas import adx, rsi, sma
from .tendencia import donchian_estado

CTX_TF = {"M1": "M15", "M5": "H1", "M15": "H4", "M30": "H4", "H1": "H4", "H4": "D1", "D1": "W1"}


def _serie(bars, vals, nome, cor, ultimos=300):
    pts = [[b["time"], round(v, 6)] for b, v in zip(bars, vals) if v is not None][-ultimos:]
    return {"nome": nome, "cor": cor, "pontos": pts}


def _bandas(bars, n, k):
    c = [b["close"] for b in bars]
    mid, up, dn = [None] * len(c), [None] * len(c), [None] * len(c)
    for i in range(n - 1, len(c)):
        j = c[i - n + 1 : i + 1]
        m = sum(j) / n
        s = (sum((x - m) ** 2 for x in j) / n) ** 0.5
        mid[i], up[i], dn[i] = m, m + k * s, m - k * s
    return mid, up, dn


def _f(v, d):
    return f"{v:.{d}f}"


def radar(feed, op, ativo) -> dict:
    tf = op["tf"]
    n = 600 if tf in ("D1", "H4") else 1500
    bars = feed.candles(ativo, tf, n)
    d = feed.digits(ativo)
    if len(bars) < 60:
        return {"tf": tf, "texto": ["Sem dados suficientes para este ativo."], "linhas": [], "series": [], "caixas": []}
    oid = op["id"]
    c = [b["close"] for b in bars]
    p = c[-1]
    a = atr(bars, 14)
    A = a[-2]
    L, S, CX, T = [], [], [], []
    extra = {}

    if oid in ("tartaruga", "dennis"):
        ne, ns = (55, 20) if oid == "tartaruga" else (20, 10)
        e = donchian_estado(bars, feed.cost(ativo, bars), ne, ns, 2.0)
        nv = e["niveis"]
        up = [max(x["high"] for x in bars[max(0, i - ne + 1) : i + 1]) if i >= ne else None for i in range(len(bars))]
        dn = [min(x["low"] for x in bars[max(0, i - ne + 1) : i + 1]) if i >= ne else None for i in range(len(bars))]
        S += [_serie(bars, up, f"máxima de {ne} dias", "green"), _serie(bars, dn, f"mínima de {ne} dias", "red")]
        if e["aberta"]:
            x = e["aberta"]
            sai = nv["sai_compra"] if x["dir"] == 1 else nv["sai_venda"]
            T.append(f"Está {'COMPRADO' if x['dir'] == 1 else 'VENDIDO'} desde {datetime.fromtimestamp(x['entrada_t'], timezone.utc):%d/%m} "
                     f"em {_f(x['entrada'], d)} ({x['r_atual']:+.2f}x o risco agora).")
            T.append(f"Sai se fechar {'abaixo' if x['dir'] == 1 else 'acima'} de {_f(sai, d)} (canal de {ns} dias) ou no stop {_f(x['stop'], d)}.")
            L += [{"preco": sai, "nome": f"saída ({ns} dias)", "cor": "orange"}, {"preco": x["stop"], "nome": "stop", "cor": "red"}]
        else:
            T.append(f"Fora do mercado. Compra se o dia fechar acima de {_f(nv['rompe_compra'], d)}; vende se fechar abaixo de {_f(nv['rompe_venda'], d)}.")
            dist = min(abs(nv["rompe_compra"] - p), abs(p - nv["rompe_venda"])) / A
            T.append(f"O gatilho mais próximo está a {dist:.1f} ATR do preço.")
            L += [{"preco": nv["rompe_compra"], "nome": "gatilho de compra", "cor": "green"},
                  {"preco": nv["rompe_venda"], "nome": "gatilho de venda", "cor": "red"}]

    elif oid == "tudor_jones":
        m200, m50 = sma(c, 200), sma(c, 50)
        S += [_serie(bars, m200, "média 200", "purple"), _serie(bars, m50, "média 50", "orange")]
        if m200[-2]:
            acima = c[-2] > m200[-2]
            hi = max(x["high"] for x in bars[-12:-2]); lo = min(x["low"] for x in bars[-12:-2])
            T.append(f"Preço {'ACIMA' if acima else 'ABAIXO'} da média de 200 ({_f(m200[-2], d)}): ele só {'compra' if acima else 'vende'}.")
            T.append(f"Gatilho: fechar {'acima de ' + _f(hi, d) if acima else 'abaixo de ' + _f(lo, d)} (rompimento de 10 dias).")
            L.append({"preco": hi if acima else lo, "nome": "rompimento de 10 dias", "cor": "green" if acima else "red"})

    elif oid == "seykota":
        e15, e150 = ema(c, 15), ema(c, 150)
        S += [_serie(bars, e15, "EMA 15", "blue"), _serie(bars, e150, "EMA 150", "purple")]
        if e150[-2]:
            lado = 1 if e15[-2] > e150[-2] else -1
            k = len(c) - 2
            while k > 150 and (1 if e15[k] > e150[k] else -1) == lado:
                k -= 1
            T.append(f"A média curta está {'ACIMA' if lado == 1 else 'ABAIXO'} da longa desde {datetime.fromtimestamp(bars[k + 1]['time'], timezone.utc):%d/%m/%Y}: "
                     f"o lado dele é {'COMPRA' if lado == 1 else 'VENDA'}.")
            T.append(f"Vira de lado quando as médias se cruzarem (distância agora: {abs(e15[-2] - e150[-2]) / A:.1f} ATR).")

    elif oid == "kotegawa":
        m25 = sma(c, 25)
        up = [m + 3.5 * x if m else None for m, x in zip(m25, a)]
        dn = [m - 3.5 * x if m else None for m, x in zip(m25, a)]
        S += [_serie(bars, m25, "média 25", "orange"), _serie(bars, up, "+3,5 ATR (vende)", "red"), _serie(bars, dn, "−3,5 ATR (compra)", "green")]
        dev = (c[-2] - m25[-2]) / A
        T.append(f"O preço está {abs(dev):.1f} ATR {'acima' if dev > 0 else 'abaixo'} da média de 25. Ele só age a partir de 3,5 ATR de exagero.")
        T.append(f"Compra abaixo de {_f(dn[-2], d)} · vende acima de {_f(up[-2], d)} · alvo: volta à média ({_f(m25[-2], d)}).")

    elif oid == "connors":
        m200, m5, r2 = sma(c, 200), sma(c, 5), rsi(c, 2)
        S += [_serie(bars, m200, "média 200", "purple"), _serie(bars, m5, "média 5 (saída)", "orange")]
        if m200[-2]:
            acima = c[-2] > m200[-2]
            T.append(f"Tendência longa: {'ALTA' if acima else 'QUEDA'} (preço {'acima' if acima else 'abaixo'} da média de 200).")
            T.append(f"RSI(2) agora: {r2[-2]:.0f}. Ele {'compra quando cair abaixo de 10' if acima else 'vende quando subir acima de 90'}.")

    elif oid in ("bollinger", "elastico", "niederhoffer", "ltcm"):
        k = 1.5 if oid == "ltcm" else 2.0
        mid, up, dn = _bandas(bars, 20, k)
        S += [_serie(bars, mid, "média 20", "orange"), _serie(bars, up, f"banda +{k}σ", "red"), _serie(bars, dn, f"banda −{k}σ", "green")]
        if oid == "bollinger":
            bw = [(u - l) / m if m else None for u, l, m in zip(up, dn, mid)]
            ref = min(x for x in bw[-122:-2] if x)
            aperto = bw[-2] <= ref * 1.05
            T.append(f"Largura das bandas: {bw[-2] / ref:.2f}x o aperto mínimo dos últimos 120 períodos. {'APERTO: pronto para disparar.' if aperto else 'Sem aperto: não opera.'}")
            T.append("Entra a favor quando, em aperto, o preço fechar fora da banda.")
        elif oid == "elastico":
            T.append("Espera o preço sair da banda e fechar de volta para dentro; aí aposta no retorno à média.")
        elif oid == "niederhoffer":
            T.append("Entra contra quando o preço passa 2 desvios da média e NÃO usa stop: só sai quando o preço volta à média.")
        else:
            T.append("Entra contra 1,5 desvio fora da média, alvo minúsculo (0,3 ATR), stop longe (4 ATR) e risco 3x. Ganha quase sempre, pouco.")
        L += [{"preco": up[-2], "nome": "banda superior", "cor": "red"}, {"preco": dn[-2], "nome": "banda inferior", "cor": "green"}]

    elif oid == "livermore":
        hi = max(x["high"] for x in bars[-22:-2]); lo = min(x["low"] for x in bars[-22:-2])
        ranges = [max(x["high"] for x in bars[k - 20 : k]) - min(x["low"] for x in bars[k - 20 : k]) for k in range(len(bars) - 242, len(bars) - 2, 20)]
        comp = (hi - lo) / (sum(ranges) / len(ranges)) if ranges else 1
        CX.append({"t0": bars[-22]["time"], "t1": bars[-2]["time"], "hi": hi, "lo": lo, "nome": "caixa de 20 dias", "cor": "blue"})
        T.append(f"Range de 20 dias = {comp:.0%} do normal. {'COMPRIMIDO: rompimento vale entrada.' if comp < 0.6 else 'Não está comprimido o bastante (precisa < 60%).'}")
        T.append(f"Compra acima de {_f(hi, d)} · vende abaixo de {_f(lo, d)}.")
        L += [{"preco": hi, "nome": "pivô de compra", "cor": "green"}, {"preco": lo, "nome": "pivô de venda", "cor": "red"}]

    elif oid == "raschke_grail":
        ax, pdi, mdi = adx(bars)
        e20 = ema(c, 20)
        S.append(_serie(bars, e20, "EMA 20", "orange"))
        forte = (ax[-2] or 0) > 30
        T.append(f"ADX agora: {ax[-2] or 0:.0f} ({'tendência FORTE' if forte else 'tendência fraca: não opera'}), lado {'COMPRADOR' if pdi[-2] > mdi[-2] else 'VENDEDOR'}.")
        T.append(f"Gatilho: com ADX > 30, o preço tocar a EMA 20 ({_f(e20[-2], d)}) e romper a barra do toque a favor.")

    elif oid == "raschke_soup":
        hi = max(x["high"] for x in bars[-22:-2]); lo = min(x["low"] for x in bars[-22:-2])
        T.append(f"Vigia a máxima ({_f(hi, d)}) e a mínima ({_f(lo, d)}) de 20 barras: se o preço romper e fechar de volta, entra CONTRA o rompimento.")
        L += [{"preco": hi, "nome": "máx. 20 (vende se falhar)", "cor": "red"}, {"preco": lo, "nome": "mín. 20 (compra se falhar)", "cor": "green"}]

    elif oid in ("larry_fiel", "equipe"):
        dias = dias_fx(bars)
        if len(dias) > 1 and len(dias[-2]) >= 12:
            on = [bars[i] for i in dias[-2]]
            m = (max(b["high"] for b in on) - min(b["low"] for b in on)) / 2
            op_ = bars[dias[-1][0]]["open"]
            L += [{"preco": op_ + m, "nome": "compra: abertura + metade de ontem", "cor": "green"},
                  {"preco": op_ - m, "nome": "venda: abertura − metade de ontem", "cor": "red"},
                  {"preco": op_, "nome": "abertura do dia = stop", "cor": "gray"}]
            T.append(f"{'Larry Williams, hoje' if oid == 'equipe' else 'Hoje'}: compra se subir a {_f(op_ + m, d)}, vende se cair a {_f(op_ - m, d)}. Stop na abertura do dia ({_f(op_, d)}). Sai na primeira abertura de dia com lucro.")

    if oid in ("unger", "equipe"):
        dias = dias_fx(bars)
        if len(dias) > 1 and len(dias[-2]) >= 12:
            on = [bars[i] for i in dias[-2]]
            hi, lo = max(b["high"] for b in on), min(b["low"] for b in on)
            corpo = abs(on[-1]["close"] - on[0]["open"]) / ((hi - lo) or 1)
            quem = "Andrea Unger: ontem" if oid == "equipe" else "Ontem"
            if corpo <= .5:
                L += [{"preco": hi, "nome": "máxima de ontem: compra", "cor": "green"}, {"preco": lo, "nome": "mínima de ontem: venda", "cor": "red"}]
                T.append(f"{quem} foi um dia indeciso (corpo de {corpo:.0%}). Compra acima de {_f(hi, d)}, vende abaixo de {_f(lo, d)} e sai no fim do dia.")
            else:
                T.append(f"{quem} não foi um dia indeciso (corpo de {corpo:.0%}, precisa ser até 50%). Hoje não entra.")

    elif oid in ("londres", "londres_inv", "londres_parado"):
        if oid == "londres_parado":
            from .operadores import dia_parado
            k, hoje = dia_parado(feed, ativo), bars[-1]["time"] // 86400
            if hoje in k:
                T.append(f"O dia anterior andou {k[hoje]:.0%} do normal. {'Dia parado: hoje ele pode operar.' if k[hoje] < .5 else 'Precisa ser menos de 50%: hoje ele não opera.'}")
        ses = [s for s in camadas.sessoes(bars, 900, dias=1) if s["nome"] == "Ásia"]
        if ses:
            s = ses[-1]
            CX.append({**s, "nome": "faixa da Ásia", "cor": "blue"})
            L += [{"preco": s["hi"], "nome": "topo da Ásia", "cor": "red" if oid == "londres_inv" else "green"},
                  {"preco": s["lo"], "nome": "fundo da Ásia", "cor": "green" if oid == "londres_inv" else "red"}]
            if oid != "londres_inv":
                T.append(f"Faixa da Ásia: {_f(s['lo'], d)} a {_f(s['hi'], d)}. Entre 4h e 7h (Brasília), compra no rompimento do topo ou vende no do fundo.")
            else:
                T.append(f"Faixa da Ásia: {_f(s['lo'], d)} a {_f(s['hi'], d)}. Se o preço romper um lado entre 4h e 7h e fechar de volta dentro, entra CONTRA.")

    elif oid == "smc":
        e50 = ema(c, 50)
        S.append(_serie(bars, e50, "EMA 50 (tendência)", "purple"))
        for z in camadas.fvg(bars, tf, janela=150, max_por_lado=3):
            CX.append({"t0": z["t"], "t1": bars[-1]["time"], "hi": z["ate"], "lo": z["de"], "nome": f"FVG de {z['tipo']}", "cor": "green" if z["tipo"] == "alta" else "red"})
        extra["lado"] = 1 if c[-2] > (e50[-2] or c[-2]) else -1
        lado = "ALTA" if extra["lado"] == 1 else "QUEDA"
        T.append(f"Tendência pela EMA 50: {lado}. Espera o preço voltar a um FVG a favor dela para entrar.")

    elif oid in ("brooks_scalper", "brooks_swing", "caca_falso", "brooks_disciplinado", "brooks_forca", "brooks_range", "brooks_fiel", "spike_canal"):
        S.append(_serie(bars, ema(c, 20), "EMA 20", "orange"))
        ctf = CTX_TF.get(tf)
        ctx = brooks.ctx_always_in(feed.candles(ativo, ctf, 400), TF_SECONDS[ctf]) if ctf else None
        res = brooks.analyze(bars, TF_SECONDS[tf], d, feed.cost(ativo, bars), ctx, False)
        r = res["resumo"]
        lado = {1: "ALTA", -1: "QUEDA", 0: "sem lado"}
        T.append(f"Lê o {tf}: {lado[r['always_in']]}, estado {r['estado'].replace('_', ' ')}; tempo maior ({ctf}): {lado.get(r['always_in_ctx'], '–')}.")
        T.append("Procura os setups dele no fechamento de cada barra. As marcas no gráfico mostram onde já entrou.")

    elif oid in ("acaso", "leeson"):
        T.append("Não enxerga nada no gráfico: sorteia hora e direção (uma entrada por dia).")
        if oid == "leeson":
            T.append("Depois de cada perda, DOBRA o risco do próximo trade. É assim que ele quebra.")

    return {"tf": tf, "texto": T, "linhas": L, "series": S, "caixas": CX, **extra}
