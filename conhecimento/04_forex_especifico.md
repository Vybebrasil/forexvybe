# Forex: Aplicação das 3 Escolas ao Mercado de Câmbio

> O forex é o maior mercado do mundo (~US$ 7,5 tri/dia, BIS 2022). Funciona 24h por 5 dias, é descentralizado (OTC), alavancado e movido sobretudo por **diferencial de juros e fluxo macro**. Isso muda o peso de cada escola: aqui a **fundamentalista é macro pura** (não existe "balanço de empresa"), e a **técnica funciona bem nos pares líquidos** porque muitos participantes olham os mesmos níveis.

---

## 1. Mecânica básica

| Conceito | Definição | Exemplo |
|---|---|---|
| Par | Moeda base / moeda cotada | EUR/USD = 1,0850 → 1 euro vale 1,0850 dólar |
| Pip | Menor variação padrão | 0,0001 na maioria; **0,01 nos pares com JPY** |
| Pipette | 1/10 de pip | 5ª casa decimal |
| Lote padrão | 100.000 unidades da base | Mini = 10.000 · Micro = 1.000 |
| Valor do pip | Depende do par e do lote | EUR/USD, 1 lote ≈ US$ 10/pip |
| Spread | Ask − Bid | Custo principal; alarga em notícia e de madrugada |
| Swap (rollover) | Juros pagos/recebidos ao manter posição overnight | Positivo ao comprar a moeda de juro maior |
| Alavancagem | Exposição / margem | 1:30 (Europa, varejo) até 1:500 (offshore) |
| Margin call / stop out | Liquidação forçada por margem insuficiente | — |

**Cálculo de tamanho de posição em forex (regra do agente):**
```
Lotes = (Capital × %Risco) / (Stop_em_pips × Valor_do_pip_por_lote)
```
Exemplo: conta US$ 10.000, risco 1% (US$ 100), stop 25 pips no EUR/USD (US$ 10/pip/lote) → 100 / (25 × 10) = **0,40 lote**.

> **Alavancagem não é risco; o tamanho da posição é risco.** A alavancagem só define quanta margem fica presa. O agente dimensiona sempre pelo stop, nunca pela margem disponível.

---

## 2. Os pares e suas personalidades

**Majors (mais líquidos, menor spread):**
| Par | Apelido | Motores principais | Volatilidade média diária* |
|---|---|---|---|
| EUR/USD | Fiber | Fed x BCE, dados EUA/Zona do Euro | ~60–80 pips |
| USD/JPY | Gopher | Diferencial de juros EUA–Japão, rendimento do Treasury 10a, BoJ, risk-on/off | ~70–110 pips |
| GBP/USD | Cable | BoE, inflação UK, política | ~80–110 pips |
| USD/CHF | Swissie | Porto seguro, SNB | ~50–70 pips |
| AUD/USD | Aussie | China, minério, RBA, risk-on | ~50–80 pips |
| USD/CAD | Loonie | **Petróleo**, BoC | ~60–80 pips |
| NZD/USD | Kiwi | Laticínios, RBNZ, risk-on | ~45–70 pips |

**Crosses:** EUR/JPY, GBP/JPY ("Dragon", muito volátil), EUR/GBP (lento, range), AUD/JPY (termômetro de risk-on/off).
**Exóticos:** USD/BRL, USD/MXN, USD/TRY, USD/ZAR. Spread alto, gaps e risco político; **o agente evita no início**.
**Ouro (XAU/USD):** costuma estar junto nas plataformas de forex. Reage a juros reais, dólar e medo.

*\*Faixas aproximadas; o agente usa o ATR atual, não esta tabela.*

**Moedas de porto seguro (risk-off):** USD, JPY, CHF (e ouro).
**Moedas de risco (risk-on):** AUD, NZD, CAD, moedas emergentes.

---

## 3. Sessões de negociação (horário de Brasília, BRT = UTC−3)

| Sessão | Horário BRT (aprox.)** | Característica |
|---|---|---|
| Sydney/Tóquio (Ásia) | 19h–04h | Baixa volatilidade, ranges; JPY/AUD/NZD ativos |
| Londres | 04h–13h | **Maior volume**; rompimentos do range asiático; tendências do dia se formam |
| Nova York | 09h–18h | Dados dos EUA às 09h30/11h00 BRT; alta volatilidade |
| **Sobreposição Londres + NY** | **09h–13h** (10h–14h quando o hemisfério norte está no horário de inverno) | **Janela de ouro**: liquidez e movimento máximos |

**O horário de verão** nos EUA e na Europa desloca esses horários em ±1h ao longo do ano. **O agente deve calcular as sessões em UTC**, nunca fixas em BRT.

**Regras do agente por sessão:**
- Setups de rompimento: preferir abertura de Londres e de NY.
- Setups de reversão à média/range: sessão asiática (em pares asiáticos) ou fim de NY.
- **Evitar abrir posições** entre ~18h e 19h BRT (rollover): o spread explode.
- **Gap de fim de semana:** posição aberta na sexta carrega risco de gap na abertura de domingo.

---

## 4. Escola fundamentalista no forex = macro e bancos centrais

### 4.1 O motor nº 1: diferencial de juros
- O capital flui para onde o **juro real esperado** é maior. **A moeda se valoriza quando o mercado passa a esperar juros MAIS ALTOS daquele país** (mudança de expectativa, não o nível atual).
- Proxy prático: **spread entre títulos de 2 anos** dos dois países (ex: US2Y − DE2Y para o EUR/USD). Quando o spread se move, o par tende a acompanhar.
- **Ferramentas de expectativa:** CME FedWatch (probabilidades do Fed), OIS/futuros de juros de cada país.

### 4.2 Bancos centrais monitorados
| Banco | Moeda | Eventos |
|---|---|---|
| Fed (FOMC) | USD | Decisão, dot plot, ata, falas do presidente, Jackson Hole |
| BCE | EUR | Decisão + coletiva |
| BoJ | JPY | Decisão, controle da curva, **intervenção cambial** (risco de movimento de 300+ pips) |
| BoE | GBP | Decisão, votação do comitê (MPC) |
| SNB | CHF | Decisão; histórico de choques (jan/2015: −30% em minutos no EUR/CHF) |
| RBA / RBNZ / BoC | AUD / NZD / CAD | Decisão + statement |

**Tom do discurso:** hawkish (pró-aperto) fortalece a moeda e dovish (pró-afrouxamento) enfraquece. O agente classifica cada comunicado como **mais hawkish ou mais dovish do que o esperado**.

### 4.3 Dados de maior impacto
1. **Decisões de juros** (todos os BCs acima)
2. **CPI EUA** (core), **Payroll (NFP)**, PCE, ISM, vendas no varejo, jobless claims
3. CPI e PIB de Zona do Euro, UK, Japão, Austrália, Canadá
4. PMIs (S&P Global) de todas as economias
5. Emprego no Canadá e na Austrália (alto impacto local)

### 4.4 Outros fatores macro
- **Risk sentiment:** VIX, S&P 500 e rendimentos de títulos. Em risk-off, JPY/CHF/USD sobem e AUD/NZD caem.
- **Commodities:** petróleo ↔ CAD (inverso no USD/CAD); minério/China ↔ AUD; ouro ↔ CHF/AUD.
- **Carry trade:** comprar moeda de juro alto contra moeda de juro baixo e ganhar o swap. Funciona em calmaria e **desmonta violentamente** em pânico (ex: ago/2024, desmonte do carry no iene).
- **Posicionamento COT (CFTC, semanal):** posição de especuladores (non-commercial) em futuros de moedas. **Extremos de posicionamento são sinal contrarian.**
- **Intervenções** e riscos políticos/geopolíticos.

---

## 5. Escola grafista no forex

- Funciona **bem nos majors** por causa da liquidez e porque muitos participantes olham os mesmos níveis.
- **Níveis-chave de forex:** números redondos (1,1000, 150,00), máximas/mínimas do dia/semana anteriores, **range da sessão asiática**, pivôs diários (muito usados por bancos), abertura semanal/mensal.
- **Volume:** forex spot não tem volume centralizado. O tick volume da corretora é uma aproximação razoável. Para volume real, usar futuros de moeda na CME (6E, 6J, 6B...).
- **Setups clássicos de forex:**
  1. **London breakout:** rompimento do range asiático na abertura de Londres.
  2. **Pullback a favor da tendência diária** (H4/H1) com gatilho em M15.
  3. **Falso rompimento (stop hunt)** de máxima/mínima do dia anterior, um padrão muito recorrente em forex.
  4. **Reversão em pivô/nível redondo** quando o par já andou >100% do ATR diário.
- **Regra do ATR diário:** se o par já percorreu ~100% do ATR médio no dia, a probabilidade de continuação cai e o agente não persegue o movimento.

---

## 6. Escola probabilística no forex

**Edges com evidência em câmbio:**
| Edge | Evidência | Observação |
|---|---|---|
| Carry trade | Forte (décadas) | Caudas negativas severas: precisa de filtro de risk-off |
| Momentum / trend following em FX | Forte em horizonte de semanas–meses (CTAs) | Sofre em ranges longos |
| Value (PPP: paridade do poder de compra) | Funciona no longo prazo (anos) | Inútil para timing curto |
| Reversão intraday em ranges da sessão asiática | Moderada | Depende muito de custos |

**Correlação entre pares (gestão de exposição):**
- EUR/USD e GBP/USD: ρ ≈ +0,7 a +0,9. Comprar os dois é praticamente **a mesma aposta contra o dólar**.
- EUR/USD e USD/CHF: ρ ≈ −0,9. Comprar EUR/USD e vender USD/CHF **dobra** a exposição.
- **Regra do agente:** calcular a **exposição líquida por moeda** (ex: total long EUR, total short USD), não só por par. Limitar o risco total por moeda individual (ex: ≤ 2% do capital).

**Custos que o backtest DEVE incluir:**
- Spread realista por horário (alarga de madrugada e em notícias)
- Comissão (contas ECN: ~US$ 3–7 por lote ida e volta)
- **Swap** em posições overnight
- Slippage em rompimentos e notícias

---

## 7. Riscos específicos de forex (o guardião precisa conhecer)

1. **Alavancagem excessiva:** a principal causa de quebra do varejo. A ESMA exige que corretoras europeias divulguem que **~70–80% das contas de varejo perdem dinheiro** em CFDs/forex.
2. **Gap e slippage em notícia:** o stop pode ser executado muito além do preço (choque do SNB em 2015 quebrou corretoras).
3. **Risco de contraparte / corretora:** forex é OTC. Operar com corretora **regulada por órgão de primeira linha** (FCA-UK, ASIC-AU, CySEC-EU, NFA/CFTC-EUA). **No Brasil, a CVM não autoriza corretoras de forex de varejo oferecendo esse serviço a brasileiros**; as que atuam são estrangeiras, então verifique regulação, proteção de saldo negativo e segregação de fundos.
4. **Market maker x ECN/STP:** em market maker a corretora é a contraparte do seu trade. Preferir ECN/STP com spreads e execução transparentes.
5. **Fim de semana e feriados:** liquidez baixa, gaps.
6. **Tributação no Brasil:** ganhos em conta no exterior seguem as regras de aplicações financeiras no exterior (Lei 14.754/2023). Consultar um contador.

---

## 8. Checklist forex do agente (complementa os checklists das escolas)

```
par:                    EUR/USD
sessao_atual:           Ásia | Londres | NY | Overlap | Rollover(bloqueio)
spread_atual:           X pips (vs. normal Y) → OK | ALARGADO(bloqueio)
atr_diario / percorrido: Z pips / W% do ATR
diferencial_juros:      tendência do spread 2a → favorece base | cotada
tom_bcs:                base hawkish/dovish  x  cotada hawkish/dovish
risk_sentiment:         risk-on | risk-off
cot:                    posicionamento especulativo (extremo? sim/não)
eventos_<24h:           [evento, moeda, horário UTC, impacto]
exposicao_por_moeda:    {USD: -1,2%, EUR: +0,8%, ...} após o trade
swap_diario:            +/− X por lote
tamanho:                N lotes (risco X% → stop S pips)
```
