# Escola Grafista (Análise Técnica)

> Premissa: o preço desconta tudo; o preço se move em tendências; a história se repete porque o comportamento humano se repete.
> Referências-base: Charles Dow, Edwards & Magee, John Murphy (*Technical Analysis of the Financial Markets*), Steve Nison (candlesticks), Richard Wyckoff, Al Brooks (price action), Larry Williams, Alexander Elder (*Trading for a Living*), Mark Minervini e William O'Neil (momentum/CANSLIM), Linda Raschke.

---

## 1. Estrutura de mercado (a base de tudo)

**Teoria de Dow (simplificada para uso operacional):**
- **Tendência de alta** = topos e fundos ascendentes (HH + HL).
- **Tendência de baixa** = topos e fundos descendentes (LH + LL).
- **Lateral** = topos e fundos sem progressão clara.
- Uma tendência está vigente até que um sinal claro de reversão apareça: na alta, perde o último fundo relevante; na baixa, rompe o último topo relevante.
- O volume deve **confirmar** a tendência: sobe a favor do movimento e cai nas correções.

**Múltiplos tempos gráficos (Elder, Triple Screen):**
- **Tempo maior** (ex: diário) define a **direção**: só opero a favor dela.
- **Tempo intermediário** (ex: 60min) define a **zona** onde entrar (correção/pullback).
- **Tempo menor** (ex: 5–15min) define o **gatilho** de entrada.
- Regra: o fator de multiplicação entre tempos fica em ~4x a 6x.

**Regra do agente:** antes de qualquer sinal, classificar o regime em cada tempo gráfico: `ALTA | BAIXA | LATERAL`. Sinais contra a tendência do tempo maior recebem peso reduzido ou são vetados.

---

## 2. Suporte, resistência e zonas

- Suporte/resistência são **zonas**, não linhas exatas. Tolerância típica: 0,5–1 ATR.
- Quanto mais toques, mais **relevante** a zona, mas também mais **enfraquecida** (ordens vão sendo consumidas).
- **Inversão de polaridade:** resistência rompida vira suporte, e o contrário também vale. O reteste é um dos setups mais confiáveis.
- Níveis de maior peso: máximas/mínimas do dia, semana e mês anteriores; números redondos; gaps não fechados; VWAP; POC (point of control) de volume.
- **Volume Profile:** HVN (alto volume) funciona como ímã e zona de aceitação. LVN (baixo volume) é zona de rejeição, onde o preço atravessa rápido.

---

## 3. Padrões gráficos clássicos

| Padrão | Tipo | Confirmação | Alvo projetado |
|---|---|---|---|
| OCO / OCOI (ombro-cabeça-ombro) | Reversão | Rompimento da linha de pescoço com volume | Altura da cabeça até o pescoço, projetada do rompimento |
| Topo/Fundo duplo | Reversão | Rompimento do vale/pico intermediário | Altura do padrão |
| Triângulo ascendente/descendente | Continuação (geralmente) | Rompimento do lado plano | Altura da base do triângulo |
| Triângulo simétrico | Neutro | Rompimento de qualquer lado com volume | Altura da base |
| Bandeira / Flâmula | Continuação | Rompimento na direção do mastro | Tamanho do mastro |
| Cunha | Reversão (contra a inclinação) | Rompimento da linha | Início da cunha |
| Retângulo | Continuação/indefinido | Rompimento com fechamento fora | Altura do retângulo |
| Xícara com alça (O'Neil) | Continuação de alta | Rompimento da alça com volume >40–50% da média | Profundidade da xícara |
| VCP (Minervini) | Continuação | Contrações sucessivas de volatilidade + rompimento com volume | Trend-following, sem alvo fixo |

**Regras críticas:**
- Padrão **não confirmado não é padrão**. Esperar o fechamento além do nível.
- **Falso rompimento** (bull/bear trap) é um sinal forte por si só: preço rompe, não sustenta e volta. Muitas vezes gera movimento rápido no sentido oposto.
- Padrões têm taxas de acerto **modestas** (Bulkowski: tipicamente 40–70% dependendo do padrão e do contexto). O valor está na **assimetria risco/retorno**, não no acerto.

---

## 4. Candlesticks (Nison)

Sinais só têm valor **em contexto** (em zona de S/R, após movimento estendido).

- **Reversão de alta:** martelo, engolfo de alta, piercing line, estrela da manhã, harami de alta, martelo invertido em fundo.
- **Reversão de baixa:** estrela cadente, engolfo de baixa, nuvem negra, estrela da tarde, enforcado em topo.
- **Indecisão:** doji, pião (spinning top).
- **Força:** marubozu (corpo cheio, sem sombras).
- **Leitura de sombra:** sombra longa mostra rejeição daquele preço. Sombra inferior longa em suporte indica compradores defendendo o nível.

---

## 5. Price Action (Al Brooks / Wyckoff)

**Wyckoff, ciclo de mercado:**
1. **Acumulação** (lateral após queda, com smart money comprando): Spring (falso rompimento do fundo) seguido de teste e depois Sign of Strength.
2. **Markup** (alta).
3. **Distribuição** (lateral após alta): Upthrust (falso rompimento do topo) seguido de Sign of Weakness.
4. **Markdown** (baixa).

**Leis de Wyckoff:** oferta x demanda; causa e efeito (o tamanho da lateralização projeta o tamanho do movimento); esforço x resultado (muito volume com pouco deslocamento indica absorção e possível reversão).

**Al Brooks, conceitos-chave:**
- Todo mercado está em **tendência** ou em **trading range**. ~80% das tentativas de romper um range falham.
- **Sempre na direção (always in):** em cada momento, há um lado que controla.
- **Pullback de 2 pernas** (H2/L2) é a entrada clássica a favor da tendência.
- **Barra de sinal + barra de entrada:** entrar no rompimento da máxima/mínima da barra de sinal.

---

## 6. Indicadores (use poucos e saiba o que cada um mede)

| Categoria | Indicador | Uso operacional | Armadilha |
|---|---|---|---|
| Tendência | MMs 9/21 (curto), 50/200 (longo); EMA | Direção e suporte dinâmico; cruzamento 50/200 (golden/death cross) | Atrasam; geram whipsaw em lateral |
| Tendência | ADX (14) | ADX > 25 = tendência; < 20 = lateral. Filtro de regime | Não diz direção sozinho (usar +DI/−DI) |
| Momento | IFR/RSI (14) | >70/<30 sobrecompra/sobrevenda **só em lateral**; em tendência, RSI fica 40–80 (alta) / 20–60 (baixa) | Vender só porque "está sobrecomprado" numa tendência forte |
| Momento | MACD (12,26,9) | Cruzamento de linhas, histograma, **divergências** | Atrasado; divergência pode durar muito |
| Momento | Estocástico | Timing de entrada em pullbacks | Muito ruído |
| Volatilidade | ATR (14) | **Dimensionamento de stop e de posição** (o mais útil de todos) | Não indica direção |
| Volatilidade | Bandas de Bollinger (20,2) | Squeeze (estreitamento) antecede expansão; "andar na banda" em tendência | Toque na banda não é sinal de reversão |
| Volume | OBV, VWAP, Volume Profile | Confirmação; VWAP é referência institucional intraday | — |
| Fibonacci | Retrações 38,2/50/61,8%; extensões 127/161,8% | Zonas de pullback e alvos | Funciona por confluência, não isolado |

**Divergências (sinal antecedente):**
- **Divergência de baixa:** preço faz topo mais alto e o indicador faz topo mais baixo, indicando perda de força.
- **Divergência de alta:** preço faz fundo mais baixo e o indicador faz fundo mais alto.
- **Divergência oculta:** sinal de continuação da tendência.

---

## 7. Setups operacionais clássicos (codificáveis)

1. **Pullback na média (trend following):** tendência de alta (preço > MM50 > MM200, ADX>20) com correção até a MM21 ou EMA20 e candle de reversão. Stop abaixo do fundo da correção, alvo no topo anterior ou trailing.
2. **Rompimento com volume:** consolidação (Bollinger estreito / ATR baixo) seguida de fechamento além da resistência com volume > 1,5x a média. Stop dentro do range.
3. **Falso rompimento (fade):** rompimento de máxima/mínima relevante que fecha de volta para dentro do range. Entrada contra, stop além do pavio.
4. **Reteste de polaridade:** resistência rompida, preço volta, testa como suporte e segura.
5. **9.1 / 9.2 (Larry Williams, popular na B3):** viradas da MME9 como gatilho.
6. **Opening Range Breakout (intraday):** rompimento da máxima/mínima dos primeiros 15–30min.
7. **Reversão à VWAP (intraday):** afastamento extremo da VWAP (>2 desvios) em dia sem tendência.

---

## 8. O que a escola grafista NÃO faz bem (o agente precisa saber)

- É **subjetiva**: dois grafistas desenham linhas diferentes. **Solução:** codificar regras objetivas (pivôs por fractal, zonas por ATR).
- Muitos padrões **não sobrevivem a backtest rigoroso** com custos. **Solução:** validar cada setup com a escola probabilística antes de operar.
- Falha em **eventos de notícia** (gap): o stop técnico não protege. **Solução:** filtro da escola fundamentalista (calendário econômico).

---

## 9. Checklist grafista do agente (output por ativo)

```
regime_tempo_maior:   ALTA | BAIXA | LATERAL
regime_tempo_medio:   ALTA | BAIXA | LATERAL
adx:                  valor + leitura
zonas_proximas:       [suportes], [resistências] (com distância em ATR)
padrao_detectado:     nome + status (formando | confirmado | falhou)
setup_ativo:          nome do setup + gatilho
divergencias:         sim/não + qual
volume:               confirma | não confirma
stop_tecnico:         preço (estrutura ± buffer de ATR)
alvo_tecnico:         preço(s)
r_multiplo:           (alvo - entrada) / (entrada - stop)
score_grafista:       -100 a +100
```
