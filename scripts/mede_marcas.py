"""Mede as letras do gráfico: H1/L1, H2/L2 e a setinha de rompimento. O resultado aparece no quadro que abre ao passar o mouse.

Regra fixada antes de rodar: entra na abertura seguinte à barra em que a marca já dava para ver; stop no extremo da barra
marcada (no rompimento, da 1ª das 3 barras) + 0,1 ATR; alvo igual ao risco; no máximo 100 barras; uma posição por vez.
Stop menor que 0,3 ATR: sem trade. Barra que toca os dois conta como stop. É medida de leitura, não seleção de estratégia.

Uso: .venv\\Scripts\\python.exe -X utf8 -m scripts.mede_marcas
"""
import json
from pathlib import Path

from backend import app as A
from backend import brooks as B
from scripts.pesquisa_padroes import so_do_tempo
from scripts.pesquisa_toque import N, PARES, sair


def marcas(bars):
    """[(tipo, barra em que já se vê, direção, preço do extremo)], com as mesmas funções do gráfico."""
    e, a = B.ema([b["close"] for b in bars], 20), B.atr(bars)
    feats = [B.bar_features(b, bars[i - 1] if i else None) for i, b in enumerate(bars)]
    estados, dirs = B.market_state(bars, e, a, feats)
    out = []
    for i, l in enumerate(B.leg_counts(bars, B.always_in(estados, dirs))):
        if l["rotulo"] and l["rotulo"][1:] in ("1", "2"):
            d = 1 if l["rotulo"][0] == "H" else -1
            out.append(("h" + l["rotulo"][1], i, d, bars[i]["low" if d == 1 else "high"]))
        if i > 2 and estados[i] == "spike" and estados[i - 1] != "spike":
            out.append(("romp", i, dirs[i], bars[i - 2]["low" if dirs[i] == 1 else "high"]))
    return out, a


def main():
    assert type(A.feed).__name__ == "MT5Feed", "precisa do MT5 aberto"
    res = {}
    for tf in ("M5", "M15", "H1", "H4", "D1"):
        rs = {}
        for par in PARES:
            bars = so_do_tempo(A.feed.candles(par, tf, N)[:-1], A.TF_SECONDS[tf])
            custo, (ms, at), livre = A.feed.cost(par, bars), marcas(bars), {}
            for tipo, j, d, ext in ms:
                if j < 200 or j + 1 >= len(bars) or j + 1 <= livre.get(tipo, 0):
                    continue
                ent, stop = bars[j + 1]["open"], ext - d * 0.1 * at[j]
                R = (ent - stop) * d
                if R < 0.3 * at[j]:
                    continue
                s = sair(bars, j + 1, d, ent, stop, ent + d * R, True)
                if s:
                    livre[tipo] = s[0]
                    rs.setdefault(tipo, []).append((s[1], s[1] - custo / R))
        res[tf] = {t: {"exp": round(sum(x[1] for x in v) / len(v), 3), "n": len(v), "acerto": round(sum(x[0] > 0 for x in v) / len(v), 3)} for t, v in rs.items()}
        print(tf, res[tf])
    (Path(__file__).resolve().parent.parent / "backend" / "marcas_medidas.json").write_text(json.dumps(res, indent=1), "utf-8")


if __name__ == "__main__":
    main()
