"""Servidor do ForexVybe: API de cotações + interface gráfica.

Rodar:  .venv\\Scripts\\python.exe -m uvicorn backend.app:app --port 8710
Abrir:  http://127.0.0.1:8710

A única rota que envia ordens é /api/operar: um clique do operador, neste PC, com a boleta ligada.
"""
from __future__ import annotations

import asyncio
import json
import time
import re
from dataclasses import asdict
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import avisos, brooks, camadas, gestao, guarda, revisao, treino
from .feed import TF_SECONDS, DemoFeed, make_feed

ROOT = Path(__file__).resolve().parent.parent
FRONT = ROOT / "frontend"
DRAW_DIR = ROOT / "dados" / "desenhos"
DRAW_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="ForexVybe")
feed = make_feed()

# ---------------- acesso pela rede (MacBook): exige chave; o próprio PC (127.0.0.1) é livre
TOKEN_PATH = ROOT / "dados" / "chave_acesso.txt"
if not TOKEN_PATH.exists():
    import secrets
    TOKEN_PATH.write_text(secrets.token_urlsafe(16), "utf-8")
TOKEN = TOKEN_PATH.read_text("utf-8").strip()
LOCAL = {"127.0.0.1", "::1", "localhost"}


@app.middleware("http")
async def sem_cache(request, call_next):
    """A interface muda muito durante o desenvolvimento: o navegador sempre busca a versão nova."""
    resp = await call_next(request)
    if not request.url.path.startswith("/api") and not request.url.path.startswith("/vendor"):
        resp.headers["Cache-Control"] = "no-cache, must-revalidate"
    return resp


@app.middleware("http")
async def chave_de_acesso(request, call_next):
    from fastapi.responses import PlainTextResponse, RedirectResponse
    host = request.client.host if request.client else ""
    if host in LOCAL or request.cookies.get("brooks") == TOKEN:
        return await call_next(request)
    if request.query_params.get("chave") == TOKEN:
        resp = RedirectResponse("/")
        resp.set_cookie("brooks", TOKEN, max_age=365 * 86400, httponly=True, samesite="strict")
        return resp
    return PlainTextResponse("ForexVybe: acesso negado. Use o link com ?chave= mostrado no PC.", 403)


def _ws_autorizado(ws: WebSocket) -> bool:
    host = ws.client.host if ws.client else ""
    return host in LOCAL or ws.cookies.get("brooks") == TOKEN


def _check(symbol: str, tf: str | None = None) -> None:
    if not re.fullmatch(r"[A-Za-z0-9._#\-]{2,30}", symbol):
        raise HTTPException(400, "símbolo inválido")
    if tf is not None and tf not in TF_SECONDS:
        raise HTTPException(400, "timeframe inválido")


async def _io(fn, *a):
    if isinstance(feed, DemoFeed):
        return fn(*a)
    return await asyncio.to_thread(fn, *a)


@app.get("/api/status")
async def status():
    return asdict(await _io(feed.status))


@app.post("/api/reconectar")
async def reconectar():
    """Tenta (re)conectar ao MT5, ex: depois que o usuário abriu o terminal."""
    global feed
    # roda fora do event loop: initialize() do MT5 pode demorar
    feed = await asyncio.to_thread(make_feed)
    return asdict(await _io(feed.status))


@app.get("/api/symbols")
async def symbols():
    return await _io(feed.symbols)


# tempo gráfico de contexto (a camada maior manda) — ver playbook seção 1
CTX_TF = {"M1": "M15", "M5": "H1", "M15": "H4", "M30": "H4", "H1": "H4", "H4": "D1", "D1": "W1"}
SINAIS_LOG = ROOT / "dados" / "sinais.jsonl"
_logados: set[str] = set()
if SINAIS_LOG.exists():
    for linha in SINAIS_LOG.read_text("utf-8").splitlines():
        try:
            s = json.loads(linha)
            _logados.add(f'{s["symbol"]}|{s["tf"]}|{s["time"]}|{s["setup"]}')
        except (ValueError, KeyError):
            pass


def _velas(symbol: str, tf: str, count: int, parcial: bool, grafico: bool = False) -> tuple[list[dict], bool]:
    """(velas, completo?). parcial=True: num par novo devolve logo o recente e o MT5 baixa o resto em segundo plano."""
    if parcial and hasattr(feed, "parcial"):
        return feed.parcial(symbol, tf, count, grafico)
    return feed.candles(symbol, tf, count), True


def _ctx(symbol: str, tf: str, n_bars: int, parcial: bool = False):
    ctf = CTX_TF.get(tf)
    if not ctf:
        return None, None, True
    n_ctx = min(20000, n_bars * TF_SECONDS[tf] // TF_SECONDS[ctf] + 150)
    if parcial and ctf == "W1":
        n_ctx = min(n_ctx, 200)        # 4 anos de semanas: mais que isso só faria o MT5 baixar por minutos
    cbars, completo = _velas(symbol, ctf, n_ctx, parcial)
    return ctf, brooks.ctx_always_in(cbars, TF_SECONDS[ctf]), completo


def _series_toque(symbol: str, tf: str, bars: list[dict]):
    """Barras do gráfico + H1, H4 e D1 quando forem tempos maiores que o do gráfico. Devolve (séries, histórico completo?)."""
    series, completo = [(tf, bars)], True
    for t in ("H1", "H4", "D1"):
        if TF_SECONDS[t] > TF_SECONDS[tf]:
            if t == "D1" and hasattr(feed, "diario_parcial") and not hasattr(feed, "parcial"):
                b, ok = feed.diario_parcial(symbol, 1201)
            else:
                b, ok = _velas(symbol, t, 1201, True)
            completo = completo and ok
            series.append((t, b))
    return [(t, b, brooks.atr(b)) for t, b in series if len(b) > 60], completo


def _analisar(symbol: str, tf: str, count: int, detalhe: bool):
    cofre = getattr(getattr(feed, "mt5", None), "cofre", None)
    if detalhe and cofre:
        with cofre.frente():
            return _monta(symbol, tf, count, detalhe)
    return _monta(symbol, tf, count, detalhe)


def _monta(symbol: str, tf: str, count: int, detalhe: bool):
    bars, completo0 = _velas(symbol, tf, count, detalhe, True)
    if not bars:
        return None
    ctf, ctx, ok = _ctx(symbol, tf, len(bars), detalhe)
    completo0 = completo0 and ok
    custo = feed.cost(symbol, bars)
    digits = feed.digits(symbol)
    res = brooks.analyze(bars, TF_SECONDS[tf], digits, custo, ctx, detalhe)
    res["resumo"]["tf_ctx"] = ctf
    if detalhe:
        # zonas do tempo do gráfico (2 por lado) + do tempo maior (2 por lado, mais relevantes)
        zonas = [{**z, "tf": tf} for z in brooks.zonas_sr(bars, brooks.atr(bars), max_por_lado=2)]
        cb = []
        if ctf:
            cb = _velas(symbol, ctf, 400, True)[0]
            if len(cb) > 60:
                zonas += [{**z, "tf": ctf, "maior": True} for z in brooks.zonas_sr(cb, brooks.atr(cb), janela=300, max_por_lado=2)
                          if not z.get("extremo")]
        res["zonas"] = zonas
        # camadas extras: sessões, Fibonacci, FVG (gráfico + tempo maior), liquidez, cenários
        a_ref = res["resumo"]["atr"] or 0
        zz = res["estrutura"]["zigzag"]
        fib = camadas.fibonacci(zz, a_ref)
        fv = camadas.fvg(bars, tf)
        if ctf and len(cb) > 60:
            fv += [{**z, "maior": True} for z in camadas.fvg(cb, ctf, janela=150, max_por_lado=2)]
        series, completo = _series_toque(symbol, tf, bars)
        res["incompleto"] = not (completo and completo0)       # par novo: o MT5 ainda baixa o histórico diário
        res["camadas"] = {
            "sessoes": camadas.sessoes(bars, TF_SECONDS[tf]),
            "fib": fib, "fvg": fv,
            "liquidez": camadas.liquidez(bars, zz, a_ref),
            "toque": camadas.toque_multi(series),
            "cenarios": camadas.cenarios(bars[-1]["close"], zonas, fib, a_ref, digits),
        }
        from . import calendario, contexto, padroes
        res["padroes"] = padroes.para_grafico(bars, brooks.atr(bars), tf)
        agora = time.time()
        # só o cache: quem baixa o calendário é /api/calendario, para a análise nunca esperar a internet
        ms = contexto.marcos(symbol, calendario.eventos(max_idade_s=10**9)["eventos"], agora)
        res["marcos"] = ms
        res["movimentos"] = contexto.movimentos(bars, TF_SECONDS[tf], ms, agora)
    if detalhe and tf not in ("D1", "W1"):
        d1 = feed.candles(symbol, "D1", 3)
        if len(d1) >= 2:   # níveis clássicos do dia (dia do servidor da corretora)
            res["niveis"] = [
                {"nome": "máx. de ontem", "preco": d1[-2]["high"]},
                {"nome": "mín. de ontem", "preco": d1[-2]["low"]},
                {"nome": "abertura do dia", "preco": d1[-1]["open"]},
            ]
    return bars, digits, res


def _registrar(symbol: str, tf: str, bars: list[dict], sinais: list[dict]) -> None:
    """Diário de sinais: grava (uma vez) cada sinal nascido na última barra fechada."""
    if len(bars) < 2:
        return
    ult = bars[-2]["time"]
    novos = []
    for s in sinais:
        chave = f'{symbol}|{tf}|{s["time"]}|{s["setup"]}'
        if s["time"] == ult and chave not in _logados:
            _logados.add(chave)
            novos.append(json.dumps({"symbol": symbol, "tf": tf, **{k: v for k, v in s.items() if k != "resultado"}},
                                    ensure_ascii=False))
    if novos:
        with SINAIS_LOG.open("a", encoding="utf-8") as f:
            f.write("\n".join(novos) + "\n")


@app.get("/api/candles")
async def candles(symbol: str, tf: str = "M5", count: int = Query(1500, ge=50, le=20000)):
    _check(symbol, tf)
    r = await _io(_analisar, symbol, tf, count, True)
    if not r:
        raise HTTPException(404, f"sem dados para {symbol} {tf}")
    bars, digits, res = r
    if not res.get("incompleto"):      # com histórico pela metade o sinal pode mudar: não entra no diário
        _registrar(symbol, tf, bars, res["sinais"])
    return {"symbol": symbol, "tf": tf, "digits": digits, "bars": bars, **res}


_stats_cache: dict[tuple, dict] = {}


@app.get("/api/brooks/stats")
async def brooks_stats(symbol: str, tf: str = "M5", count: int = Query(20000, ge=500, le=100000)):
    """Backtest dos setups num histórico longo (com custos e contexto do tempo maior)."""
    _check(symbol, tf)

    def run():
        r = _analisar(symbol, tf, count, False)
        if not r:
            return None
        bars, _, res = r
        dias = (bars[-1]["time"] - bars[0]["time"]) / 86400
        return {"symbol": symbol, "tf": tf, "barras": len(bars), "dias": round(dias, 1),
                "de": bars[0]["time"], "ate": bars[-1]["time"],
                "custo": res["resumo"]["custo"], "tf_ctx": res["resumo"]["tf_ctx"], "stats": res["stats"]}

    key = (symbol, tf, count)
    hit = _stats_cache.get(key)
    if hit and hit["_t"] > asyncio.get_running_loop().time() - 1800:
        return hit["v"]
    v = await _io(run)
    if v is None:
        raise HTTPException(404, f"sem dados para {symbol} {tf}")
    _stats_cache[key] = {"_t": asyncio.get_running_loop().time(), "v": v}
    return v


@app.get("/api/quotes")
async def quotes(symbols: str):
    out = []
    for s in symbols.split(",")[:30]:
        _check(s)
        q = await _io(feed.quote, s)
        if q:
            out.append(q)
    return out


# ---------------- torneio de operadores virtuais (atualiza sozinho a cada minuto)
from . import operadores as OP


async def _loop_operadores():
    while True:
        try:
            if not isinstance(feed, DemoFeed):
                await asyncio.to_thread(OP.atualizar_todos, feed)
        except Exception as e:  # nunca derruba o servidor
            print("[operadores] erro no ciclo:", e)
        await asyncio.sleep(60)


@app.on_event("startup")
async def _inicia_operadores():
    asyncio.create_task(_loop_operadores())
    asyncio.create_task(_loop_copia())
    asyncio.create_task(_loop_avisos())
    asyncio.create_task(_loop_conexao())
    asyncio.create_task(_loop_velas())


async def _loop_velas():
    """Um minuto depois de ligar, começa a deixar as outras paridades prontas (só o que ainda não está guardado)."""
    while True:
        await asyncio.sleep(60)
        try:
            if hasattr(feed, "aquecer"):
                await asyncio.to_thread(feed.aquecer)
                await asyncio.sleep(3600)
        except Exception as e:
            print("[velas] erro:", type(e).__name__)


async def _loop_avisos():
    """Posição sem stop: avisa no Telegram mesmo com a página fechada (este servidor precisa estar ligado)."""
    while True:
        try:
            if not isinstance(feed, DemoFeed):
                pos = await asyncio.to_thread(feed.positions)
                moeda = ((await asyncio.to_thread(feed.account)) or {}).get("moeda", "") if pos else ""
                await asyncio.to_thread(avisos.vigiar, pos, moeda)
        except Exception as e:
            print("[avisos] erro no ciclo:", type(e).__name__)
        await asyncio.sleep(5)


def _mt5_aberto() -> bool:
    import subprocess, sys
    if sys.platform != "win32":   # Mac: fala com o MT5 pela ponte
        from . import ponte
        return ponte.viva()
    r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq terminal64.exe", "/NH"], capture_output=True, text=True, errors="replace",
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return "terminal64.exe" in r.stdout.lower()


async def _loop_conexao():
    """Reconecta sozinho quando o MT5 abre depois do servidor. Nunca abre o MT5: se você fechou, fica fechado."""
    global feed
    while True:
        await asyncio.sleep(20)
        try:
            ruim = isinstance(feed, DemoFeed) or not (await asyncio.to_thread(feed.status)).conectado
            if ruim and await asyncio.to_thread(_mt5_aberto):
                novo = await asyncio.to_thread(make_feed)
                if not isinstance(novo, DemoFeed):
                    feed = novo
        except Exception as e:
            print("[conexao] erro no ciclo:", type(e).__name__)


@app.get("/api/avisos")
async def avisos_estado():
    return await _io(avisos.estado)


async def _aviso(fn, *a):
    try:
        return await asyncio.to_thread(fn, *a)
    except avisos.Falha as e:
        raise HTTPException(400, str(e))


@app.post("/api/avisos/conectar")
async def avisos_conectar(d: dict = Body(...)):
    return await _aviso(avisos.conectar, str(d.get("token", "")))


@app.post("/api/avisos/testar")
async def avisos_testar():
    await _aviso(avisos.enviar, "Teste do ForexVybe: os avisos estão chegando.")
    return {"ok": True}


@app.delete("/api/avisos")
async def avisos_desligar():
    return await _io(avisos.desligar)


async def _loop_copia():
    """Refaz a cópia de hoje a cada hora; as dos outros dias ficam como estavam."""
    while True:
        try:
            await asyncio.to_thread(guarda.copiar)
        except Exception as e:
            print("[guarda] a cópia falhou:", e)
        await asyncio.sleep(3600)


@app.get("/api/copia")
async def copia_estado():
    return await _io(guarda.estado)


@app.get("/api/copia/baixar")
async def copia_baixar():
    p = await _io(guarda.copiar)
    return FileResponse(p, media_type="application/zip", filename=f"forexlin-{p.name}")


# resultado do teste longo de cada robô, gravado por scripts/analise_robos.py
try:
    ROBOS_LONGO = json.loads((Path(__file__).parent / "robos_longo.json").read_text("utf8"))
except (OSError, ValueError):
    ROBOS_LONGO = {}


@app.get("/api/ranking")
def ranking():
    """Tudo o que foi testado, do melhor ao pior (scripts/testa_fieis.py)."""
    try:
        return json.loads((Path(__file__).parent / "ranking_testes.json").read_text("utf8"))
    except (OSError, ValueError):
        return []


def _perfil(p):
    if p not in OP.PERFIS:
        raise HTTPException(400, "perfil não existe")


@app.get("/api/operadores")
async def listar_operadores(perfil: str = OP.PADRAO):
    _perfil(perfil)
    def run():
        out = []
        for op in OP.OPERADORES:
            if OP._cv_cache.get(op["id"], {}).get("v") != OP.CV_VERSAO and not isinstance(feed, DemoFeed):
                OP.curriculo(feed, op["id"])
            r = OP.resumo(feed, op["id"], perfil=perfil)
            r["vivo"]["curva"] = r["vivo"]["curva"][-60:]
            r["longo"] = ROBOS_LONGO.get(op["id"])
            out.append(r)
        return out
    return await _io(run)


@app.get("/api/operadores/{op_id}/grafico")
async def operador_no_grafico(op_id: str, symbol: str, perfil: str = OP.PADRAO):
    """O que o operador enxerga neste ativo (radar) + onde ele operou (trades no histórico recente)."""
    if op_id not in OP.POR_ID:
        raise HTTPException(404, "operador não existe")
    _check(symbol)
    _perfil(perfil)
    from . import projecao_robo as PR, radar as RD
    op = OP.POR_ID[op_id]

    def run():
        n = 600 if op["tf"] in ("D1", "H4") else 1500
        try:
            trades = op["fn"](feed, symbol, op["tf"], n)
        except Exception as e:
            trades, erro = [], str(e)
        else:
            erro = None
        rd = RD.radar(feed, op, symbol)
        for t in trades:
            t["motivo"] = PR.motivo(op_id, t)
        try:
            prox = PR.proxima(feed, op, symbol, feed.candles(symbol, op["tf"], n), trades, rd)
        except Exception as e:
            print(f"[proxima] {op_id} {symbol}: {type(e).__name__}: {e}")
            prox = {"tipo": "nada", "txt": "Não consegui calcular agora.", "planos": []}
        for p in prox["planos"]:
            p["motivo"] = PR.motivo(op_id, p)
            p["volume"] = OP.volume(feed, op_id, symbol, p["entrada"], p["stop"], perfil)
        prox["saida"] = PR.SAIDA.get(op_id)
        fech = [t for t in trades if t["status"] == "fechado"]
        return {"id": op_id, "nome": op["nome"], "emoji": op["emoji"], "tf": op["tf"], "symbol": symbol,
                "no_universo": symbol in op["ativos"], "trades": trades, "radar": rd, "proxima": prox, "erro": erro,
                "resumo": {"trades": len(fech), "ganhos": sum(1 for t in fech if t["r"] > 0),
                           "soma_r": round(sum(t["r"] for t in fech), 2)}}
    return await _io(run)


@app.get("/api/operadores/{op_id}/projecao")
async def operador_projecao(op_id: str, take: float = 20, loss: float = 10, trades: int = 1, lote: float = 0, dias: int = 180, proteger: float = 0):
    """Os trades do robô com o take, o loss do dia e o lote que você escolher. lote=0: calculado pelo loss."""
    if op_id not in OP.POR_ID:
        raise HTTPException(404, "operador não existe")
    if not (0.1 <= take <= 500 and 0.1 <= loss <= 100 and 1 <= trades <= 10 and 0 <= lote <= 100 and 0 <= proteger < 100 and dias in OP.JANELAS):
        raise HTTPException(400, "valor fora do limite")
    if isinstance(feed, DemoFeed):
        raise HTTPException(503, "Abra o MetaTrader 5.")
    from . import projecao_dia as PD
    return await _io(lambda: PD.projetar(feed, op_id, take, loss, trades, lote, dias, proteger))


@app.get("/api/operadores/{op_id}")
async def detalhe_operador(op_id: str, perfil: str = OP.PADRAO):
    _perfil(perfil)
    if op_id not in OP.POR_ID:
        raise HTTPException(404, "operador não existe")

    def run():
        if not isinstance(feed, DemoFeed):
            OP.curriculo(feed, op_id)
        return {**OP.resumo(feed, op_id, com_trades=True, perfil=perfil), "longo": ROBOS_LONGO.get(op_id)}
    return await _io(run)


@app.get("/api/acesso")
async def acesso(request: Request):
    """Link para abrir no MacBook. Só é mostrado para quem está no próprio PC."""
    if (request.client.host if request.client else "") not in LOCAL:
        return {"link": None}
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
    except OSError:
        ip = "IP-DO-PC"
    return {"link": f"http://{ip}:8710/?chave={TOKEN}"}


@app.get("/api/banca")
async def banca():
    return await _io(gestao.resumo, feed)


@app.get("/api/banca/historico")
async def banca_historico(dias: int = Query(30, ge=1, le=365)):
    return await _io(gestao.historico, feed, dias)


@app.get("/api/banca/revisao")
async def banca_revisao(dia: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$")):
    try:
        return await _io(revisao.revisar, feed, dia)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/banca/perfil")
async def banca_perfil(dia: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$")):
    """Hábitos de quem opera e conselhos do dia, tirados só dos trades fechados."""
    from . import perfil
    return await _io(perfil.perfil, feed, dia)


@app.get("/api/valores")
async def valores(symbol: str):
    """O que a calculadora de lote precisa: valor do movimento por lote, passo do lote e comissão."""
    _check(symbol)
    return await _io(feed.valores, symbol) or {}


_horas_cache: dict[str, tuple[float, list]] = {}


def _outra_corretora() -> None:
    """A conta do MT5 mudou: nada calculado com o preço da outra continua valendo."""
    from . import fortes, moedas, projecao_dia, projecao_robo
    fortes.limpar()
    for c in (_horas_cache, _stats_cache, OP._specs, moedas._barras, projecao_dia._cache, projecao_robo._cache):
        c.clear()


if __import__("sys").platform == "darwin":
    from . import ponte as _ponte
    _ponte.AO_TROCAR.append(_outra_corretora)


@app.get("/api/horas")
async def horas(symbol: str):
    """Quanto o par anda e quanto negocia em cada hora do dia (mediana de ~60 dias de H1).
    Agrupa pela hora de Nova York: assim a mudança do horário de verão não borra a conta."""
    from datetime import datetime
    from statistics import median
    from zoneinfo import ZoneInfo
    _check(symbol)
    c = _horas_cache.get(symbol)
    if not c or time.time() - c[0] > 3600:
        grupos: dict[int, list] = {}
        ny = ZoneInfo("America/New_York")
        for b in (await _io(feed.candles, symbol, "H1", 1500))[:-1]:
            t = datetime.fromtimestamp(b["time"], ny)
            if t.weekday() < 5:
                grupos.setdefault(t.hour, []).append(b)
        c = (time.time(), [{"ny": h, "anda": median(b["high"] - b["low"] for b in v), "volume": median(b["volume"] for b in v), "n": len(v)}
                           for h, v in sorted(grupos.items())])
        if c[1]:
            _horas_cache[symbol] = c
    return {"symbol": symbol, "horas": c[1], "digits": await _io(feed.digits, symbol)}


@app.put("/api/diario/{position_id}")
async def put_diario(position_id: int, entrada: dict = Body(...)):
    try:
        return gestao.save_diario_entry(position_id, entrada)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/forward")
async def forward_estado():
    from . import forward
    return await _io(forward.estado, feed)


@app.get("/api/pesquisa")
async def pesquisa():
    """Resumo das pesquisas salvas em dados/pesquisa_*.json (o que foi testado e o veredito)."""
    out = []
    for p in sorted((ROOT / "dados").glob("pesquisa_*.json")):
        try:
            d = json.loads(p.read_text("utf-8"))
        except ValueError:
            continue
        if "linhas" in d:   # pesquisa de setups Brooks (intraday/H1)
            melhor = max((l for l in d["linhas"] if l["exp_OOS"] is not None), key=lambda l: l["exp_OOS"], default=None)
            out.append({"estudo": p.stem.replace("pesquisa_", "Brooks ").replace("_", " "),
                        "variantes": len(d["linhas"]), "aprovadas": len(d["aprovadas"]),
                        "melhor_oos": melhor and {"nome": " ".join(str(melhor[k]) for k in ("familia", "gestao", "grau", "contexto") if k in melhor),
                                                  "exp": round(melhor["exp_OOS"], 3), "n": melhor["n_OOS"]}})
        else:               # trend following D1
            for nome, v in d.items():
                out.append({"estudo": f"D1 {nome}", "variantes": 1, "aprovadas": int(v["aprovada"]),
                            "melhor_oos": {"nome": nome, "exp": v["OOS"].get("exp"), "n": v["OOS"].get("n")},
                            "is": v["IS"].get("exp")})
    return out


@app.get("/api/config")
async def get_config():
    return gestao.load_config()


@app.put("/api/config")
async def put_config(cfg: dict = Body(...)):
    try:
        return gestao.save_config(cfg)
    except (ValueError, TypeError) as e:
        raise HTTPException(400, str(e))


@app.post("/api/sessao")
async def sessao(request: Request, corpo: dict = Body(...)):
    """Abre outra sessão do dia ou desfaz a que ainda está vazia. Só muda a contagem do painel, não envia ordem."""
    _so_neste_pc(request, True)
    try:
        if corpo.get("acao") == "desfazer":
            await _io(gestao.desfazer_sessao, feed)
        elif corpo.get("acao") == "nova":
            await _io(gestao.nova_sessao, feed, corpo.get("confirma") is True)
        else:
            raise HTTPException(400, "ação desconhecida")
    except ValueError as e:
        raise HTTPException(409, str(e))
    return await _io(gestao.resumo, feed)


@app.post("/api/fora")
async def fora(request: Request, corpo: dict = Body(...)):
    """Tira trades de teste da análise, ou traz de volta. O histórico do MT5 não muda."""
    _so_neste_pc(request, True)
    ids = corpo.get("ids")
    if not isinstance(ids, list) or not 0 < len(ids) <= 2000 or not all(type(i) is int and i > 0 for i in ids):
        raise HTTPException(400, "Escolha os trades.")
    return {"ok": True, "n": await asyncio.to_thread(gestao.marcar_fora, ids, corpo.get("fora") is True)}


@app.get("/api/lote")
async def lote(symbol: str, entrada: float, stop: float):
    """Tamanho de posição pelo risco do dia (já limitado pela folga do stop diário)."""
    _check(symbol)
    r = await _io(gestao.resumo, feed)
    risco = r["dia"]["risco_por_trade"]
    calc = await _io(feed.lot_size, symbol, entrada, stop, risco) if risco > 0 else {"lote": 0}
    return {"risco_alvo": risco, "status": r["status"], **calc}


@app.get("/api/treino")
async def treino_placar():
    return treino.placar()


@app.get("/api/treino/nova")
async def treino_nova(symbol: str = "EURUSD", tf: str = "M15"):
    _check(symbol, tf)
    if tf not in treino.TFS:
        raise HTTPException(400, "tempo gráfico fora do treino")
    if isinstance(feed, DemoFeed):
        raise HTTPException(409, "Abra o MetaTrader 5: o treino usa o histórico real.")
    s = await _io(treino.sessao, feed, symbol, tf)
    if s is None:
        raise HTTPException(409, f"O MT5 ainda não tem histórico suficiente de {symbol} {tf}. Tente de novo em instantes.")
    return s


@app.post("/api/treino")
async def treino_salvar(t: dict = Body(...)):
    try:
        return treino.salvar(t)
    except (ValueError, TypeError, KeyError) as e:
        raise HTTPException(400, str(e))


@app.get("/api/tendencias")
async def tendencias():
    from . import fortes
    if isinstance(feed, DemoFeed):
        raise HTTPException(503, "Abra o MetaTrader 5.")
    return await _io(fortes.lista, feed)


@app.get("/api/moedas")
async def moedas_forca():
    from . import moedas
    if isinstance(feed, DemoFeed):
        raise HTTPException(503, "Abra o MetaTrader 5.")
    return await _io(moedas.forca, feed)


@app.get("/api/moedas/{moeda}/{parte}")
async def moedas_uma(moeda: str, parte: str, todos: bool = False):
    from . import moedas
    if moeda not in moedas.MOEDAS or parte not in ("pares", "agenda", "manchetes"):
        raise HTTPException(404, "não existe")
    if parte == "manchetes":
        return await asyncio.to_thread(moedas.manchetes, moeda)
    if isinstance(feed, DemoFeed):
        raise HTTPException(503, "Abra o MetaTrader 5.")
    if parte == "agenda":
        nome, banco, mexe = moedas.MOEDAS[moeda]
        return {"nome": nome, "banco": banco, "mexe": mexe, **await _io(moedas.agenda, feed, moeda)}
    return await _io(moedas.pares, feed, moeda, todos)


@app.get("/api/noticias")
async def noticias_agenda():
    from . import noticias
    return await _io(noticias.agenda, feed)


@app.get("/api/noticias/efeito")
async def noticias_efeito(moeda: str, codigo: str, symbol: str, quando: int = Query(..., ge=1_000_000_000, le=4_000_000_000)):
    from . import noticias
    _check(symbol)
    if moeda not in noticias.PARES:
        raise HTTPException(404, "não existe")
    if isinstance(feed, DemoFeed):
        raise HTTPException(503, "Abra o MetaTrader 5.")
    return await _io(noticias.efeito, feed, moeda, codigo, symbol, quando)


@app.get("/api/calendario")
async def calendario_economico():
    from . import calendario
    return await asyncio.to_thread(calendario.eventos)


@app.get("/api/spark")
async def spark(symbols: str, tf: str = "H1", count: int = Query(48, ge=10, le=500)):
    """Mini-gráficos da watchlist: fechamentos recentes + variação nas últimas 24 barras."""
    _check("EURUSD", tf)
    out = {}
    for s in symbols.split(",")[:20]:
        _check(s)
        bars = await _io(feed.candles, s, tf, count)
        if len(bars) < 2:
            continue
        closes = [b["close"] for b in bars]
        ref = closes[-25] if len(closes) > 25 else closes[0]
        out[s] = {"closes": closes, "ultimo": closes[-1], "var_pct": round((closes[-1] / ref - 1) * 100, 2)}
    return out


@app.get("/api/drawings/{symbol}")
async def get_drawings(symbol: str):
    _check(symbol)
    p = DRAW_DIR / f"{symbol}.json"
    return guarda.ler(p, [])


@app.put("/api/drawings/{symbol}")
async def put_drawings(symbol: str, drawings: list = Body(...)):
    _check(symbol)
    guarda.gravar(DRAW_DIR / f"{symbol}.json", json.dumps(drawings, ensure_ascii=False, indent=1))
    return {"ok": True, "n": len(drawings)}


def _so_neste_pc(request: Request, muda: bool) -> None:
    """Operar só no próprio PC. O cabeçalho próprio impede que outro site aberto no navegador mande pedidos."""
    from urllib.parse import urlsplit

    def casa(u):
        return (urlsplit(u).hostname or "") in LOCAL
    origem = request.headers.get("origin")
    if (request.client.host if request.client else "") not in LOCAL or not casa("//" + request.headers.get("host", "")) or (origem and not casa(origem)) \
            or (muda and request.headers.get("x-forexlin") != "1"):
        raise HTTPException(403, "A boleta só funciona no PC onde o MT5 está aberto.")


async def _boleta(fn, *a):
    from . import ordens
    if isinstance(feed, DemoFeed):
        raise HTTPException(503, "Abra o MetaTrader 5.")
    try:
        return await asyncio.to_thread(getattr(ordens, fn), feed, *a)
    except ordens.Recusa as e:
        raise HTTPException(409, str(e))


@app.get("/api/operar")
async def operar_estado(request: Request, symbol: str):
    _check(symbol)
    _so_neste_pc(request, False)
    return await _boleta("estado", symbol)


@app.post("/api/operar/ligar")
async def operar_ligar(request: Request, corpo: dict = Body(...)):
    _so_neste_pc(request, True)
    await _boleta("ligar", corpo.get("ligado") is True)
    return {"ok": True}


@app.post("/api/operar")
async def operar(request: Request, corpo: dict = Body(...)):
    _so_neste_pc(request, True)
    if corpo.get("symbol") is not None:
        _check(str(corpo["symbol"]))
    return await _boleta("enviar", corpo)


@app.websocket("/ws/stream")
async def stream(ws: WebSocket, symbol: str, tf: str):
    _check(symbol, tf)
    if not _ws_autorizado(ws):
        await ws.close(code=4403)
        return
    await ws.accept()
    try:
        while True:
            if isinstance(feed, DemoFeed):
                bar = feed.tick(symbol, tf)
            else:
                last = await asyncio.to_thread(feed.candles, symbol, tf, 2)
                bar = last[-1] if last else None
            if bar:
                await ws.send_json({"type": "bar", "bar": bar})
            await asyncio.sleep(1.0)
    except (WebSocketDisconnect, RuntimeError):
        pass


@app.get("/")
async def index():
    return FileResponse(FRONT / "index.html")


app.mount("/", StaticFiles(directory=FRONT), name="front")
