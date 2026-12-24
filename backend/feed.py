"""Fontes de cotações do ForexVybe.

MT5Feed  -> conecta no terminal MetaTrader 5 que estiver aberto e logado nesta máquina
            (a biblioteca oficial se anexa ao terminal; nenhuma senha passa pelo código).
DemoFeed -> dados SINTÉTICOS (random walk) só para desenvolver a interface sem o MT5.
"""
from __future__ import annotations

import hashlib
import math
import random
import sys
import threading
from pathlib import Path
import time
from dataclasses import dataclass

TF_SECONDS = {
    "M1": 60, "M5": 300, "M15": 900, "M30": 1800,
    "H1": 3600, "H4": 14400, "D1": 86400, "W1": 604800,
}

DEFAULT_SYMBOLS = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "XAUUSD"]

# Custos usados no backtest (conta Raw da Tickmill). CONFIRMAR no site da corretora.
COMISSAO_USD_LOTE_IDA_VOLTA = 6.0   # US$ 3 por lado por lote padrão
SLIPPAGE_PONTOS_POR_LADO = 1        # 1 ponto = 0,1 pip em pares de 5 casas


@dataclass
class Status:
    fonte: str              # "MT5" | "DEMO"
    conectado: bool
    conta: int | None = None
    servidor: str | None = None
    corretora: str | None = None
    tipo_conta: str | None = None   # "DEMO" | "REAL" | "CONTEST"
    moeda: str | None = None
    saldo: float | None = None
    offset_servidor_s: int = 0      # hora do servidor - UTC (MT5 entrega horário do servidor)
    mensagem: str = ""
    so_leitura: bool = False        # conta em que a boleta nunca envia ordem (Mac com conta real)


TERMINAL = Path(__file__).resolve().parent.parent / "dados" / "terminal.txt"


class MT5Feed:
    def __init__(self) -> None:
        import MetaTrader5 as mt5  # noqa: import tardio: só funciona no Windows com o pacote instalado

        self.mt5 = mt5
        self.lock = threading.Lock()
        self.offset = 0
        self._diario: dict[str, int] = {}       # quantas barras diárias de cada par o MT5 já tem no disco
        self._completando: set[str] = set()
        self._fila = threading.Lock()
        self._tf = {
            "M1": mt5.TIMEFRAME_M1, "M5": mt5.TIMEFRAME_M5, "M15": mt5.TIMEFRAME_M15,
            "M30": mt5.TIMEFRAME_M30, "H1": mt5.TIMEFRAME_H1, "H4": mt5.TIMEFRAME_H4,
            "D1": mt5.TIMEFRAME_D1, "W1": mt5.TIMEFRAME_W1,
        }

    def connect(self) -> bool:
        alvo = self._terminal_aberto()
        if alvo is None:
            return False
        with self.lock:
            ok = self.mt5.initialize(alvo)
            info = self.mt5.terminal_info() if ok else None
        if info:
            try:
                TERMINAL.write_text(info.path, "utf-8")
            except OSError:
                pass
        if ok:
            self._estimate_offset()
        return bool(ok)

    def _terminal_aberto(self) -> str | None:
        """O MetaTrader que já está aberto. Com dois, o mesmo da última vez. Nenhum aberto = None: o initialize() sem caminho abriria um sozinho."""
        import subprocess
        try:
            abertos = subprocess.run(["powershell", "-NoProfile", "-Command", "(Get-Process terminal64 -ErrorAction SilentlyContinue).Path"],
                                     capture_output=True, text=True, timeout=15, creationflags=0x08000000).stdout.splitlines()
        except (OSError, subprocess.SubprocessError):
            return None
        abertos = [a.strip() for a in abertos if a.strip()]
        try:
            antes = str(Path(TERMINAL.read_text("utf-8").strip()) / "terminal64.exe").lower()
        except OSError:
            antes = ""
        return next((a for a in abertos if a.lower() == antes), abertos[0] if abertos else None)

    def _estimate_offset(self) -> bool | None:
        """O MT5 devolve timestamps no fuso do servidor da corretora (ex: GMT+2/+3).

        Método: o forex abre a semana domingo 17:00 em Nova York. Acha a primeira barra H1
        de cada semana (após o gap de fim de semana) e escolhe o deslocamento que leva
        essas barras para domingo 17:00 NY. Funciona com mercado aberto ou fechado e
        acompanha o horário de verão (usa a abertura mais recente)."""
        from datetime import datetime, timedelta
        from zoneinfo import ZoneInfo

        ny = ZoneInfo("America/New_York")
        with self.lock:
            self.mt5.symbol_select("EURUSD", True)
            rates = self.mt5.copy_rates_from_pos("EURUSD", self.mt5.TIMEFRAME_H1, 0, 400)
        if rates is None or len(rates) < 2:
            return
        times = [int(r["time"]) for r in rates]
        opens = [t for prev, t in zip(times, times[1:]) if t - prev > 24 * 3600]
        if not opens:
            return
        server_open = opens[-1]

        def erro(off: int) -> float:
            d = datetime.fromtimestamp(server_open - off, ny)
            alvo = (d - timedelta(days=(d.weekday() - 6) % 7)).replace(hour=17, minute=0, second=0)
            return abs((d - alvo).total_seconds())

        self.offset = min(range(-12 * 3600, 14 * 3600 + 1, 1800), key=erro)
        return True

    def status(self) -> Status:
        with self.lock:
            acc = self.mt5.account_info()
            err = self.mt5.last_error()
        if acc is None:
            return Status("MT5", False, mensagem=f"Terminal não respondeu: {err}")
        tipos = {0: "DEMO", 1: "CONTEST", 2: "REAL"}
        return Status(
            fonte="MT5", conectado=True, conta=acc.login, servidor=acc.server,
            corretora=acc.company, tipo_conta=tipos.get(acc.trade_mode, "?"),
            moeda=acc.currency, saldo=acc.balance, offset_servidor_s=self.offset,
        )

    def symbols(self) -> list[str]:
        with self.lock:
            syms = self.mt5.symbols_get()
        if not syms:
            return DEFAULT_SYMBOLS
        # forex + metais primeiro; visíveis no Market Watch primeiro
        nomes = [s.name for s in sorted(syms, key=lambda s: (not s.visible, s.name))]
        return nomes

    def pasta_dados(self) -> str:
        with self.lock:
            return self.mt5.terminal_info().data_path

    def pares_cambio(self, moedas: set) -> list[dict]:
        """Pares de câmbio da corretora entre essas moedas."""
        if not getattr(self, "_cambio", None):
            with self.lock:
                self._cambio = [(s.name, s.currency_base, s.currency_profit) for s in self.mt5.symbols_get() or [] if s.trade_mode != 0]
        vistos, out = set(), []
        for n, b, c in self._cambio:
            if b in moedas and c in moedas and b != c and (b, c) not in vistos:
                vistos.add((b, c))
                out.append({"symbol": n, "base": b, "cota": c})
        return out

    def _baixa_diario(self, symbol: str, count: int, rapido: bool = False, pausa: float = 0.0) -> int:
        """O MT5 leva ~2 s para baixar cada 100 barras diárias de um par novo e não atende mais ninguém enquanto isso.
        Pede em pedaços, soltando a trava entre eles. rapido=True: para no primeiro pedaço que demorar."""
        n = self._diario.get(symbol, 0)
        while n < count:
            alvo = min(count, max(n + 100, 250))
            t = time.monotonic()
            with self.lock:
                r = self.mt5.copy_rates_from_pos(symbol, self._tf["D1"], 0, alvo)
            if r is None:
                break
            n = count if len(r) < alvo else alvo        # veio menos: a corretora não tem mais que isso
            self._diario[symbol] = n
            if rapido and time.monotonic() - t > 0.3:
                break
            if pausa:
                time.sleep(pausa)
        return n

    def diario_parcial(self, symbol: str, count: int) -> tuple[list[dict], bool]:
        """(barras diárias que já dá para usar, completo?). O que falta é baixado em segundo plano, um par por vez."""
        pronto = self._baixa_diario(symbol, count, rapido=True)
        if pronto < count and symbol not in self._completando:
            self._completando.add(symbol)

            def completa():
                try:
                    with self._fila:
                        self._baixa_diario(symbol, count, pausa=1.0)
                finally:
                    self._completando.discard(symbol)
            threading.Thread(target=completa, daemon=True).start()
        return self.candles(symbol, "D1", min(count, pronto) or 250), pronto >= count

    def candles(self, symbol: str, tf: str, count: int, mostrar: bool = True) -> list[dict]:
        """mostrar=False: não põe o par na Observação de Mercado do MT5."""
        if tf == "D1" and count > 250:
            self._baixa_diario(symbol, count)
        rates = None
        for tentativa in range(4):  # o terminal baixa histórico sob demanda: pode falhar na 1ª vez
            with self.lock:
                if mostrar:
                    self.mt5.symbol_select(symbol, True)
                rates = self.mt5.copy_rates_from_pos(symbol, self._tf[tf], 0, count)
            if rates is not None and len(rates):
                break
            time.sleep(1.5)
        if rates is None or not len(rates):
            return []
        off = self.offset
        return [
            {"time": int(r["time"]) - off, "open": float(r["open"]), "high": float(r["high"]),
             "low": float(r["low"]), "close": float(r["close"]), "volume": int(r["tick_volume"]),
             "spread": int(r["spread"])}
            for r in rates
        ]

    def cost(self, symbol: str, bars: list[dict]) -> float:
        """Custo ida-e-volta de 1 trade, em unidades de preço:
        spread mediano das barras + comissão + slippage."""
        with self.lock:
            info = self.mt5.symbol_info(symbol)
        if info is None:
            return 0.0
        spreads = sorted(b.get("spread", 0) for b in bars[-2000:]) or [info.spread]
        spread = spreads[len(spreads) // 2] * info.point
        com = self.comissao_usd() / info.trade_contract_size
        if info.currency_base == "USD":      # ex: USDJPY → comissão em USD convertida p/ preço
            com *= bars[-1]["close"]
        slip = 2 * SLIPPAGE_PONTOS_POR_LADO * info.point
        return spread + com + slip

    def quote(self, symbol: str, mostrar: bool = True) -> dict | None:
        with self.lock:
            if mostrar:
                self.mt5.symbol_select(symbol, True)
            t = self.mt5.symbol_info_tick(symbol)
            info = self.mt5.symbol_info(symbol)
        if t is None or info is None:
            return None
        return {"symbol": symbol, "bid": t.bid, "ask": t.ask, "digits": info.digits,
                "spread_pts": info.spread, "time": int(t.time) - self.offset}

    def digits(self, symbol: str) -> int:
        with self.lock:
            info = self.mt5.symbol_info(symbol)
        return info.digits if info else 5

    # ------------------------------------------------ gestão (somente leitura)
    def account(self) -> dict | None:
        with self.lock:
            a = self.mt5.account_info()
        if a is None:
            return None
        return {"saldo": a.balance, "patrimonio": a.equity, "margem": a.margin,
                "margem_livre": a.margin_free, "lucro_aberto": a.profit, "moeda": a.currency,
                "alavancagem": a.leverage, "stopout": a.margin_so_so, "stopout_pct": a.margin_so_mode == 0}

    def comissao_usd(self) -> float:
        return COMISSAO_USD_LOTE_IDA_VOLTA

    def _usd(self) -> float:
        """Quanto vale US$ 1 na moeda da conta (1 tick de 1 lote de EURUSD vale US$ 1)."""
        with self.lock:
            e = self.mt5.symbol_info("EURUSD")
        usd = e.trade_tick_value if e and abs(e.trade_contract_size * e.trade_tick_size - 1) < 1e-6 else 0
        return usd or 1.0

    def _comissao_conta(self) -> float:
        """Comissão ida-e-volta de 1 lote na moeda da conta."""
        return self.comissao_usd() * self._usd()

    def valores(self, symbol: str) -> dict | None:
        """Quanto vale o movimento do preço, na moeda da conta, por lote."""
        with self.lock:
            i = self.mt5.symbol_info(symbol)
        if i is None or i.trade_tick_size <= 0 or i.trade_tick_value <= 0:
            return None
        pip = 0.1 if symbol.startswith("XAU") else 0.01 if i.digits <= 3 else 0.0001
        return {"tick": i.trade_tick_size, "tick_valor": i.trade_tick_value_loss or i.trade_tick_value, "pip": pip,
                "lote_min": i.volume_min, "passo": i.volume_step, "comissao_lote": self._comissao_conta(), "usd": self._usd()}

    def caixa_desde(self, utc_ts: int) -> list[tuple[int, float]]:
        """Depósitos, saques e ajustes: [(hora, valor)]."""
        from datetime import datetime, timezone
        ini = datetime.fromtimestamp(utc_ts + self.offset - 86400, timezone.utc)
        fim = datetime.fromtimestamp(time.time() + self.offset + 86400, timezone.utc)
        with self.lock:
            deals = self.mt5.history_deals_get(ini, fim)
        return [(int(d.time) - self.offset, d.profit) for d in deals or [] if d.type not in (0, 1)]

    def deals_since(self, utc_ts: int) -> list[dict]:
        """Negócios (deals) desde utc_ts. Agrupa por posição para formar trades."""
        from datetime import datetime, timezone
        ini = datetime.fromtimestamp(utc_ts + self.offset - 86400, timezone.utc)
        fim = datetime.fromtimestamp(time.time() + self.offset + 86400, timezone.utc)
        with self.lock:
            deals = self.mt5.history_deals_get(ini, fim)
            ordens = {o.ticket: o.sl for o in self.mt5.history_orders_get(ini, fim) or []}
        out = []
        for d in deals or []:
            t = int(d.time) - self.offset
            if t < utc_ts or d.type not in (0, 1):   # só compra/venda (ignora depósitos)
                continue
            out.append({"time": t, "symbol": d.symbol, "tipo": "compra" if d.type == 0 else "venda",
                        "entrada": {0: "in", 1: "out", 2: "inout", 3: "out_by"}.get(d.entry, "?"),
                        "volume": d.volume, "preco": d.price, "position_id": d.position_id,
                        "resultado": d.profit + d.commission + d.swap + d.fee, "bruto": d.profit,
                        "sl": ordens.get(d.order, 0.0), "no_stop": d.reason == self.mt5.DEAL_REASON_SL,
                        "comentario": d.comment})
        return out

    def positions(self) -> list[dict]:
        with self.lock:
            ps = self.mt5.positions_get()
        return [{"ticket": p.ticket, "position_id": p.identifier, "symbol": p.symbol, "tipo": "compra" if p.type == 0 else "venda",
                 "volume": p.volume, "preco_abertura": p.price_open, "preco_atual": p.price_current,
                 "sl": p.sl, "tp": p.tp, "lucro": p.profit + p.swap, "abertura": int(p.time) - self.offset}
                for p in ps or []]

    def lot_size(self, symbol: str, entrada: float, stop: float, risco: float) -> dict:
        """Lote para arriscar `risco` (moeda da conta) entre entrada e stop."""
        with self.lock:
            info = self.mt5.symbol_info(symbol)
        if info is None or info.trade_tick_size <= 0:
            return {"erro": "símbolo sem informação"}
        perda_por_lote = abs(entrada - stop) / info.trade_tick_size * info.trade_tick_value
        perda_por_lote += self._comissao_conta()
        if perda_por_lote <= 0:
            return {"erro": "stop inválido"}
        bruto = risco / perda_por_lote
        step = info.volume_step
        lote = math.floor(bruto / step) * step
        abaixo_min = lote < info.volume_min
        if abaixo_min:
            lote = info.volume_min
        lote = round(min(lote, info.volume_max), 2)
        return {"lote": lote, "risco_real": round(lote * perda_por_lote, 2),
                "perda_por_lote": round(perda_por_lote, 2), "abaixo_minimo": abaixo_min,
                "lote_min": info.volume_min}


class DemoFeed:
    """Random walk determinístico por símbolo. NÃO é dado de mercado."""

    BASE = {"EURUSD": 1.0850, "GBPUSD": 1.2700, "USDJPY": 151.20, "AUDUSD": 0.6550,
            "USDCAD": 1.3800, "USDCHF": 0.8800, "NZDUSD": 0.5950, "XAUUSD": 2650.0}

    def __init__(self) -> None:
        self._live: dict[tuple[str, str], dict] = {}

    def connect(self) -> bool:
        return True

    def status(self) -> Status:
        return Status("DEMO", True, tipo_conta="SINTÉTICO",
                      mensagem="Ponte do MT5 desligada: ligue o serviço ForexLinPonte no MT5. Por enquanto, preços inventados." if sys.platform == "darwin" else "MetaTrader 5 não encontrado: exibindo dados sintéticos.")

    def symbols(self) -> list[str]:
        return DEFAULT_SYMBOLS

    def digits(self, symbol: str) -> int:
        return 2 if symbol.endswith("JPY") or symbol.startswith("XAU") else 5

    def cost(self, symbol: str, bars: list[dict]) -> float:
        return 10 * 10 ** -self.digits(symbol)  # ~1 pip

    def account(self) -> dict | None:
        return {"saldo": 1000.0, "patrimonio": 1000.0, "margem": 0.0, "margem_livre": 1000.0,
                "lucro_aberto": 0.0, "moeda": "USD", "alavancagem": 100}

    def deals_since(self, utc_ts: int) -> list[dict]:
        return []

    def positions(self) -> list[dict]:
        return []

    def valores(self, symbol: str) -> dict | None:
        return None

    def caixa_desde(self, utc_ts: int) -> list[tuple[int, float]]:
        return []

    def lot_size(self, symbol: str, entrada: float, stop: float, risco: float) -> dict:
        pip_val = 10.0 if not symbol.startswith("USD") else 10.0
        pip = 0.01 if self.digits(symbol) <= 3 else 0.0001
        perda = abs(entrada - stop) / pip * pip_val + COMISSAO_USD_LOTE_IDA_VOLTA
        lote = max(0.01, math.floor(risco / perda * 100) / 100)
        return {"lote": lote, "risco_real": round(lote * perda, 2), "perda_por_lote": round(perda, 2),
                "abaixo_minimo": risco / perda < 0.01, "lote_min": 0.01}

    def _gen(self, symbol: str, tf: str, count: int) -> list[dict]:
        sec = TF_SECONDS[tf]
        seed = int(hashlib.md5(f"{symbol}{tf}".encode()).hexdigest()[:8], 16)
        rng = random.Random(seed)
        price = self.BASE.get(symbol, 1.0)
        vol = price * 0.0006 * math.sqrt(sec / 300)
        end = int(time.time()) // sec * sec
        bars, drift = [], 0.0
        for i in range(count):
            t = end - (count - 1 - i) * sec
            if i % 60 == 0:
                drift = rng.uniform(-0.35, 0.35) * vol
            o = price
            c = o + drift + rng.gauss(0, vol)
            h = max(o, c) + abs(rng.gauss(0, vol * 0.5))
            lo = min(o, c) - abs(rng.gauss(0, vol * 0.5))
            bars.append({"time": t, "open": o, "high": h, "low": lo, "close": c,
                         "volume": rng.randint(200, 2000)})
            price = c
        return bars

    def candles(self, symbol: str, tf: str, count: int) -> list[dict]:
        bars = self._gen(symbol, tf, count)
        key = (symbol, tf)
        live = self._live.get(key)
        if live and live["time"] == bars[-1]["time"]:
            bars[-1] = dict(live)
        return bars

    def quote(self, symbol: str) -> dict | None:
        bar = self.tick(symbol, "M1")
        spread = 10 ** -self.digits(symbol) * 8
        return {"symbol": symbol, "bid": bar["close"], "ask": bar["close"] + spread,
                "digits": self.digits(symbol), "spread_pts": 8, "time": int(time.time())}

    def tick(self, symbol: str, tf: str) -> dict:
        """Avança a barra corrente um passo (simula o tempo real)."""
        key = (symbol, tf)
        sec = TF_SECONDS[tf]
        now_bar = int(time.time()) // sec * sec
        live = self._live.get(key)
        if not live or live["time"] != now_bar:
            last = self._gen(symbol, tf, 1500)[-1]  # mesmo count do gráfico = mesmo caminho
            live = dict(last) if last["time"] == now_bar else {
                "time": now_bar, "open": last["close"], "high": last["close"],
                "low": last["close"], "close": last["close"], "volume": 0}
        step = live["close"] * 0.00008 * random.gauss(0, 1)
        live["close"] += step
        live["high"] = max(live["high"], live["close"])
        live["low"] = min(live["low"], live["close"])
        live["volume"] += 1
        self._live[key] = live
        return dict(live)


def make_feed():
    """Tenta MT5; se falhar (terminal não instalado/aberto), usa o DemoFeed."""
    try:
        if sys.platform == "darwin":      # Mac: pela ponte (backend/ponte.py)
            from .ponte import PonteFeed
            f = PonteFeed()
        else:
            f = MT5Feed()
        if f.connect():
            return f
    except Exception:  # pacote ausente ou erro no terminal
        pass
    return DemoFeed()
