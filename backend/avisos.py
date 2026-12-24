"""Aviso no celular, pelo Telegram, quando há posição aberta sem stop. Só avisa: não mexe em ordem.

A chave do bot fica em dados/telegram.json, só neste PC. Nunca sai em resposta, erro ou cópia.
"""
from __future__ import annotations

import json
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from . import guarda

PATH = guarda.DADOS / "telegram.json"
API = "https://api.telegram.org"
ESPERA, REPETE, MAXIMO = 30, 300, 6      # s sem stop até avisar; s entre avisos; avisos por posição
_lock = threading.Lock()
_vistos: dict[int, dict] = {}


class Falha(Exception):
    """Erro já em linguagem simples, sem a chave."""


def _chama(token: str, metodo: str, **dados):
    req = urllib.request.Request(f"{API}/bot{token}/{metodo}", urllib.parse.urlencode(dados).encode() if dados else None)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read())["result"]
    except urllib.error.HTTPError as e:
        cod = e.code
    except (OSError, ValueError, KeyError):
        cod = 0
    raise Falha({401: "O Telegram não reconheceu essa chave. Copie de novo do BotFather.", 404: "O Telegram não reconheceu essa chave. Copie de novo do BotFather.",
                 403: "O bot foi bloqueado no seu Telegram. Desbloqueie e tente de novo.", 409: "Esse bot já está em uso por outro programa. Crie um só para o ForexVybe."}
                .get(cod, "Não consegui falar com o Telegram. Confira a internet e tente de novo."))


def _cfg() -> dict:
    return guarda.ler(PATH, {})


def estado() -> dict:
    c = _cfg()
    return {"ligado": bool(c.get("token") and c.get("chat")), "nome": c.get("nome"), "bot": c.get("bot")}


def conectar(token: str) -> dict:
    token = token.strip()
    if not re.fullmatch(r"\d{5,15}:[A-Za-z0-9_-]{30,60}", token):
        raise Falha("Essa chave não parece completa. Ela tem números, dois-pontos e um código longo.")
    bot = _chama(token, "getMe").get("username", "")
    chats = [m["message"]["chat"] for m in _chama(token, "getUpdates") if m.get("message", {}).get("chat", {}).get("type") == "private"]
    if not chats:
        raise Falha(f"Chave certa. Agora abra @{bot} no Telegram, mande um oi e clique em Conectar de novo.")
    c = chats[-1]
    nome = " ".join(x for x in (c.get("first_name"), c.get("last_name")) if x) or c.get("username") or "sem nome"
    _chama(token, "sendMessage", chat_id=c["id"], text="ForexVybe conectado. Vou avisar aqui quando houver posição aberta sem stop.")
    guarda.gravar(PATH, json.dumps({"token": token, "chat": c["id"], "nome": nome, "bot": bot}, ensure_ascii=False))
    return estado()


def enviar(texto: str) -> None:
    c = _cfg()
    if not (c.get("token") and c.get("chat")):
        raise Falha("O Telegram ainda não está conectado.")
    _chama(c["token"], "sendMessage", chat_id=c["chat"], text=texto)


def desligar() -> dict:
    PATH.unlink(missing_ok=True)
    return estado()


def _num(v: float) -> str:
    return f"{v:.2f}".replace(".", ",")


def vigiar(posicoes: list[dict], moeda: str, agora: float | None = None) -> str | None:
    """Chamado a cada poucos segundos. Devolve o texto enviado, ou None."""
    if not estado()["ligado"]:
        _vistos.clear()
        return None
    agora = time.time() if agora is None else agora
    with _lock:
        por_id = {p["ticket"]: p for p in posicoes}
        postos = [p for t, p in por_id.items() if p["sl"] and _vistos.get(t, {}).get("n")]
        for t in [t for t in _vistos if t not in por_id or por_id[t]["sl"]]:
            del _vistos[t]
        vencidas = []
        for t, p in por_id.items():
            if p["sl"]:
                continue
            v = _vistos.setdefault(t, {"desde": agora, "ultimo": 0.0, "n": 0})
            if agora - v["desde"] >= ESPERA and v["n"] < MAXIMO and agora - v["ultimo"] >= REPETE:
                vencidas.append((p, v))
        linhas = []
        if vencidas:
            linhas.append("Posição sem stop:" if len(vencidas) == 1 else f"{len(vencidas)} posições sem stop:")
            linhas += [f"{p['tipo'].capitalize()} {p['symbol']} {_num(p['volume'])} lote, agora em {_num(p['lucro'])} {moeda}" for p, _ in vencidas]
            linhas.append("Para colocar o stop, abra o MT5.")
        linhas += [f"Stop colocado em {p['symbol']}: {p['sl']:g}" for p in postos]
        if not linhas:
            return None
        texto = "\n".join(linhas)
        try:
            enviar(texto)
        except Falha as e:
            for _, v in vencidas:
                v["ultimo"] = agora - REPETE + 30       # tenta de novo em 30 s
            print("[avisos]", e)
            return None
        for _, v in vencidas:
            v["ultimo"], v["n"] = agora, v["n"] + 1
        return texto
