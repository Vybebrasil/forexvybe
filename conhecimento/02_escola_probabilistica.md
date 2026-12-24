# Escola Probabilística (Quantitativa / Estatística)

> Premissa: nenhum trade isolado importa; o que importa é a **distribuição de resultados** de uma regra aplicada centenas de vezes. Você não prevê o mercado: você explora uma **vantagem estatística (edge)** e sobrevive à variância.
> Referências-base: Ed Thorp (*Beat the Market*, critério de Kelly), Jim Simons / Renaissance, Van K. Tharp (*Trade Your Way to Financial Freedom*, R-múltiplos, expectativa), Ralph Vince (position sizing), Nassim Taleb (*Fooled by Randomness*, caudas gordas), Ernest Chan (*Quantitative Trading*), Marcos López de Prado (*Advances in Financial Machine Learning*), Annie Duke (*Thinking in Bets*), Curtis Faith / Turtle Traders, Robert Carver (*Systematic Trading*).

---

## 1. Expectativa matemática: a única pergunta que importa

```
E = (Taxa_Acerto × Ganho_Médio) − (Taxa_Erro × Perda_Média)
```

Em **R-múltiplos** (Tharp), onde 1R = valor arriscado no trade (entrada − stop):

```
Expectativa(R) = (WinRate × AvgWin_R) − (LossRate × AvgLoss_R)
```

**Exemplos:**
| Sistema | Acerto | Ganho médio | Perda média | Expectativa |
|---|---|---|---|---|
| A (scalper) | 70% | 0,5R | 1R | 0,7×0,5 − 0,3×1 = **+0,05R** (frágil: custos matam) |
| B (trend follower) | 35% | 3R | 1R | 0,35×3 − 0,65×1 = **+0,40R** |
| C ("acerta muito") | 85% | 0,2R | 1,5R | 0,17 − 0,225 = **−0,055R** (quebra) |

**Lições:**
- Taxa de acerto **sozinha não significa nada**.
- **Payoff mínimo** para breakeven: `Payoff_min = (1 − WinRate) / WinRate`. Com 40% de acerto, precisa de payoff > 1,5.
- **Custos** (corretagem, emolumentos, slippage, spread, impostos) entram na conta **sempre**. Um edge de +0,05R morre com 0,06R de custo.

**SQN (System Quality Number, Tharp):** `SQN = √N × média(R) / desvio(R)`. Valores 1,6–2 = fraco/ok; 2–3 = bom; 3–5 = excelente; >7 = desconfie (provável overfitting).

---

## 2. Gestão de risco e dimensionamento de posição (onde os profissionais realmente ganham)

**Regra de risco fixo fracionário (padrão da indústria):**
```
Tamanho_posição = (Capital × %Risco) / (Entrada − Stop)
```
- %Risco por trade: **0,5% a 2%** do capital. Profissionais em geral ficam em 0,25–1%.
- O stop é definido pela **estrutura técnica / ATR**, e o tamanho da posição se ajusta a ele. Nunca o contrário.

**Critério de Kelly:**
```
f* = W − (1 − W) / R      (W = taxa de acerto, R = payoff)
```
- Kelly cheio é **agressivo demais** (drawdowns de 50%+ são normais). Use **¼ a ½ Kelly**.
- Kelly depende de estimar W e R **corretamente**. Erro de estimativa + Kelly cheio = ruína.

**Risco de ruína:** a probabilidade de chegar a um drawdown que encerra a operação. Cresce exponencialmente com o %risco por trade.

**Matemática da recuperação (assimetria das perdas):**
| Perda | Ganho necessário para voltar |
|---|---|
| 10% | 11% |
| 20% | 25% |
| 30% | 43% |
| 50% | 100% |
| 75% | 300% |

**Sequências de perdas são normais.** Com 40% de acerto, a probabilidade de 10 perdas seguidas em 500 trades é alta (≈ 60%+). O sistema precisa aguentar isso **psicológica e financeiramente**.

**Limites de risco do agente (circuit breakers):**
- Perda diária máxima: ex. 2–3% → para de operar no dia.
- Perda semanal máxima: ex. 5%.
- Drawdown máximo do sistema: ex. 15–20% → suspende e reavalia.
- Exposição correlacionada: ativos com correlação > 0,7 contam como **uma** posição para fins de risco.
- Risco total aberto (heat): ex. máximo 5–6% somando todos os stops.

---

## 3. Distribuições, volatilidade e caudas

- Retornos **não são normais**: têm **caudas gordas** (curtose alta) e assimetria. Eventos de "6 sigma" acontecem com frequência muito maior que a curva normal prevê (Taleb, Mandelbrot).
- **Volatilidade se agrupa** (clustering): dias voláteis vêm em sequência (modelos GARCH).
- **Volatilidade é mais previsível que direção.** Isso é ouro para sizing e para opções.
- **Volatility targeting:** ajustar o tamanho da posição para manter a volatilidade da carteira constante (ex: 10–15% ao ano). Em vol alta, posição menor.
- **VaR / CVaR (Expected Shortfall):** CVaR é superior porque mede a média das perdas **além** do VaR.

---

## 4. Tipos de edge que sobrevivem a estudo acadêmico

| Edge | Descrição | Evidência | Quando falha |
|---|---|---|---|
| **Momentum de série temporal (trend following)** | Ativo que subiu nos últimos 3–12 meses tende a continuar | Forte, décadas e várias classes de ativos (Moskowitz, Ooi, Pedersen 2012) | Reversões bruscas, mercados laterais longos |
| **Momentum cross-sectional** | Comprar os vencedores relativos e vender os perdedores | Forte (Jegadeesh & Titman 1993) | "Momentum crashes" após fundos de mercado |
| **Reversão à média de curto prazo** | Excessos de 1–5 dias tendem a corrigir (ex: RSI(2) de Connors) | Moderada, mais forte em índices | Tendências fortes, crises |
| **Value / Quality / Low-vol** | Fatores (Fama-French, AQR) | Forte no longo prazo | Longos períodos de underperformance |
| **Carry** | Ganhar diferencial de juros (moedas, futuros) | Forte | Crises de risk-off (unwind violento) |
| **Sazonalidade** | Efeito virada de mês, pré-feriado, "Sell in May" | Fraca/moderada, instável | Muito arbitrada |
| **Pós-anúncio de resultado (PEAD)** | Preço continua derivando na direção da surpresa | Forte e documentada | Ver escola fundamentalista |
| **Prêmio de risco de volatilidade** | Volatilidade implícita > realizada na média (vender opções) | Forte | **Caudas: perdas catastróficas** |

---

## 5. Backtesting sério (o filtro anti-ilusão)

**Pecados capitais do backtest:**
1. **Overfitting / data snooping:** testar 1.000 combinações de parâmetros e escolher a melhor. Sempre vai existir uma que "funcionou" por acaso.
2. **Look-ahead bias:** usar informação que não existia no momento (ex: fechamento do candle para entrar no próprio candle).
3. **Survivorship bias:** testar só com ações que existem hoje (as que faliram sumiram da base).
4. **Ignorar custos e slippage.**
5. **Amostra pequena:** < 100 trades tem pouca significância estatística. Ideal: 300+.
6. **Um só regime de mercado:** testar só em bull market.

**Protocolo do agente para validar qualquer estratégia:**
1. Hipótese **com lógica econômica** antes de testar (por que esse edge deveria existir? quem está do outro lado perdendo?).
2. Separar dados: **in-sample (60%) / out-of-sample (20%) / holdout final (20%)**, sem tocar no holdout até o fim.
3. **Walk-forward analysis:** otimizar numa janela, testar na seguinte, rolar a janela.
4. **Robustez de parâmetros:** o resultado deve ser bom numa **vizinhança** de parâmetros (platô), não num pico isolado. Se MM20 funciona e MM19/MM21 não, é ruído.
5. **Monte Carlo:** embaralhar a ordem dos trades 10.000x para obter a distribuição de drawdowns e o pior caso realista.
6. **Deflated Sharpe Ratio (López de Prado):** corrige o Sharpe pelo número de testes feitos.
7. **Paper trading / forward test** de pelo menos 1–3 meses antes de capital real.
8. Capital real começa **pequeno** e escala gradualmente.

**Métricas obrigatórias no relatório:**
CAGR, Sharpe, Sortino, Calmar (CAGR/MaxDD), Max Drawdown, duração do drawdown, Profit Factor (>1,3 bom; >2 desconfiar), expectativa em R, nº de trades, % exposição ao mercado, MAE/MFE (máxima excursão adversa/favorável: calibra stops e alvos).

---

## 6. Pensamento probabilístico e vieses (Kahneman, Annie Duke)

- **Resulting:** julgar a decisão pelo resultado. Uma boa decisão pode perder e uma ruim pode ganhar. Avaliar o **processo**.
- **Pensar em apostas:** toda entrada é uma aposta com probabilidade e payoff estimados, não uma "certeza".
- **Atualização bayesiana:** começar de uma taxa-base (prior) e ajustar com evidência nova, em vez de mudar de opinião a cada candle.
- **Vieses a neutralizar (o agente é imune a emoção, mas pode herdar vieses do design):**
  - Viés de confirmação (procurar só sinais que concordam)
  - Aversão à perda / disposition effect (segurar perdedores, vender vencedores cedo)
  - Recency bias (supervalorizar os últimos trades)
  - Gambler's fallacy ("já perdeu 5, agora vai ganhar")
  - Excesso de confiança após sequência de ganhos (aumentar risco)

---

## 7. Detecção de regime de mercado

Estratégias funcionam em regimes específicos. O agente deve classificar o regime:
- **Tendência x reversão:** ADX, Hurst exponent (H > 0,5 = tendência persistente; H < 0,5 = reversão à média), eficiência de Kaufman.
- **Volatilidade:** ATR percentil (vs. últimos 252 dias), VIX / VXEWZ.
- **Risk-on x risk-off:** correlações entre ativos, dólar, juros, spreads de crédito.
- Métodos avançados: Hidden Markov Models, clustering.

**Regra:** cada estratégia do agente declara em qual regime opera e é **desligada** fora dele.

---

## 8. Checklist probabilístico do agente (output por sinal)

```
estrategia:            nome
regime_atual:          tendência | reversão | alta_vol | baixa_vol
estrategia_valida_no_regime: sim/não
expectativa_historica: +X.XR (n trades, período)
win_rate / payoff:     XX% / X.X
prob_estimada_sinal:   XX% (calibrada)
tamanho_posicao:       N unidades (risco = X% do capital)
heat_total_apos_trade: X%
correlacao_com_abertas: max ρ
circuit_breakers:      OK | BLOQUEADO (motivo)
score_probabilistico:  -100 a +100
```
