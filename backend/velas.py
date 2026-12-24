"""Velas guardadas no Mac (dados/velas): o que já veio do MT5 uma vez não é baixado de novo, nem depois de reiniciar.

O MT5 atende um pedido por vez e para tudo enquanto baixa histórico antigo. Por isso:
- par já guardado: só as últimas velas são pedidas, e conferidas com as guardadas (se não baterem, busca tudo de novo);
- o que falta vem em pedaços que se ajustam para durar menos de 1 segundo, com folga entre eles;
- `completar` faz isso em segundo plano, e para enquanto a boleta estiver enviando uma ordem.
"""
from __future__ import annotations

import os
import re
import struct
import threading
import time
from contextlib import contextmanager
from pathlib import Path

T = 60                                   # bytes de uma vela (MqlRates): hora + abre, máx, mín, fecha = 40 primeiros
CAB = struct.Struct("<4sdd")             # marca, hora da última busca, hora da última conferência completa
PASTA = Path(__file__).resolve().parent.parent / "dados" / "velas"
FRESCO_S = 0.8                           # duas leituras seguidas usam a mesma resposta
CONFERE_S = 12 * 3600                    # de tempos em tempos troca tudo: a corretora pode ter corrigido o passado
# (primeiro pedaço, maior pedaço). Baixar 30 dias de histórico leva ~1 s em qualquer tempo gráfico: medido em 16/12/2026
PASSO = {30: (1000, 3000), 60: (500, 2000), 240: (120, 500), 1440: (25, 100), 10080: (5, 20)}
PASSO_PADRAO = (1000, 5000)
LENTO_S, VOLTA_S = 6.0, 1800              # pedaço que segurou o MT5 mais que isso: esse histórico só volta a ser pedido mais tarde


def _hora(b: bytes, i: int) -> int:
    return struct.unpack_from("<q", b, i * T)[0]


def juntar(velho: bytes, novo: bytes) -> bytes | None:
    """Encaixa as velas novas no fim das guardadas. None se não encaixam (buraco, ou o passado mudou)."""
    n, m = len(velho) // T, len(novo) // T
    if not n or not m:
        return None
    t0, a, z = _hora(novo, 0), 0, n
    while a < z:
        k = (a + z) // 2
        if _hora(velho, k) < t0:
            a = k + 1
        else:
            z = k
    iguais = n - 1 - a                   # a última guardada ainda podia estar aberta: não entra na conferência
    if iguais < 1 or iguais >= m:
        return None
    if any(velho[(a + k) * T:(a + k) * T + 40] != novo[k * T:k * T + 40] for k in range(iguais)):
        return None
    return velho[:a * T] + novo


class Serie:
    def __init__(self, s: str, minutos: int) -> None:
        self.s, self.m, self.v, self.trava = s, minutos, b"", threading.Lock()
        self.busca = self.inteira = 0.0  # relógio de parede: valem depois de reiniciar
        self.fresco = self.fim = self.salvo = -1e9
        self.adiado = 0.0                # até quando o segundo plano deixa esta série quieta
        self.passo, self.passo_max = PASSO.get(minutos, PASSO_PADRAO)
        self.passo_min = max(5, self.passo // 2)

    def __len__(self) -> int:
        return len(self.v) // T

    @property
    def acabou(self) -> bool:            # a corretora não tem mais velas antigas que estas
        return time.monotonic() - self.fim < 3600


class Cofre:
    def __init__(self, pede, pasta: Path = PASTA) -> None:
        """pede(símbolo, minutos, quantidade) -> bytes ou None"""
        self._pede, self._pasta = pede, pasta
        self._series: dict[tuple, Serie] = {}
        self._l = threading.Lock()
        self._fila: list[tuple] = []
        self._tem_fila = threading.Event()
        self._trab = None
        self.pausar = lambda: False
        self.abrindo, self.usado = 0, -1e9      # gráficos sendo montados agora e quando foi o último

    # ------------------------------------------------------------ disco
    def _arq(self, g: Serie) -> Path:
        return self._pasta / f"{re.sub(r'[^A-Za-z0-9._-]', '_', g.s)}_{g.m}.bin"

    def serie(self, s: str, m: int) -> Serie:
        with self._l:
            g = self._series.get((s, m))
            if g is None:
                g = Serie(s, m)
                try:
                    b = self._arq(g).read_bytes()
                    marca, busca, inteira = CAB.unpack_from(b)
                    if marca == b"VEL1" and (len(b) - CAB.size) % T == 0:
                        g.v, g.busca, g.inteira = b[CAB.size:], busca, inteira
                except (OSError, struct.error):
                    pass
                self._series[(s, m)] = g
            return g

    def _salva(self, g: Serie) -> None:
        g.salvo = time.monotonic()
        try:
            self._pasta.mkdir(parents=True, exist_ok=True)
            a = self._arq(g)
            tmp = a.with_suffix(f".{os.getpid()}.tmp")
            tmp.write_bytes(CAB.pack(b"VEL1", g.busca, g.inteira) + g.v)
            os.replace(tmp, a)
        except OSError:                  # sem disco, segue só com a memória
            pass

    # ------------------------------------------------------------ MT5
    def _tudo(self, g: Serie, n: int) -> bool:
        b = self._pede(g.s, g.m, n)
        if not b or len(b) % T:
            return False
        if len(b) // T < n:
            g.fim = time.monotonic()
        g.v, g.fresco = b, time.monotonic()
        g.busca = g.inteira = time.time()
        self._salva(g)
        return True

    def cresce(self, s: str, m: int, qtd: int) -> bool:
        """Um pedaço a mais de passado. True se deu certo (ou se já tinha)."""
        g = self.serie(s, m)
        with g.trava:
            n = len(g)
            if n >= qtd or g.acabou:
                return True
            t = time.monotonic()
            if not self._tudo(g, min(qtd, n + g.passo)):
                g.passo = max(g.passo_min, g.passo // 2)
                return False
            d = time.monotonic() - t
            g.passo = min(g.passo_max, g.passo * 2) if d < 0.15 else max(g.passo_min, g.passo // 2) if d > 1.5 else g.passo
            return True

    def _refresca(self, g: Serie) -> bool:
        with g.trava:
            if time.monotonic() - g.fresco < FRESCO_S:
                return True
            if time.time() - g.inteira > CONFERE_S:
                return self._tudo(g, len(g))
            n = int(max(0.0, time.time() - g.busca) / (g.m * 60)) + 4
            if n >= len(g):
                return self._tudo(g, len(g))
            b = self._pede(g.s, g.m, n)
            if not b or len(b) % T:
                return False
            v = juntar(g.v, b)
            if v is None:
                return self._tudo(g, len(g))
            g.v, g.busca, g.fresco = v, time.time(), time.monotonic()
            if g.fresco - g.salvo > 600:
                self._salva(g)
            return True

    def ler(self, s: str, m: int, qtd: int) -> bytes | None:
        g = self.serie(s, m)
        while len(g) < qtd and not g.acabou:
            t = time.monotonic()
            if not self.cresce(s, m, qtd):
                return None
            if len(g) < qtd:
                time.sleep(min(1.0, 0.05 + (time.monotonic() - t) * 0.5))      # a boleta e os preços passam no meio
        return g.v[-qtd * T:] if len(g) and self._refresca(g) else None

    # ------------------------------------------------------------ segundo plano
    def falta(self, s: str, m: int, qtd: int) -> bool:
        g = self.serie(s, m)
        return len(g) < qtd and not g.acabou

    def completar(self, s: str, m: int, qtd: int) -> None:
        """O último par pedido passa na frente. Dentro dele, o diário primeiro (traz junto o passado do H1 e do H4) e o semanal por último."""
        if time.monotonic() < self.serie(s, m).adiado:
            return
        with self._l:
            meu = [x for x in self._fila if x[0] == s and x[1] != m] + [(s, m, qtd)]
            self._fila = [x for x in self._fila if x[0] != s] + sorted(meu, key=lambda x: 0 if x[1] > 1440 else x[1])
            if not self._trab:
                self._trab = threading.Thread(target=self._trabalha, daemon=True)
                self._trab.start()
        self._tem_fila.set()

    @contextmanager
    def frente(self):
        """Enquanto um gráfico é montado, o segundo plano espera."""
        with self._l:
            self.abrindo += 1
        try:
            yield
        finally:
            with self._l:
                self.abrindo -= 1
                self.usado = time.monotonic()

    def ocupado(self) -> bool:
        return bool(self._fila)

    def _trabalha(self) -> None:
        erros: dict[tuple, int] = {}
        while True:
            with self._l:
                x = self._fila[-1] if self._fila else None
                if x is None:
                    self._tem_fila.clear()
            if x is None:
                self._tem_fila.wait()
                continue
            if self.pausar() or self.abrindo > 0 or time.monotonic() - self.usado < 0.5:      # boleta e gráfico vêm primeiro
                time.sleep(0.1)
                continue
            t = time.monotonic()
            try:
                ok = self.cresce(*x)
            except Exception as e:
                print("[velas]", x[0], type(e).__name__)
                ok = False
            erros[x] = 0 if ok else erros.get(x, 0) + 1
            d = time.monotonic() - t
            if d > LENTO_S:
                self.serie(x[0], x[1]).adiado = time.monotonic() + VOLTA_S
            if not self.falta(*x) or erros[x] >= 5 or d > LENTO_S:
                erros.pop(x, None)
                with self._l:
                    if x in self._fila:
                        self._fila.remove(x)
            # o MT5 não respondeu: recua em vez de insistir. Respondeu: ele fica livre 4 vezes o tempo que ocupou
            time.sleep(15 if not ok else min(30.0, 0.15 + d * 4))
