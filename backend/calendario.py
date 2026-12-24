"""Calendário econômico da semana (fonte pública: feed JSON do ForexFactory / faireconomy).

Só LÊ um arquivo público; nenhum dado do usuário é enviado. Cache de 1 hora em disco.
Se a fonte falhar, devolve o último cache (ou lista vazia) e a interface avisa.
"""
from __future__ import annotations

import json
import time
import urllib.request
from datetime import datetime
from pathlib import Path

URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
CACHE = Path(__file__).resolve().parent.parent / "dados" / "calendario_cache.json"
IMPACTO = {"High": 3, "Medium": 2, "Low": 1, "Holiday": 0}


def _baixar() -> list[dict]:
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (compatible; agente-local)"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode("utf-8"))


def eventos(max_idade_s: int = 3600) -> dict:
    cache = None
    try:
        cache = json.loads(CACHE.read_text("utf-8"))
    except (OSError, ValueError):
        pass
    erro = None
    if not cache or time.time() - cache.get("baixado", 0) > max_idade_s:
        try:
            brutos = _baixar()
            cache = {"baixado": int(time.time()), "eventos": brutos}
            CACHE.write_text(json.dumps(cache), "utf-8")
        except Exception as e:   # sem internet / fonte fora do ar
            erro = f"fonte indisponível: {e.__class__.__name__}"
    out = []
    for ev in (cache or {}).get("eventos", []):
        try:
            ts = int(datetime.fromisoformat(ev["date"]).timestamp())
        except (KeyError, ValueError):
            continue
        out.append({"time": ts, "moeda": ev.get("country", ""), "titulo": ev.get("title", ""),
                    "impacto": IMPACTO.get(ev.get("impact", ""), 0),
                    "previsao": ev.get("forecast", ""), "anterior": ev.get("previous", "")})
    out.sort(key=lambda e: e["time"])
    return {"eventos": out, "baixado": (cache or {}).get("baixado"), "erro": erro}
