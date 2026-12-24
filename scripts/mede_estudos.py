"""Mede Smart Money, ondas de Elliott e divergência do IFR: o resultado aparece no quadro que abre ao passar o mouse.

As contas são as do gráfico (frontend/estudos.js), rodadas no Node; aqui só saem as barras e os custos do MT5.
A regra está em mede_estudos.mjs e foi fixada antes de rodar.

Uso: .venv\\Scripts\\python.exe -X utf8 -m scripts.mede_estudos   (precisa do MT5 aberto e do Node instalado)
"""
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from backend import app as A
from scripts.pesquisa_padroes import so_do_tempo
from scripts.pesquisa_toque import N, PARES

RAIZ = Path(__file__).resolve().parent.parent


def main():
    assert type(A.feed).__name__ == "MT5Feed", "precisa do MT5 aberto"
    dados = {}
    for tf in ("M5", "M15", "H1", "H4", "D1"):
        for par in PARES:
            bars = so_do_tempo(A.feed.candles(par, tf, N)[:-1], A.TF_SECONDS[tf])
            dados.setdefault(tf, {})[par] = {"custo": A.feed.cost(par, bars), "barras": [[b[k] for k in ("time", "open", "high", "low", "close")] + [b.get("volume", 0)] for b in bars]}
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        for f in ("contas.js", "estudos.js"):      # o Node só trata como módulo com este package.json ao lado
            shutil.copy(RAIZ / "frontend" / f, t / f)
        (t / "package.json").write_text('{"type":"module"}', "utf-8")
        (t / "dados.json").write_text(json.dumps(dados), "utf-8")
        subprocess.run(["node", "--max-old-space-size=4096", str(RAIZ / "scripts" / "mede_estudos.mjs"), str(t / "dados.json"), str(RAIZ / "backend" / "estudos_medidos.json"), str(t / "contas.js"), str(t / "estudos.js")], check=True)


if __name__ == "__main__":
    main()
