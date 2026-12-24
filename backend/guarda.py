"""Guarda dos dados: grava sem risco de arquivo pela metade e faz uma cópia por dia em dados/copias."""
from __future__ import annotations

import io
import json
import os
import shutil
import threading
import time
import zipfile
from datetime import datetime
from pathlib import Path

DADOS = Path(__file__).resolve().parent.parent / "dados"
MANTER = 30                                                    # dias de cópia
FORA = {"calendario_cache.json", "chave_acesso.txt", "telegram.json"}   # refeito sozinho / segredos
_lock = threading.RLock()


def _insiste(fn):
    """No Windows, antivírus e indexador seguram o arquivo por instantes."""
    for i in range(6):
        try:
            return fn()
        except PermissionError:
            if i == 5:
                raise
            time.sleep(0.05 * (i + 1))


def gravar(path: Path, texto: str) -> None:
    """Escreve ao lado e troca de uma vez: se o PC desligar no meio, o arquivo antigo continua inteiro."""
    with _lock:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        with tmp.open("w", encoding="utf-8") as f:
            f.write(texto)
            f.flush()
            os.fsync(f.fileno())
        _insiste(lambda: os.replace(tmp, path))


def ler(path: Path, padrao):
    """Lê um JSON. Estragado: guarda o ruim ao lado e recupera da cópia mais nova que estiver boa."""
    with _lock:
        try:
            return json.loads(_insiste(lambda: path.read_text("utf-8")))
        except FileNotFoundError:
            return padrao
        except ValueError:
            pass
        shutil.copy2(path, path.with_name(f"{path.name}.{datetime.now():%Y%m%d-%H%M%S}.ruim"))
        try:
            nome = path.relative_to(DADOS).as_posix()
        except ValueError:
            nome = None
        for z in reversed(lista()) if nome else []:
            try:
                with zipfile.ZipFile(z) as arq:
                    texto = arq.read(nome).decode("utf-8")
                valor = json.loads(texto)
            except (KeyError, ValueError, OSError, zipfile.BadZipFile):
                continue
            gravar(path, texto)
            print(f"[guarda] {nome} estava estragado: recuperado da cópia {z.name}")
            return valor
        gravar(path, json.dumps(padrao))
        print(f"[guarda] {path.name} estava estragado e não havia cópia: começou vazio (o ruim ficou guardado)")
        return padrao


def lista() -> list[Path]:
    return sorted((DADOS / "copias").glob("????-??-??.zip"))


def _zip() -> bytes:
    buf = io.BytesIO()
    with _lock, zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted([*DADOS.glob("*.json*"), *DADOS.glob("desenhos/*.json"), *DADOS.glob("operadores/*.json")]):
            if p.name in FORA or p.name == "curriculo.json" or p.suffix not in (".json", ".jsonl"):
                continue
            dados = _insiste(p.read_bytes)
            if p.suffix == ".json":
                try:
                    json.loads(dados)
                except ValueError:
                    continue                                   # arquivo ruim não entra na cópia
            z.writestr(p.relative_to(DADOS).as_posix(), dados)
    return buf.getvalue()


def copiar() -> Path:
    """Atualiza a cópia de hoje e apaga só as cópias diárias além de MANTER."""
    pasta = DADOS / "copias"
    pasta.mkdir(parents=True, exist_ok=True)
    alvo, tmp = pasta / f"{datetime.now():%Y-%m-%d}.zip", pasta / "nova.tmp"
    tmp.write_bytes(_zip())
    _insiste(lambda: os.replace(tmp, alvo))
    for velho in lista()[:-MANTER]:
        velho.unlink(missing_ok=True)
    return alvo


def estado() -> dict:
    l = lista()
    return {"dias": len(l), "ultima": int(l[-1].stat().st_mtime) if l else None, "pasta": str(DADOS / "copias")}
