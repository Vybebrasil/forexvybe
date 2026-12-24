"""Operadores INSPIRADOS em traders famosos (regras públicas e documentadas, adaptadas ao forex)
e operadores que REPETEM o erro de quem quebrou a banca.

Nenhuma regra aqui é "a regra secreta" de ninguém: são versões simplificadas e testáveis do
que essas pessoas publicaram ou do que está documentado sobre elas. Mesmas regras de honestidade
de estrategias.py (sem olhar o futuro, ambiguidade conta como stop, custos em R).

Campo extra nos trades: "risco_mult" = múltiplo do risco padrão (1% da banca). Os quebradores
usam isso (martingale, alavancagem) — e é exatamente por isso que quebram.
"""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from .brooks import atr, ema
from .estrategias import simular


# ------------------------------------------------------------------ indicadores
def sma(v, n):
    out, s = [], 0.0
    for i, x in enumerate(v):
        s += x
        if i >= n:
            s -= v[i - n]
        out.append(s / n if i >= n - 1 else None)
    return out


def rsi(closes, n=2):
    out, g, p = [None] * len(closes), 0.0, 0.0
    for i in range(1, len(closes)):
        d = closes[i] - closes[i - 1]
        up, dn = max(d, 0), max(-d, 0)
        if i <= n:
            g += up / n
            p += dn / n
            if i == n:
                out[i] = 100 if p == 0 else 100 - 100 / (1 + g / p)
            continue
        g = (g * (n - 1) + up) / n
        p = (p * (n - 1) + dn) / n
        out[i] = 100 if p == 0 else 100 - 100 / (1 + g / p)
    return out


def adx(bars, n=14):
    """ADX de Wilder + (+DI, -DI)."""
    L = len(bars)
    adx_o, pdi_o, mdi_o = [None] * L, [None] * L, [None] * L
    tr_s = pdm_s = mdm_s = 0.0
    dxs, ax = [], None
    for i in range(1, L):
        h, l, pc = bars[i]["high"], bars[i]["low"], bars[i - 1]["close"]
        up, dn = h - bars[i - 1]["high"], bars[i - 1]["low"] - l
        pdm = up if up > dn and up > 0 else 0.0
        mdm = dn if dn > up and dn > 0 else 0.0
        tr = max(h - l, abs(h - pc), abs(l - pc))
        if i <= n:
            tr_s += tr; pdm_s += pdm; mdm_s += mdm
            if i < n:
                continue
        else:
            tr_s = tr_s - tr_s / n + tr
            pdm_s = pdm_s - pdm_s / n + pdm
            mdm_s = mdm_s - mdm_s / n + mdm
        pdi = 100 * pdm_s / tr_s if tr_s else 0
        mdi = 100 * mdm_s / tr_s if tr_s else 0
        dx = 100 * abs(pdi - mdi) / (pdi + mdi) if pdi + mdi else 0
        pdi_o[i], mdi_o[i] = pdi, mdi
        if ax is None:
            dxs.append(dx)
            if len(dxs) == n:
                ax = sum(dxs) / n
        else:
            ax = (ax * (n - 1) + dx) / n
        adx_o[i] = ax
    return adx_o, pdi_o, mdi_o


def _um_por_vez(bars, gerar):
    """Percorre as barras; gerar(i) devolve um trade (simulado) ou None. Só um trade por vez."""
    trades, livre = [], -1
    for i in range(1, len(bars) - 1):
        if i <= livre:
            continue
        t = gerar(i)
        if not t:
            continue
        trades.append(t)
        if t["status"] == "aberto":
            break
        livre = next((j for j in range(i, len(bars)) if bars[j]["time"] >= t["saida_t"]), len(bars))
    return trades


# ================================================================== LENDAS
def kotegawa(bars, custo):
    """Takashi Kotegawa (BNF): comprava ações que tinham caído muito abaixo da média de 25 dias
    (a 'taxa de desvio' / kairi) e vendia no repique. Adaptado ao forex (H4, os dois lados):
    afastamento da média de 25 maior que 3,5 ATR -> entra contra o exagero na abertura seguinte;
    alvo = volta à média de 25; stop de 2 ATR; sai em 30 barras."""
    c = [b["close"] for b in bars]
    m, a = sma(c, 25), atr(bars, 14)

    def g(i):
        if m[i] is None or i < 30:
            return None
        dev = (c[i] - m[i]) / a[i]
        d = 1 if dev < -3.5 else -1 if dev > 3.5 else 0
        if not d:
            return None
        e = bars[i + 1]["open"]
        return simular(bars, i + 1, d, e, e - d * 2 * a[i], m[i], custo, 30)
    return _um_por_vez(bars, g)


def tudor_jones(bars, custo):
    """Paul Tudor Jones: 'nada de bom acontece abaixo da média de 200 dias'. D1: só compra acima
    da média de 200 (só vende abaixo); entra no rompimento de 10 dias a favor; stop 3 ATR;
    sai quando o fechamento cruza a média de 50."""
    c = [b["close"] for b in bars]
    m200, m50, a = sma(c, 200), sma(c, 50), atr(bars, 20)
    trades, pos = [], None
    for i in range(201, len(bars) - 1):
        b, prox = bars[i], bars[i + 1]
        if pos:
            d = pos["dir"]
            if (b["low"] <= pos["stop"]) if d == 1 else (b["high"] >= pos["stop"]):
                px = min(b["open"], pos["stop"]) if d == 1 else max(b["open"], pos["stop"])
                trades.append(_fecha(pos, b["time"], px, custo)); pos = None; continue
            if (c[i] < m50[i]) if d == 1 else (c[i] > m50[i]):
                trades.append(_fecha(pos, prox["time"], prox["open"], custo)); pos = None
            continue
        hi = max(x["high"] for x in bars[i - 10 : i])
        lo = min(x["low"] for x in bars[i - 10 : i])
        d = 1 if c[i] > m200[i] and c[i] > hi else -1 if c[i] < m200[i] and c[i] < lo else 0
        if d:
            e = prox["open"]
            pos = {"dir": d, "entrada_t": prox["time"], "entrada": e, "stop": e - d * 3 * a[i], "alvo": None}
    if pos:
        trades.append(_aberto(pos, bars[-1]))
    return trades


def _fecha(pos, t, px, custo):
    R = abs(pos["entrada"] - pos["stop"])
    return {**pos, "status": "fechado", "saida_t": t, "saida": px, "r": round((px - pos["entrada"]) * pos["dir"] / R - custo / R, 3)}


def _aberto(pos, b):
    R = abs(pos["entrada"] - pos["stop"])
    return {**pos, "status": "aberto", "saida_t": None, "saida": None, "r": None,
            "r_atual": round((b["close"] - pos["entrada"]) * pos["dir"] / R, 2)}


def holy_grail(bars, custo):
    """Linda Raschke, 'Holy Grail' (livro Street Smarts, com Larry Connors): tendência forte
    (ADX > 30) e o preço recua até a média exponencial de 20 -> entra com ordem stop no
    rompimento da barra que tocou a média, a favor da tendência. Stop na outra ponta da barra;
    alvo 2R; sai em 30 barras."""
    ax, pdi, mdi = adx(bars)
    e20 = ema([b["close"] for b in bars], 20)

    def g(i):
        if ax[i] is None or e20[i] is None or ax[i] < 30:
            return None
        b, n = bars[i], bars[i + 1]
        d = 1 if pdi[i] > mdi[i] else -1
        if not (b["low"] <= e20[i] <= b["high"]):
            return None
        e = b["high"] if d == 1 else b["low"]
        if not ((n["high"] > e) if d == 1 else (n["low"] < e)):
            return None
        stop = b["low"] if d == 1 else b["high"]
        if abs(e - stop) <= 0:
            return None
        return simular(bars, i + 1, d, e, stop, e + d * 2 * abs(e - stop), custo, 30)
    return _um_por_vez(bars, g)


def turtle_soup(bars, custo):
    """Linda Raschke, 'Turtle Soup': aposta CONTRA o rompimento de 20 barras que as Tartarugas
    comprariam. Faz nova mínima (máxima) de 20 barras, mas a anterior foi há 4+ barras e o preço
    fecha de volta acima (abaixo) dela -> entra contra na abertura seguinte. Stop além da nova
    mínima (máxima); alvo 2R."""
    def g(i):
        if i < 25:
            return None
        jan = bars[i - 20 : i]
        lo = min(x["low"] for x in jan); hi = max(x["high"] for x in jan)
        i_lo = max(k for k in range(i - 20, i) if bars[k]["low"] == lo)
        i_hi = max(k for k in range(i - 20, i) if bars[k]["high"] == hi)
        b = bars[i]
        d = 0
        if b["low"] < lo and i - i_lo >= 4 and b["close"] > lo:
            d, stop = 1, b["low"]
        elif b["high"] > hi and i - i_hi >= 4 and b["close"] < hi:
            d, stop = -1, b["high"]
        if not d:
            return None
        e = bars[i + 1]["open"]
        if (e - stop) * d <= 0:
            return None
        return simular(bars, i + 1, d, e, stop, e + d * 2 * abs(e - stop), custo, 20)
    return _um_por_vez(bars, g)


def connors_rsi2(bars, custo):
    """Larry Connors, RSI(2): a favor da tendência longa, compra o exagero de curto prazo.
    H4: acima da média de 200 e RSI(2) < 10 -> compra na abertura seguinte (vende no espelho);
    sai quando fecha acima (abaixo) da média de 5; stop de 3 ATR; máximo 20 barras."""
    c = [b["close"] for b in bars]
    m200, m5, r2, a = sma(c, 200), sma(c, 5), rsi(c, 2), atr(bars, 14)
    trades, pos = [], None
    for i in range(201, len(bars) - 1):
        b, prox = bars[i], bars[i + 1]
        if pos:
            d = pos["dir"]
            if (b["low"] <= pos["stop"]) if d == 1 else (b["high"] >= pos["stop"]):
                px = min(b["open"], pos["stop"]) if d == 1 else max(b["open"], pos["stop"])
                trades.append(_fecha(pos, b["time"], px, custo)); pos = None; continue
            if ((c[i] > m5[i]) if d == 1 else (c[i] < m5[i])) or i - pos["i"] >= 20:
                trades.append(_fecha(pos, prox["time"], prox["open"], custo)); pos = None
            continue
        if r2[i] is None:
            continue
        d = 1 if c[i] > m200[i] and r2[i] < 10 else -1 if c[i] < m200[i] and r2[i] > 90 else 0
        if d:
            e = prox["open"]
            pos = {"dir": d, "entrada_t": prox["time"], "entrada": e, "stop": e - d * 3 * a[i], "alvo": None, "i": i + 1}
    if pos:
        trades.append(_aberto(pos, bars[-1]))
    for t in trades:
        t.pop("i", None)
    return trades


def bollinger_squeeze(bars, custo):
    """John Bollinger, 'squeeze': quando as bandas ficam no aperto mais estreito dos últimos
    120 períodos, a volatilidade tende a explodir. H1: aperto + fechamento fora da banda ->
    entra a favor na abertura seguinte. Stop na média de 20; alvo 2R."""
    c = [b["close"] for b in bars]
    n = 20
    bw, mid, up, dn = [None] * len(c), [None] * len(c), [None] * len(c), [None] * len(c)
    for i in range(n - 1, len(c)):
        j = c[i - n + 1 : i + 1]
        m = sum(j) / n
        s = (sum((x - m) ** 2 for x in j) / n) ** 0.5
        mid[i], up[i], dn[i] = m, m + 2 * s, m - 2 * s
        bw[i] = 4 * s / m if m else None

    def g(i):
        if i < 140 or bw[i - 1] is None:
            return None
        if bw[i - 1] > min(x for x in bw[i - 120 : i] if x is not None) * 1.05:
            return None
        d = 1 if c[i] > up[i] else -1 if c[i] < dn[i] else 0
        if not d:
            return None
        e = bars[i + 1]["open"]
        stop = mid[i]
        if (e - stop) * d <= 0:
            return None
        return simular(bars, i + 1, d, e, stop, e + d * 2 * abs(e - stop), custo, 40)
    return _um_por_vez(bars, g)


def livermore(bars, custo):
    """Jesse Livermore, 'pontos pivôs': esperar o preço se comprimir e entrar quando rompe.
    D1: range dos últimos 20 dias menor que 60% da média de ranges de 20 dias do último ano,
    e o fechamento rompe a máxima (mínima) desses 20 dias -> entra; stop 2 ATR; sai quando
    perde a mínima (máxima) de 10 dias."""
    a = atr(bars, 20)
    trades, pos = [], None
    for i in range(260, len(bars) - 1):
        b, prox = bars[i], bars[i + 1]
        if pos:
            d = pos["dir"]
            if (b["low"] <= pos["stop"]) if d == 1 else (b["high"] >= pos["stop"]):
                px = min(b["open"], pos["stop"]) if d == 1 else max(b["open"], pos["stop"])
                trades.append(_fecha(pos, b["time"], px, custo)); pos = None; continue
            lo10 = min(x["low"] for x in bars[i - 10 : i]); hi10 = max(x["high"] for x in bars[i - 10 : i])
            if (b["close"] < lo10) if d == 1 else (b["close"] > hi10):
                trades.append(_fecha(pos, prox["time"], prox["open"], custo)); pos = None
            continue
        jan = bars[i - 20 : i]
        hi, lo = max(x["high"] for x in jan), min(x["low"] for x in jan)
        ranges = [max(x["high"] for x in bars[k - 20 : k]) - min(x["low"] for x in bars[k - 20 : k]) for k in range(i - 240, i, 20)]
        if hi - lo > 0.6 * (sum(ranges) / len(ranges)):
            continue
        d = 1 if b["close"] > hi else -1 if b["close"] < lo else 0
        if d:
            e = prox["open"]
            pos = {"dir": d, "entrada_t": prox["time"], "entrada": e, "stop": e - d * 2 * a[i], "alvo": None}
    if pos:
        trades.append(_aberto(pos, bars[-1]))
    return trades


def smc_fvg(bars, custo):
    """SMC/ICT simplificado: FVG (vazio de 3 barras) a favor da tendência (preço do lado certo
    da média exponencial de 50). Na PRIMEIRA volta do preço ao vazio, sem fechar além dele,
    entra a favor na abertura seguinte. Stop além do vazio (+0,2 ATR); alvo 2R; 40 barras."""
    e50 = ema([b["close"] for b in bars], 50)
    a = atr(bars, 14)
    gaps = []          # vazios ainda não testados: (dir, de, ate, idx)

    def g(i):
        nonlocal gaps
        if i < 60 or e50[i] is None:
            return None
        b0, b2 = bars[i - 2], bars[i]
        if b2["low"] > b0["high"] and b2["close"] > e50[i]:
            gaps.append((1, b0["high"], b2["low"], i))
        elif b2["high"] < b0["low"] and b2["close"] < e50[i]:
            gaps.append((-1, b2["high"], b0["low"], i))
        gaps = [x for x in gaps if i - x[3] <= 60][-10:]
        for k, (d, de, ate, j) in enumerate(gaps):
            if j >= i:
                continue
            b = bars[i]
            toca = b["low"] <= ate if d == 1 else b["high"] >= de
            if not toca:
                continue
            gaps.pop(k)
            furou = b["close"] < de if d == 1 else b["close"] > ate
            if furou:
                return None
            e = bars[i + 1]["open"]
            stop = de - 0.2 * a[i] if d == 1 else ate + 0.2 * a[i]
            if (e - stop) * d <= 0:
                return None
            return simular(bars, i + 1, d, e, stop, e + d * 2 * abs(e - stop), custo, 40)
        return None
    return _um_por_vez(bars, g)


# ================================================================== QUEBRARAM A BANCA
def leeson_martingale(bars, custo, ativo):
    """Nick Leeson (Barings, 1995): apostas cada vez maiores para recuperar perdas. Aqui: entradas
    sorteadas (como o Acaso), mas DOBRA o risco depois de cada perda (1%, 2%, 4%, 8%...) e volta
    a 1% depois de um ganho. Parece funcionar... até a sequência ruim que leva a conta."""
    a = atr(bars, 14)
    mult = 1

    def g(i):
        nonlocal mult
        if i < 30:
            return None
        h = int(hashlib.md5(f"L{ativo}{bars[i]['time']}".encode()).hexdigest()[:8], 16)
        if h % 24:
            return None
        d = 1 if (h >> 8) % 2 else -1
        e = bars[i + 1]["open"]
        t = simular(bars, i + 1, d, e, e - d * 1.5 * a[i], e + d * 1.5 * a[i], custo, 24)
        t["risco_mult"] = mult
        if t["status"] == "fechado":
            mult = 1 if t["r"] > 0 else min(mult * 2, 1024)
        return t
    return _um_por_vez(bars, g)


def niederhoffer(bars, custo):
    """Victor Niederhoffer (quebrou em 1997 e de novo em 2007): apostava que exageros voltam e
    se recusava a usar stop. H4: preço mais de 2 desvios fora da média de 20 -> entra contra;
    só sai quando volta à média. Sem stop de verdade: o 'stop' aqui é a chamada de margem,
    15 ATR adiante. O risco é medido em 1 ATR (1% da banca por ATR de distância)."""
    c = [b["close"] for b in bars]
    a = atr(bars, 14)

    def g(i):
        if i < 25:
            return None
        j = c[i - 19 : i + 1]
        m = sum(j) / 20
        s = (sum((x - m) ** 2 for x in j) / 20) ** 0.5
        d = -1 if c[i] > m + 2 * s else 1 if c[i] < m - 2 * s else 0
        if not d:
            return None
        e = bars[i + 1]["open"]
        t = simular(bars, i + 1, d, e, e - d * 15 * a[i], m, custo, 600)
        # resultado medido em ATR (risco nominal = 1 ATR), não nos 15 ATR do "stop"
        esc = 15
        if t.get("r") is not None:
            t["r"] = round(t["r"] * esc, 3)
        if t.get("r_atual") is not None:
            t["r_atual"] = round(t["r_atual"] * esc, 2)
        return t
    return _um_por_vez(bars, g)


def ltcm(bars, custo):
    """LTCM (1998): ganhar centavos com muita alavancagem, apostando que distorções pequenas
    se corrigem — até a distorção não se corrigir. H1: preço 1,5 desvio fora da média de 20 ->
    entra contra com alvo minúsculo (0,3 ATR) e stop longe (4 ATR), arriscando 3x o normal.
    Ganha quase sempre, pouco; quando perde, perde muito."""
    c = [b["close"] for b in bars]
    a = atr(bars, 14)

    def g(i):
        if i < 25:
            return None
        j = c[i - 19 : i + 1]
        m = sum(j) / 20
        s = (sum((x - m) ** 2 for x in j) / 20) ** 0.5
        d = -1 if c[i] > m + 1.5 * s else 1 if c[i] < m - 1.5 * s else 0
        if not d:
            return None
        e = bars[i + 1]["open"]
        t = simular(bars, i + 1, d, e, e - d * 4 * a[i], e + d * 0.3 * a[i], custo, 48)
        t["risco_mult"] = 3
        return t
    return _um_por_vez(bars, g)
