"""Ponte do Mac: faz o papel da biblioteca MetaTrader5, que só existe no Windows.

Conversa com o serviço mt5/ForexLinPonte.mq5, que roda dentro do MT5, por arquivos em MQL5/Files/forexlin.
Ordem: só a que a boleta mandar, só em conta demo ou na conta real liberada pelo usuário. O serviço repete essas travas do lado dele.
"""
from __future__ import annotations

import os
import re
import shutil
import struct
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace as NS

from .feed import COMISSAO_USD_LOTE_IDA_VOLTA, MT5Feed, Status
from . import guarda
from .velas import PASTA as PASTA_VELAS, Cofre

MT5_DIR = Path.home() / "Library/Application Support/net.metaquotes.wine.metatrader5/drive_c/Program Files/MetaTrader 5"
PASTA = MT5_DIR / "MQL5" / "Files" / "forexlin"
VELA = struct.Struct("<qddddqiq")      # MqlRates: 60 bytes
TF_MIN = {"M1": 1, "M5": 5, "M15": 15, "M30": 30, "H1": 60, "H4": 240, "D1": 1440, "W1": 10080}


def viva() -> bool:
    """O serviço grava vivo.txt a cada segundo."""
    try:
        return time.time() - (PASTA / "vivo.txt").stat().st_mtime < 15
    except OSError:
        return False


def ocupada() -> bool:
    """O serviço apaga vivo.txt ao parar. Arquivo lá e parado há pouco: está preso num pedido, não desligado."""
    try:
        return time.time() - (PASTA / "vivo.txt").stat().st_mtime < 180
    except OSError:
        return False


REAL = Path(__file__).resolve().parent.parent / "dados" / "conta_real.json"


def liberada(a) -> bool:
    """Conta em que a boleta pode enviar: demo, ou a única conta real que o usuário mandou liberar (dados/conta_real.json)."""
    if a is None or a.trade_mode == 0:
        return a is not None
    c = guarda.ler(REAL, {})
    return a.trade_mode == 2 and bool(c.get("login")) and c.get("login") == a.login and c.get("servidor") == a.server


AO_TROCAR: list = []                    # o que limpar quando a conta do MT5 muda de corretora


def nomes(simbolos) -> dict[str, str]:
    """{nome do painel: nome da corretora}. Na HFM o EURUSD se chama EURUSDb; o painel usa sempre EURUSD.
    Havendo mais de uma versão do par, fica a do final mais comum entre as que dá para operar."""
    cand: dict[str, list] = {}
    votos: dict[str, list] = {}
    for s in simbolos:
        b, c = s.currency_base.upper(), s.currency_profit.upper()
        if not b or not c or b == c or not s.name.upper().startswith(b + c):
            continue
        fim = s.name[len(b + c):]
        cand.setdefault(b + c, []).append((fim, s))
        if s.trade_mode == 4:
            v = votos.setdefault(fim, [0, 0])
            v[0] += bool(s.visible)
            v[1] += 1
    fim = max(votos, key=lambda f: (votos[f][1], votos[f][0], f == ""), default="")
    out = {n: max(l, key=lambda x: (x[1].trade_mode == 4, x[0] == fim, x[0] == "", -len(x[0])))[1].name for n, l in cand.items()}
    if fim:                              # ouro, índices e outros com o mesmo final
        todos = {s.name for s in simbolos}
        for s in simbolos:
            n = s.name[:-len(fim)]
            if s.name.endswith(fim) and len(n) >= 3 and n not in out and n not in todos and s.name not in out.values():
                out[n] = s.name
    return out


def _cast(v: str):
    try:
        return int(v)
    except ValueError:
        return float(v)


class Trava:
    """A biblioteca do Windows só atende um por vez; a ponte atende vários. `with feed.lock` (leituras) passa direto.
    acquire/release, que só a boleta usa, continua valendo: uma ordem por vez, sem esperar gráfico nem robô."""

    def __init__(self) -> None:
        self._ordem = threading.Lock()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def acquire(self, blocking: bool = True, timeout: float = -1) -> bool:
        return self._ordem.acquire(blocking, timeout)

    def release(self) -> None:
        self._ordem.release()


class Ponte:
    """Só o pedaço da biblioteca MetaTrader5 que o ForexVybe usa."""
    TIMEFRAME_M1, TIMEFRAME_M5, TIMEFRAME_M15, TIMEFRAME_M30, TIMEFRAME_H1, TIMEFRAME_H4, TIMEFRAME_D1, TIMEFRAME_W1 = TF_MIN.values()
    DEAL_REASON_SL = 4
    TRADE_ACTION_DEAL, TRADE_ACTION_PENDING, TRADE_ACTION_SLTP, TRADE_ACTION_REMOVE = 1, 5, 6, 8
    ORDER_TYPE_BUY, ORDER_TYPE_SELL, ORDER_TYPE_BUY_LIMIT, ORDER_TYPE_SELL_LIMIT, ORDER_TYPE_BUY_STOP, ORDER_TYPE_SELL_STOP = range(6)
    ORDER_FILLING_FOK, ORDER_FILLING_IOC, ORDER_FILLING_RETURN = 0, 1, 2
    ORDER_TIME_GTC = 0

    def __init__(self) -> None:
        self._local = threading.local()      # cada pedido com o seu erro: vários rodam ao mesmo tempo
        self._visiveis: set[str] = set()
        self._info: dict[str, tuple[float, NS]] = {}
        self._l = threading.Lock()
        self.trava = Trava()
        self._troca = threading.RLock()
        self.servidor: str | None = None
        self.login: int | None = None
        self.ao_trocar = lambda: None
        self._para: dict[str, str] = {}      # nome do painel -> nome da corretora
        self._de: dict[str, str] = {}
        self._cofres: dict[str, Cofre] = {}
        self.cofre = self._novo_cofre("sem conta")

    def _novo_cofre(self, servidor: str) -> Cofre:
        """Cada corretora com as suas velas: preço de uma nunca entra no histórico da outra."""
        c = self._cofres.get(servidor)
        if c is None:
            c = Cofre(lambda s, m, n: self._velas(servidor, s, m, n), PASTA_VELAS / re.sub(r"[^A-Za-z0-9._-]", "_", servidor))
            c.pausar = self.trava._ordem.locked      # ordem sendo enviada: o histórico espera
            self._cofres[servidor] = c
        return c

    def _velas(self, servidor: str, s: str, m: int, n: int) -> bytes | None:
        if self.servidor != servidor:
            return None
        b = self._pede("velas", self.real(s), m, n, espera=25)
        if b is None:
            return None
        a = self.account_info()              # a conta mudou no meio do pedido: não guarda
        return b if a and a.server == servidor else None

    def real(self, s: str) -> str:
        return self._para.get(s, s)

    def _conferir(self, a) -> None:
        """Conta nova no MT5: refaz os nomes dos pares e troca o cofre de velas."""
        if (a.server, a.login) == (self.servidor, self.login):
            return
        with self._troca:
            if (a.server, a.login) == (self.servidor, self.login):
                return
            l = self._linhas("simbolos", espera=20)
            if not l or len(l) < 5:          # a corretora ainda está mandando a lista: tenta na próxima leitura
                return
            mapa = nomes([NS(name=c[0], visible=c[1] == "1", currency_base=c[2], currency_profit=c[3], trade_mode=int(c[4])) for c in l])
            if not mapa:
                return
            self._para = {n: r for n, r in mapa.items() if n != r}
            self._de = {r: n for n, r in self._para.items()}
            with self._l:
                self._info.clear()
            self._visiveis.clear()
            self.cofre = self._novo_cofre(a.server)
            self.servidor, self.login = a.server, a.login
            self.ao_trocar()
            for f in AO_TROCAR:
                f()

    @property
    def _erro(self):
        return getattr(self._local, "erro", (1, "ok"))

    @_erro.setter
    def _erro(self, v) -> None:
        self._local.erro = v

    # ---------------------------------------------------------------- transporte
    def _pede(self, *partes, espera: float = 8.0) -> bytes | None:
        if not viva():
            self._erro = (-10004, "o MT5 está ocupado baixando histórico, aguarde" if ocupada() else "a ponte ForexLinPonte não está ligada no MT5")
            return None
        n = uuid.uuid4().hex
        req, res = PASTA / "req" / f"{n}.req", PASTA / "res" / f"{n}.res"
        try:
            tmp = req.with_suffix(".tmp")
            tmp.write_bytes("|".join(str(p) for p in partes).encode("utf-8"))
            os.replace(tmp, req)
        except OSError as e:
            self._erro = (-1, str(e))
            return None
        fim = time.monotonic() + espera
        while time.monotonic() < fim:
            try:
                b = res.read_bytes()
            except OSError:
                time.sleep(0.004)
                continue
            res.unlink(missing_ok=True)
            if b.startswith(b"ERRO\t"):
                self._erro = (-1, b[5:].decode("utf-8", "replace"))
                return None
            self._erro = (1, "ok")
            return b
        req.unlink(missing_ok=True)
        self._erro = (-10005, "o MT5 demorou demais para responder")
        return None

    def _linhas(self, *partes, espera: float = 8.0) -> list[list[str]] | None:
        b = self._pede(*partes, espera=espera)
        return None if b is None else [l.split("\t") for l in b.decode("utf-8", "replace").split("\n")[1:] if l]

    def last_error(self):
        return self._erro

    # ---------------------------------------------------------------- leitura
    def account_info(self):
        l = self._linhas("conta")
        if not l or int(l[0][0]) == 0:
            return None
        c = l[0]
        a = NS(login=int(c[0]), server=c[1], company=c[2], trade_mode=int(c[3]), currency=c[4], balance=float(c[5]), equity=float(c[6]), margin=float(c[7]),
                  margin_free=float(c[8]), profit=float(c[9]), leverage=int(c[10]), margin_so_so=float(c[11]), margin_so_mode=int(c[12]), margin_mode=int(c[13]))
        if not a.company:                    # trocou de conta e o login ainda não completou: saldo e preços são restos da anterior
            self.servidor = self.login = None
            self._erro = (-10006, f"o MT5 ainda não conseguiu entrar em {a.server}. Confira número, senha e servidor no MT5")
            return None
        self._conferir(a)
        return a

    def terminal_info(self):
        l = self._linhas("terminal")
        return None if not l else NS(connected=l[0][0] == "1", trade_allowed=l[0][1] == "1", ping_last=int(l[0][2]), path=str(MT5_DIR), data_path=str(MT5_DIR))

    def symbol_select(self, s: str, _ligado: bool = True) -> bool:
        if s not in self._visiveis and self._pede("mostra", self.real(s)) is not None:
            self._visiveis.add(s)
        return s in self._visiveis

    def symbols_get(self):
        l = self._linhas("simbolos", espera=20)
        # a outra versão de um par já traduzido (EURUSD ao lado do EURUSDb) fica de fora
        return None if l is None else [NS(name=self._de.get(c[0], c[0]), visible=c[1] == "1", currency_base=c[2], currency_profit=c[3], trade_mode=int(c[4]))
                                       for c in l if c[0] not in self._para]

    def symbol_info(self, s: str):
        with self._l:
            g = self._info.get(s)
        if g and time.monotonic() - g[0] < 1:
            return g[1]
        l = self._linhas("info", self.real(s))
        if not l:
            return None
        k = ("digits point spread trade_contract_size currency_base currency_profit trade_tick_size trade_tick_value trade_tick_value_loss "
             "volume_min volume_max volume_step filling_mode trade_stops_level trade_mode").split()
        i = NS(name=s, **{a: b if a.startswith("currency") else _cast(b) for a, b in zip(k, l[0][1:])})
        with self._l:
            self._info[s] = (time.monotonic(), i)
        return i

    def symbol_info_tick(self, s: str):
        l = self._linhas("preco", self.real(s))
        return None if not l else NS(time=int(l[0][0]), bid=float(l[0][1]), ask=float(l[0][2]))

    def copy_rates_from_pos(self, s: str, minutos: int, _inicio: int, qtd: int):
        """Pelas velas guardadas (backend/velas.py): só o que é novo vem do MT5."""
        b = self.cofre.ler(s, minutos, qtd)
        if b is None:
            return None
        return [{"time": t, "open": o, "high": h, "low": l, "close": c, "tick_volume": v, "spread": sp} for t, o, h, l, c, v, sp, _ in VELA.iter_unpack(b)]

    def positions_get(self, symbol=None, ticket=None):
        l = self._linhas("posicoes")
        if l is None:
            return None
        ps = [NS(ticket=int(c[0]), identifier=int(c[1]), symbol=self._de.get(c[2], c[2]), type=int(c[3]), volume=float(c[4]), price_open=float(c[5]), price_current=float(c[6]), sl=float(c[7]),
                 tp=float(c[8]), profit=float(c[9]), swap=float(c[10]), time=int(c[11]), magic=int(c[12]), comment=c[13] if len(c) > 13 else "") for c in l]
        return [p for p in ps if symbol in (None, p.symbol) and ticket in (None, p.ticket)]

    def orders_get(self, symbol=None, ticket=None):
        l = self._linhas("ordens")
        if l is None:
            return None
        os_ = [NS(ticket=int(c[0]), symbol=self._de.get(c[1], c[1]), type=int(c[2]), volume_current=float(c[3]), price_open=float(c[4]), sl=float(c[5]), tp=float(c[6])) for c in l]
        return [o for o in os_ if symbol in (None, o.symbol) and ticket in (None, o.ticket)]

    def history_deals_get(self, ini, fim):
        l = self._linhas("negocios", int(ini.timestamp()), int(fim.timestamp()), espera=20)
        return None if l is None else [
            NS(ticket=int(c[0]), time=int(c[1]), type=int(c[2]), entry=int(c[3]), reason=int(c[4]), order=int(c[5]), position_id=int(c[6]), symbol=self._de.get(c[7], c[7]), volume=float(c[8]),
               price=float(c[9]), profit=float(c[10]), commission=float(c[11]), swap=float(c[12]), fee=float(c[13]), comment=c[14] if len(c) > 14 else "") for c in l]

    def history_orders_get(self, ini, fim):
        l = self._linhas("histordens", int(ini.timestamp()), int(fim.timestamp()), espera=20)
        return None if l is None else [NS(ticket=int(c[0]), sl=float(c[1])) for c in l]

    # ---------------------------------------------------------------- boleta
    def _ordem(self, cmd: str, p: dict):
        from .ordens import Recusa
        a = self.account_info()
        if a is None:
            raise Recusa("O MT5 não respondeu. Nada foi enviado.")
        if not liberada(a):
            raise Recusa("A boleta não está liberada para esta conta real. Nada foi enviado.")
        if a.trade_mode != 0 and p["action"] in (self.TRADE_ACTION_DEAL, self.TRADE_ACTION_PENDING) and not p.get("position") and not p.get("sl"):
            raise Recusa("Em conta real, a ordem só sai com stop. Nada foi enviado.")
        f = lambda k: f"{float(p.get(k) or 0):.10g}"
        l = self._linhas(cmd, int(time.time()), a.login, p["action"], self.real(p.get("symbol", "")), f("volume"), p.get("type", 0), f("price"), f("sl"), f("tp"),
                         p.get("deviation", 0), p.get("magic", 0), p.get("type_filling", 0), p.get("position", 0), p.get("order", 0), espera=15)
        if l is None and self._erro[0] == -1:          # o serviço respondeu que não mandou
            raise Recusa(f"Nada foi enviado: {self._erro[1]}.")
        return l[0] if l else None

    def order_send(self, p: dict):
        c = self._ordem("envia", p)
        return None if c is None else NS(retcode=int(c[0]), price=float(c[1]), volume=float(c[2]), order=int(c[3]), deal=int(c[4]))

    def order_check(self, p: dict):
        """Pergunta ao MT5 se o pedido seria aceito. NÃO envia."""
        c = self._ordem("confere", p)
        return None if c is None else NS(retcode=int(c[0]), margin=float(c[1]), ok=c[2] == "1", comment=c[3] if len(c) > 3 else "")


_PONTE: Ponte | None = None             # uma só: reconectar não perde as velas nem cria outro trabalho em segundo plano
# velas que bastam para abrir: (quando é o gráfico, quando só ajuda nas zonas)
MINIMO = {60: (300, 300), 240: (300, 100), 1440: (100, 20), 10080: (50, 5)}
AQUECE = {"M5": 1500, "M15": 1500, "H1": 1500, "H4": 1201, "D1": 1201}
MOEDAS = {"EUR", "GBP", "AUD", "NZD", "USD", "CAD", "CHF", "JPY"}


class PonteFeed(MT5Feed):
    def liberada(self, a) -> bool:
        return liberada(a)

    def __init__(self) -> None:
        global _PONTE
        _PONTE = _PONTE or Ponte()
        self.mt5 = _PONTE
        self.lock = self.mt5.trava
        self.offset = 0
        self._nasceu, self._fuso_ok, self._fuso_t = time.monotonic(), False, 0.0
        self._tf = dict(TF_MIN)
        self._casas: dict[str, int] = {}
        self._com: tuple[float, float] | None = None
        self.mt5.ao_trocar = self._trocou

    def connect(self) -> bool:
        if not viva():
            return False
        a = self.mt5.account_info()
        if a is None:
            return False
        # MT5 recém-aberto ainda não tem as velas que dizem o fuso: sem ele, tudo ficaria horas deslocado
        self._estimate_offset()
        return self._fuso_ok or time.monotonic() - self._nasceu > 90

    def _estimate_offset(self) -> bool:
        antes, self._fuso_t = self.offset, time.monotonic()
        ok = bool(super()._estimate_offset())
        self._fuso_ok = self._fuso_ok or ok
        if self.offset != antes:
            for f in AO_TROCAR:          # o que foi calculado com a hora antiga não vale mais
                f()
        return ok

    def _trocou(self) -> None:
        self._casas.clear()
        self._cambio = None
        self._com = None
        self._fuso_ok = False
        self._estimate_offset()

    def status(self) -> Status:
        if time.monotonic() - self._fuso_t > (1800 if self._fuso_ok else 15):      # tenta de novo até achar; depois confere por causa do horário de verão
            self._estimate_offset()
        s = super().status()
        s.so_leitura = s.conectado and s.tipo_conta != "DEMO" and not liberada(self.mt5.account_info())
        return s

    def comissao_usd(self) -> float:
        """Ida e volta de 1 lote. Na Tickmill é conhecida; nas outras sai dos próprios negócios da conta (sem nenhum, zero)."""
        if (self.mt5.servidor or "").startswith("Tickmill"):
            return COMISSAO_USD_LOTE_IDA_VOLTA
        if self._com is None or time.monotonic() - self._com[0] > 600:
            agora = datetime.now(timezone.utc)
            ds = self.mt5.history_deals_get(agora - timedelta(days=90), agora + timedelta(days=2))
            if ds is None:
                return self._com[1] if self._com else 0.0
            por: dict[int, list] = {}        # cobrada na entrada, na saída ou nas duas: soma da posição inteira
            for d in ds:
                if d.type in (0, 1):
                    p = por.setdefault(d.position_id, [0.0, 0.0, False])
                    p[0] -= d.commission
                    p[1] += d.volume if d.entry == 0 else 0
                    p[2] = p[2] or d.entry != 0
            v = sorted(c / q for c, q, fim in por.values() if fim and q > 0)
            self._com = (time.monotonic(), v[len(v) // 2] if v else 0.0)
        return self._com[1]

    def _baixa_diario(self, symbol: str, count: int, rapido: bool = False, pausa: float = 0.0) -> int:
        return count                     # quem cuida dos pedaços é o cofre

    def parcial(self, symbol: str, tf: str, count: int, grafico: bool = False) -> tuple[list[dict], bool]:
        """(velas que já dá para usar, completo?). O que falta vem em segundo plano e fica guardado."""
        c, m = self.mt5.cofre, self._tf[tf]
        minimo = MINIMO.get(m, (count, count))[0 if grafico else 1]
        if count <= minimo or not c.falta(symbol, m, count):
            return self.candles(symbol, tf, count), True
        b = self.candles(symbol, tf, max(minimo, min(count, len(c.serie(symbol, m)))))
        c.completar(symbol, m, count)
        return b, False

    def digits(self, symbol: str) -> int:
        if symbol not in self._casas:
            i = self.mt5.symbol_info(symbol)
            if not i:
                return 5
            self._casas[symbol] = i.digits
        return self._casas[symbol]

    def quote(self, symbol: str, mostrar: bool = True) -> dict | None:
        """Um pedido só: o spread sai do próprio preço."""
        if mostrar:
            self.mt5.symbol_select(symbol, True)
        t = self.mt5.symbol_info_tick(symbol)
        if t is None:
            return None
        d = self.digits(symbol)
        return {"symbol": symbol, "bid": t.bid, "ask": t.ask, "digits": d, "spread_pts": round((t.ask - t.bid) * 10 ** d), "time": int(t.time) - self.offset}

    def aquecer(self) -> None:
        """Deixa as paridades prontas, uma de cada vez, só quando ninguém está abrindo gráfico e não há operação aberta."""
        c = self.mt5.cofre
        nomes = [p["symbol"] for p in self.pares_cambio(MOEDAS)]
        tem = {n for n, *_ in self._cambio}
        nomes = sorted(nomes, key=lambda n: ("USD" not in n, n)) + [n for n in ("XAUUSD", "XAGUSD") if n in tem]
        for s in nomes:
            for tf, n in AQUECE.items():
                if not c.falta(s, self._tf[tf], n):
                    continue
                if shutil.disk_usage(MT5_DIR).free < 8e9:      # o histórico do MT5 ocupa vários GB: não enche o Mac
                    return
                while c.ocupado() or time.monotonic() - c.usado < 20 or self.mt5.positions_get() or self.mt5.orders_get():
                    time.sleep(5)
                c.completar(s, self._tf[tf], n)
