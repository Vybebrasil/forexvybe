"""Versões fiéis às fontes originais (fontes em conhecimento/10_robos_fieis.md).

Regras e números escritos ANTES de ver qualquer resultado; não foram ajustados depois.
fn(bars, custo) -> trades no formato dos operadores. Só usa vela fechada; com gap, sai na abertura.
Onde o original não tem stop, R é só a régua de tamanho (a perda pode passar de 1).
"""
from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from .brooks import atr, ema


def _t(bars, i, k, d, px, stop, saida, R, custo, r=None, alvo=None):
    """Trade fechado: entrou na vela i, saiu na vela k."""
    r = (saida - px) * d / R - custo / R if r is None else r
    return {"dir": d, "entrada_t": bars[i]["time"], "entrada": px, "stop": stop, "alvo": alvo, "status": "fechado",
            "saida_t": bars[k]["time"], "saida": saida, "r": round(r, 3)}


def _ab(bars, i, d, px, stop, R, alvo=None):
    return {"dir": d, "entrada_t": bars[i]["time"], "entrada": px, "stop": stop, "alvo": alvo, "status": "aberto", "saida_t": None,
            "saida": None, "r": None, "r_atual": round((bars[-1]["close"] - px) * d / R, 2)}


def _sma(v, n):
    out, s = [None] * len(v), 0.0
    for i, x in enumerate(v):
        s += x - (v[i - n] if i >= n else 0)
        if i >= n - 1:
            out[i] = s / n
    return out


def _bate(b, stop, d):
    return b["low"] <= stop if d == 1 else b["high"] >= stop


def _pior(b, nivel, d):
    """Preço de saída num stop, com gap."""
    return min(b["open"], nivel) if d == 1 else max(b["open"], nivel)


def levar(bars, i, d, px, stop, alvo, custo, maximo=200, sair=None):
    """Entrou na vela i. Stop, alvo, ou sair[k] verdadeiro no fechamento de k (sai na abertura seguinte). Empate conta stop."""
    R = abs(px - stop)
    for k in range(i, min(len(bars), i + maximo)):
        b = bars[k]
        if _bate(b, stop, d):
            return _t(bars, i, k, d, px, stop, stop if k == i else _pior(b, stop, d), R, custo, None, alvo)
        if alvo is not None and (b["high"] >= alvo if d == 1 else b["low"] <= alvo):
            return _t(bars, i, k, d, px, stop, alvo, R, custo, None, alvo)
        if sair and sair[k] == -d and k + 1 < len(bars):
            return _t(bars, i, k + 1, d, px, stop, bars[k + 1]["open"], R, custo, None, alvo)
    if i + maximo > len(bars):
        return _ab(bars, i, d, px, stop, R, alvo)
    k = i + maximo - 1
    return _t(bars, i, k, d, px, stop, bars[k]["close"], R, custo, None, alvo)


# ---------------------------------------------------------------- lendas, D1
def tartarugas(bars, custo):
    """Ordem no rompimento de 20 dias; pula se o rompimento anterior teria dado lucro (aí só entra no de 55). Soma 1 unidade a cada
    meio N a favor, até 4; stop 2N da última. Sai no extremo contrário de 10 dias."""
    a, out, p, s, ganhou = atr(bars, 20), [], None, None, False
    for i in range(56, len(bars)):
        b, N = bars[i], a[i - 1]
        hi20, lo20 = max(x["high"] for x in bars[i - 20:i]), min(x["low"] for x in bars[i - 20:i])
        hi10, lo10 = max(x["high"] for x in bars[i - 10:i]), min(x["low"] for x in bars[i - 10:i])
        # sombra: o que o último rompimento de 20 dias teria feito, operado ou não
        antes = ganhou
        if s:
            sd, spx, sst = s
            if _bate(b, sst, sd):
                ganhou, s = False, None
            elif _bate(b, lo10 if sd == 1 else hi10, sd):
                ganhou, s = ((lo10 if sd == 1 else hi10) - spx) * sd > 0, None
        elif b["high"] > hi20 or b["low"] < lo20:
            sd = 1 if b["high"] > hi20 else -1
            spx = max(b["open"], hi20) if sd == 1 else min(b["open"], lo20)
            s = (sd, spx, spx - sd * 2 * N)
        if p:
            d = p["d"]
            nivel = max(p["stop"], lo10) if d == 1 else min(p["stop"], hi10)
            if _bate(b, nivel, d):
                px = _pior(b, nivel, d)
                R = 2 * p["N"]
                out.append(_t(bars, p["i"], i, d, p["u"][0], p["s0"], px, R, custo, sum((px - u) * d - custo for u in p["u"]) / R))
                p = None
                continue
        else:
            n = 55 if antes else 20
            hi, lo = max(x["high"] for x in bars[i - n:i]), min(x["low"] for x in bars[i - n:i])
            d = 1 if b["high"] > hi else -1 if b["low"] < lo else 0
            if not d:
                continue
            px = max(b["open"], hi) if d == 1 else min(b["open"], lo)
            p = {"d": d, "i": i, "N": N, "u": [px], "stop": px - d * 2 * N, "s0": px - d * 2 * N}
            if _bate(b, p["stop"], d):
                out.append(_t(bars, i, i, d, px, p["stop"], p["stop"], 2 * N, custo))
                p = None
                continue
        while p and len(p["u"]) < 4:
            prox = p["u"][-1] + p["d"] * p["N"] / 2
            if (b["high"] < prox) if p["d"] == 1 else (b["low"] > prox):
                break
            px = max(b["open"], prox) if p["d"] == 1 else min(b["open"], prox)
            p["u"].append(px)
            p["stop"] = px - p["d"] * 2 * p["N"]
    if p:
        t = _ab(bars, p["i"], p["d"], p["u"][0], p["s0"], 2 * p["N"])
        out.append({**t, "r_atual": round(sum((bars[-1]["close"] - u) * p["d"] for u in p["u"]) / (2 * p["N"]), 2)})
    return out


def _por_estado(bars, custo, lado, mult):
    """Fica do lado que lado[i] manda (1, -1, 0), trocando na abertura seguinte. R = mult x ATR(20), sem stop."""
    a, out, p = atr(bars, 20), [], None
    for i in range(1, len(bars) - 1):
        if p and lado[i] != p[0]:
            d, k, px, R = p
            out.append(_t(bars, k, i + 1, d, px, px - d * R, bars[i + 1]["open"], R, custo)); p = None
        if p is None and lado[i] and lado[i] != lado[i - 1]:
            p = (lado[i], i + 1, bars[i + 1]["open"], mult * a[i])
    if p:
        out.append(_ab(bars, p[1], p[0], p[2], p[2] - p[0] * p[3], p[3]))
    return out


def seykota(bars, custo):
    """Médias exponenciais de 15 e 150: comprado ou fora. Sai só no cruzamento; 5 ATR serve de tamanho."""
    c = [b["close"] for b in bars]
    r, l = ema(c, 15), ema(c, 150)
    return _por_estado(bars, custo, [0 if i < 150 else int(r[i] > l[i]) for i in range(len(c))], 5)


def media200(bars, custo):
    """Paul Tudor Jones: do lado da média de 200 dias, sai quando fecha do outro lado."""
    m = _sma([b["close"] for b in bars], 200)
    return _por_estado(bars, custo, [0 if x is None else 1 if b["close"] > x else -1 for b, x in zip(bars, m)], 3)


def _adx(bars, n=14):
    out, tr, up, dn, dx, adx = [None] * len(bars), 0, 0, 0, [], None
    for i in range(1, len(bars)):
        b, p = bars[i], bars[i - 1]
        u, w = b["high"] - p["high"], p["low"] - b["low"]
        t = max(b["high"], p["close"]) - min(b["low"], p["close"])
        tr, up, dn = tr - tr / n + t, up - up / n + (u if u > w and u > 0 else 0), dn - dn / n + (w if w > u and w > 0 else 0)
        if i < n or not up + dn:
            continue
        x = 100 * abs(up - dn) / (up + dn)
        if adx is None:
            dx.append(x)
            adx = sum(dx) / n if len(dx) == n else None
        else:
            adx = (adx * (n - 1) + x) / n
        out[i] = (adx, 1 if up > dn else -1) if adx is not None else None
    return out


def _arrasta(bars, i, d, px, stop, custo, velas=3, parcial=None, maximo=60):
    """Sem alvo: stop segue o extremo das últimas `velas`. parcial = realiza metade no fechamento dessa vela."""
    R, st, feito = abs(px - stop), stop, None
    for k in range(i, min(len(bars), i + maximo)):
        b = bars[k]
        fim = None
        if _bate(b, st, d):
            fim = st if k == i else _pior(b, st, d)
        elif k == i + maximo - 1:
            fim = b["close"]
        if fim is not None:
            r = (fim - px) * d / R
            return _t(bars, i, k, d, px, stop, fim, R, custo, (r if feito is None else (r + feito) / 2) - custo / R)
        if parcial is not None and k - i == parcial:
            feito = (b["close"] - px) * d / R
        if k - i >= velas - 1:
            j = bars[k - velas + 1:k + 1]
            st = max(st, min(x["low"] for x in j)) if d == 1 else min(st, max(x["high"] for x in j))
    return _ab(bars, i, d, px, stop, R)


def holy_grail(bars, custo):
    """ADX(14) passou de 30 subindo; preço recua até a média de 20; entra ao romper a vela anterior; stop no fundo do recuo, que segue o preço."""
    e, x, out, livre, ok = ema([b["close"] for b in bars], 20), _adx(bars), [], 0, None
    for i in range(40, len(bars) - 1):
        if x[i] and x[i - 1] and x[i][0] > 30 and x[i][0] > x[i - 1][0]:
            ok = (i, x[i][1])
        if not ok or i - ok[0] > 10 or i < livre:
            continue
        d, b, n = ok[1], bars[i], bars[i + 1]
        if not (b["low"] <= e[i] if d == 1 else b["high"] >= e[i]):
            continue
        gat = b["high"] if d == 1 else b["low"]
        if (n["high"] > gat) if d == 1 else (n["low"] < gat):
            px = max(n["open"], gat) if d == 1 else min(n["open"], gat)
            j = bars[ok[0]:i + 1]
            stop = min(z["low"] for z in j[-5:]) if d == 1 else max(z["high"] for z in j[-5:])
            if (px - stop) * d <= 0:
                continue
            t = _arrasta(bars, i + 1, d, px, stop, custo)
            out.append(t)
            livre, ok = next((k for k in range(i + 1, len(bars)) if bars[k]["time"] == t["saida_t"]), len(bars)), None
    return out


def turtle_soup_mais_um(bars, custo):
    """Dia 1: nova mínima de 20 dias, a anterior há 3 dias ou mais, e FECHA nela ou abaixo. Dia 2: compra só se voltar a subir até a
    mínima antiga. Stop além do extremo do dia 1; metade sai no 4º dia, o resto segue o extremo de 2 dias. Venda no espelho."""
    out, livre = [], 0
    for i in range(21, len(bars) - 1):
        if i < livre:
            continue
        j, b, n = bars[i - 20:i], bars[i], bars[i + 1]
        for d in (1, -1):
            v = [z["low"] if d == 1 else -z["high"] for z in j]
            ant = min(v)
            onde = len(v) - 1 - v[::-1].index(ant)
            ext, fe = (b["low"], b["close"]) if d == 1 else (-b["high"], -b["close"])
            if not (ext < ant and fe <= ant and 20 - onde >= 4):
                continue
            nv = ant * d
            if (n["high"] >= nv) if d == 1 else (n["low"] <= nv):
                px = max(n["open"], nv) if d == 1 else min(n["open"], nv)
                t = _arrasta(bars, i + 1, d, px, ext * d, custo, 2, 3, 20)
                out.append(t)
                livre = next((k for k in range(i + 1, len(bars)) if bars[k]["time"] == t["saida_t"]), len(bars))
                break
    return out


def connors(bars, custo):
    """D1: acima da média de 200 e RSI(2) até 5, compra; sai quando fecha acima da média de 5. Sem stop (3 ATR é só a régua)."""
    c = [b["close"] for b in bars]
    m200, m5, a, out, p, g, q = _sma(c, 200), _sma(c, 5), atr(bars, 20), [], None, 0.0, 0.0
    for i in range(1, len(bars) - 1):
        dif = c[i] - c[i - 1]
        g, q = (g + max(dif, 0)) / 2, (q + max(-dif, 0)) / 2
        rsi = 100 * g / (g + q) if g + q else 50
        if m200[i] is None:
            continue
        if p:
            d, k, px, R = p
            if (c[i] - m5[i]) * d > 0:
                out.append(_t(bars, k, i + 1, d, px, px - d * R, bars[i + 1]["open"], R, custo)); p = None
            continue
        d = 1 if c[i] > m200[i] and rsi <= 5 else -1 if c[i] < m200[i] and rsi >= 95 else 0
        if d:
            p = (d, i + 1, bars[i + 1]["open"], 3 * a[i])
    if p:
        out.append(_ab(bars, p[1], p[0], p[2], p[2] - p[0] * p[3], p[3]))
    return out


def bollinger(bars, custo):
    """D1: bandas (20, 2) no aperto mais estreito de 125 dias, até 5 dias antes; fecha fora da banda, entra a favor. Sai ao fechar além da média."""
    c, L, out, livre = [b["close"] for b in bars], [], [], 0
    m = _sma(c, 20)
    sd = [0 if i < 19 else (sum((x - m[i]) ** 2 for x in c[i - 19:i + 1]) / 20) ** .5 for i in range(len(c))]
    L = [None if m[i] is None else sd[i] / m[i] for i in range(len(c))]
    ap = [i >= 145 and L[i] <= min(L[i - 124:i + 1]) for i in range(len(c))]
    sair = [0 if m[i] is None else 1 if c[i] > m[i] else -1 for i in range(len(c))]
    for i in range(146, len(bars) - 1):
        if i < livre or not any(ap[i - 5:i + 1]):
            continue
        d = 1 if c[i] > m[i] + 2 * sd[i] else -1 if c[i] < m[i] - 2 * sd[i] else 0
        px = bars[i + 1]["open"]
        if d and (px - m[i]) * d > 0:
            t = levar(bars, i + 1, d, px, m[i], None, custo, 200, sair)
            out.append(t)
            livre = next((k for k in range(i + 1, len(bars)) if bars[k]["time"] == t["saida_t"]), len(bars))
    return out


def dias_fx(bars):
    """Índices das velas de cada dia (UTC). O domingo conta junto da segunda."""
    dias, ch = [], None
    for i, b in enumerate(bars):
        g = datetime.fromtimestamp(b["time"], timezone.utc)
        k = g.toordinal() + (g.weekday() == 6) + 2 * (g.weekday() == 5)
        if k != ch:
            dias.append([]); ch = k
        dias[-1].append(i)
    return dias


def larry(bars, custo, duro=False):
    """Abertura do dia ± metade da amplitude de ontem. Stop na abertura do dia. Sai na primeira abertura diária com lucro, no máximo em 5 dias.
    duro: na vela de entrada, tocar o stop conta como stop mesmo sem saber o que veio antes (usado em M15, ao vivo)."""
    dias, out, livre = dias_fx(bars), [], 0
    for n in range(1, len(dias)):
        o, h = [bars[i] for i in dias[n - 1]], dias[n]
        if len(o) < 12 or h[0] < livre:
            continue
        rng, op = max(b["high"] for b in o) - min(b["low"] for b in o), bars[h[0]]["open"]
        for i in h:
            b = bars[i]
            sobe, cai = b["high"] >= op + rng / 2, b["low"] <= op - rng / 2
            if sobe and cai:
                break                       # não dá para saber qual veio antes
            if not (sobe or cai):
                continue
            d = 1 if sobe else -1
            px, R, t = op + d * rng / 2, rng / 2, None
            abre = {q[0] for q in dias[n + 1:n + 6]}
            ult = dias[n + 5][0] if n + 5 < len(dias) else None
            for k in range(i, len(bars)):
                x = bars[k]
                if k in abre and ((x["open"] - px) * d > 0 or k == ult):
                    t = _t(bars, i, k, d, px, op, x["open"], R, custo); break
                # na vela de entrada, o toque na abertura do dia pode ter vindo antes: só vale se fechou além
                if _bate(x, op, d) if k > i or duro else (x["close"] - op) * d <= 0:
                    t = _t(bars, i, k, d, px, op, op if k == i else _pior(x, op, d), R, custo); break
            out.append(t or _ab(bars, i, d, px, op, R))
            livre = k + 1
            break
    return out


# ---------------------------------------------------------------- Brooks
def contra_forte(bars):
    """+1/-1 quando há rompimento forte para cima/baixo: 1 vela grande, 2 médias ou 3 pequenas seguidas. Brooks sai da posição contrária."""
    out, corpo = [0] * len(bars), [b["close"] - b["open"] for b in bars]
    for i in range(21, len(bars)):
        med = sum(abs(x) for x in corpo[i - 20:i]) / 20 or 1e-9
        for d in (1, -1):
            b, f = bars[i], lambda k: corpo[k] * d
            firme = (b["close"] - b["low"] if d == 1 else b["high"] - b["close"]) >= .7 * (b["high"] - b["low"])
            if firme and (f(i) >= 2.5 * med or min(f(i), f(i - 1)) >= 1.3 * med or min(f(i), f(i - 1), f(i - 2)) >= .6 * med):
                out[i] = d
    return out


def _sinais_brooks(bars, acha, custo, mult=2.0, romper=True):
    """acha(i) -> (dir, stop) com a vela i fechada. Entra ao romper a vela i na seguinte (ou na abertura)."""
    out, livre, contra = [], 0, contra_forte(bars)
    for i in range(80, len(bars) - 1):
        if i < livre:
            continue
        s = acha(i)
        if not s:
            continue
        d, stop = s
        b, n = bars[i], bars[i + 1]
        gat = (b["high"] if d == 1 else b["low"]) if romper else n["open"]
        if romper and not (n["high"] > gat if d == 1 else n["low"] < gat):
            continue
        px = (max if d == 1 else min)(n["open"], gat)
        R = (px - stop) * d
        if R < 3 * custo:
            continue
        t = levar(bars, i + 1, d, px, stop, px + d * mult * R, custo, 100, contra if romper else None)
        out.append(t)
        livre = next((k for k in range(i + 1, len(bars)) if bars[k]["time"] == t["saida_t"]), len(bars))
    return out


def _firme(b, d):
    """Vela de sinal: corpo a favor e fecha no terço bom."""
    r = b["high"] - b["low"]
    return r > 0 and (b["close"] - b["open"]) * d > 0 and (b["close"] - b["low"] if d == 1 else b["high"] - b["close"]) >= .67 * r


def brooks_reversao(bars, custo):
    """Reversão principal: tendência longa, quebra dela, novo teste do extremo e vela de sinal. Stop além do extremo, alvo 2x."""
    e, a = ema([b["close"] for b in bars], 20), atr(bars, 14)

    def acha(i):
        for d in (1, -1):                    # d=1: compra no fundo
            if not _firme(bars[i], d):
                continue
            v = [(b["low"] if d == 1 else -b["high"]) for b in bars[i - 60:i - 4]]
            m = min(v); p = i - 60 + v.index(m)
            if p - 20 < 20:
                continue
            tend = sum((e[k] - bars[k]["close"]) * d > 0 for k in range(p - 20, p)) >= 16
            quebra = any((bars[k]["close"] - e[k]) * d > .5 * a[k] for k in range(p + 1, i - 1))
            agora = min((b["low"] if d == 1 else -b["high"]) for b in bars[i - 2:i + 1])
            if tend and quebra and abs(agora - m) <= .5 * a[i]:
                return d, min(m, agora) * d - d * .05 * a[i]
    return _sinais_brooks(bars, acha, custo)


def brooks_cunha(bars, custo):
    """Cunha: três empurrões, cada um andando menos que o anterior, e vela de sinal. Stop além do 3º, alvo 2x."""
    a = atr(bars, 14)

    def acha(i):
        for d in (1, -1):
            if not _firme(bars[i], d):
                continue
            v = [(b["low"] if d == 1 else -b["high"]) for b in bars[i - 60:i + 1]]
            piv = [k for k in range(3, len(v) - 1) if v[k] == min(v[k - 3:min(len(v), k + 4)])]
            if len(piv) < 3 or len(v) - 1 - piv[-1] > 3:
                continue
            x, y, z = (v[k] for k in piv[-3:])
            if x > y > z and y - z <= x - y:
                return d, z * d - d * .05 * a[i]
    return _sinais_brooks(bars, acha, custo)


def brooks_bandeira_final(bars, custo):
    """Bandeira final: tendência de 20 velas ou mais, pausa curta e apertada, rompe a favor e falha em até 5 velas. Entra contra, alvo 2x."""
    e, a = ema([b["close"] for b in bars], 20), atr(bars, 14)

    def acha(i):
        for d in (1, -1):                    # d = lado da entrada; a tendência é -d
            if not _firme(bars[i], d):
                continue
            for q in range(i - 1, i - 6, -1):       # q = vela do rompimento
                f = bars[q - 5:q]
                hi, lo = max(x["high"] for x in f), min(x["low"] for x in f)
                if hi - lo > 1.5 * a[q] or not (bars[q]["close"] < lo if d == 1 else bars[q]["close"] > hi):
                    continue
                if sum((e[k] - bars[k]["close"]) * d > 0 for k in range(q - 25, q - 5)) < 17:
                    continue
                if (bars[i]["close"] - (lo if d == 1 else hi)) * d > 0:
                    j = bars[q:i + 1]
                    return d, (min(x["low"] for x in j) if d == 1 else max(x["high"] for x in j)) - d * .05 * a[i]
    return _sinais_brooks(bars, acha, custo)


def brooks_climax(bars, custo):
    """Clímax tardio: depois de 20 velas de tendência, a maior vela de todas. Entra contra no fechamento, stop a uma vela de distância, alvo 1x."""
    e = ema([b["close"] for b in bars], 20)

    def acha(i):
        b = bars[i]
        c, d = b["close"] - b["open"], -1 if b["close"] > b["open"] else 1
        if abs(c) < 1.5 * max(abs(x["close"] - x["open"]) for x in bars[i - 20:i]):
            return None
        if sum((e[k] - bars[k]["close"]) * d > 0 for k in range(i - 20, i)) >= 17:
            return d, b["close"] - d * (b["high"] - b["low"])
    return _sinais_brooks(bars, acha, custo, 1.0, False)


# ---------------------------------------------------------------- estudos
NY = ZoneInfo("America/New_York")


def sessoes_eurusd(bars, custo):
    """Krohn e outros: euro cai na manhã europeia e sobe na tarde americana. Vende 2h e fecha 8h; compra 11h e fecha 17h (Nova York). H1.
    R = ATR de 24 velas x 5 (perto de um dia)."""
    a, out, p = atr(bars, 24), [], None
    for i, b in enumerate(bars):
        g = datetime.fromtimestamp(b["time"], NY)
        if p and (g.hour == (8 if p[0] == -1 else 17) or b["time"] - bars[p[1]]["time"] >= 7 * 3600):
            d, k, px, R = p
            out.append(_t(bars, k, i, d, px, px - d * R, b["open"], R, custo)); p = None
        if g.hour in (2, 11) and i > 30 and p is None:
            p = (-1 if g.hour == 2 else 1, i, b["open"], 5 * a[i - 1])
    if p:
        out.append(_ab(bars, p[1], p[0], p[2], p[2] - p[0] * p[3], p[3]))
    return out


def ouro24(bars, custo):
    """Comprado quando o fechamento do mês está acima do de 24 meses antes; senão, fora. Decide uma vez por mês."""
    mes = [datetime.fromtimestamp(b["time"], timezone.utc).strftime("%Y%m") for b in bars]
    fins, lado, at = [], [0] * len(bars), 0
    for i in range(len(bars)):
        if i + 1 < len(bars) and mes[i + 1] != mes[i]:
            fins.append(bars[i]["close"])
            at = int(len(fins) > 24 and fins[-1] > fins[-25])
        lado[i] = at
    return _por_estado(bars, custo, lado, 5)


# ---------------------------------------------------------------- quem mais ganhou (regras fixadas em 15/12/2026, antes do teste)
def donchian4s(bars, custo):
    """Richard Donchian, a regra das 4 semanas: compra acima da máxima de 20 dias, vira para venda abaixo da mínima. Sempre posicionado. R = 2 ATR."""
    a, out, p = atr(bars, 20), [], None
    for i in range(21, len(bars)):
        b = bars[i]
        hi, lo = max(x["high"] for x in bars[i - 20:i]), min(x["low"] for x in bars[i - 20:i])
        d = 1 if b["high"] > hi else -1 if b["low"] < lo else 0
        if not d or (p and p[0] == d):
            continue
        px = max(b["open"], hi) if d == 1 else min(b["open"], lo)
        if p:
            out.append(_t(bars, p[1], i, p[0], p[2], p[2] - p[0] * p[3], px, p[3], custo))
        p = (d, i, px, 2 * a[i - 1])
    if p:
        out.append(_ab(bars, p[1], p[0], p[2], p[2] - p[0] * p[3], p[3]))
    return out


def clenow(bars, custo):
    """Tendência como os fundos a seguem (núcleo descrito por Andreas Clenow): média de 50 do lado certo da de 100, fechamento no
    extremo de 50 dias, saída quando devolve 3 ATR do melhor fechamento."""
    c = [b["close"] for b in bars]
    r, l, a, out, p = ema(c, 50), ema(c, 100), atr(bars, 20), [], None
    for i in range(120, len(bars) - 1):
        if p:
            d, k, px, R, pico = p
            pico = max(pico, c[i] * d)
            p = (d, k, px, R, pico)
            if c[i] * d < pico - 3 * a[i]:
                out.append(_t(bars, k, i + 1, d, px, px - d * R, bars[i + 1]["open"], R, custo)); p = None
            continue
        j = c[i - 49:i + 1]
        d = 1 if r[i] > l[i] and c[i] == max(j) else -1 if r[i] < l[i] and c[i] == min(j) else 0
        if d:
            p = (d, i + 1, bars[i + 1]["open"], 3 * a[i], c[i] * d)
    if p:
        out.append(_ab(bars, p[1], p[0], p[2], p[2] - p[0] * p[3], p[3]))
    return out


def unger(bars, custo, duro=False):
    """Andrea Unger: depois de um dia indeciso (corpo até metade da amplitude), entra no rompimento da máxima ou mínima de ontem e sai no
    fim do dia. O stop dele é em dinheiro; aqui, metade da amplitude de ontem."""
    dias, out = dias_fx(bars), []
    for n in range(1, len(dias)):
        o, h = [bars[i] for i in dias[n - 1]], dias[n]
        if len(o) < 12 or len(h) < 2:
            continue
        hi, lo = max(b["high"] for b in o), min(b["low"] for b in o)
        if hi <= lo or abs(o[-1]["close"] - o[0]["open"]) > .5 * (hi - lo):
            continue
        for i in h if n == len(dias) - 1 else h[:-1]:        # ao vivo, a vela em formação também vale
            b = bars[i]
            if b["high"] > hi and b["low"] < lo:
                break
            d = 1 if b["high"] > hi else -1 if b["low"] < lo else 0
            if not d:
                continue
            px, R, t = max(b["open"], hi) if d == 1 else min(b["open"], lo), (hi - lo) / 2, None
            st = px - d * R
            for k in range(i, h[-1] + 1):
                x = bars[k]
                if _bate(x, st, d) if k > i or duro else (x["close"] - st) * d <= 0:
                    t = _t(bars, i, k, d, px, st, st if k == i else _pior(x, st, d), R, custo); break
            if t is None:
                if n == len(dias) - 1:
                    t = _ab(bars, i, d, px, st, R)
                else:
                    t = _t(bars, i, dias[n + 1][0], d, px, st, bars[dias[n + 1][0]]["open"], R, custo)
            out.append(t)
            break
    return out
