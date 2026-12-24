# 07 — Pesquisa de técnicas para os operadores virtuais

> Data da pesquisa: 2026-11-15. Contexto: paper trading em MT5, conta Tickmill Raw, custo ≈ 0,8 pip ida+volta nos majors.
> Legenda: **[FATO]** = encontrado em fonte citada; **[INFERÊNCIA]** = conclusão/sugestão nossa, não testada.
> Fontes de fórum/vendedor são marcadas como secundárias. Nada aqui é recomendação de investimento.

---

## 1. Al Brooks — Price Action

### (a) Regras codificáveis
- **Contexto "Always In" (AI)** [FATO, conceito do curso]: a cada barra, classificar o mercado como AI-long, AI-short ou lateral (trading range). Proxy codificável [INFERÊNCIA]: AI-long se as 2–3 últimas barras de tendência fortes (corpo ≥ 60% do range, fechando perto da máxima) romperam uma swing high e o preço está acima da EMA20; simétrico para short.
- **H1/H2 (compra) / L1/L2 (venda)** [FATO]: em tendência de alta, um pullback cuja barra faz máxima acima da máxima da barra anterior = H1; a segunda tentativa após nova perna de baixa = H2. L1/L2 é o espelho. H2/L2 = "segunda entrada", que encerra um pullback de duas pernas.
  - Entrada: stop 1 tick acima da máxima da barra de sinal (H2) / abaixo da mínima (L2).
  - Stop: 1 tick além do extremo oposto da barra de sinal (ou do pullback, versão swing).
  - Alvo: swing = ≥ 2× o risco ou teste da extremidade da tendência; scalp = 1× risco.
  - Filtro: só a favor do AI; preferir H2 perto da EMA20 ("20-gap" evitar se muitos bares longe da média).
- **Barra de sinal de qualidade** [FATO, descrição Brooks]: barra de reversão com corpo na direção do trade, fechamento perto do extremo, cauda contrária pequena, sem sobreposição excessiva com barras anteriores, tamanho não exagerado (barra gigante = stop grande, trader's equation pior).
- **Rompimentos e o "80%"** [FATO, fórum do curso, secundário]: em trading range, cerca de 80% das *tentativas* de rompimento falham (normalmente em 1–5 barras); um rompimento *confirmado* (fechamento fora + barra de follow-through) falha perto de 50%. Em tendência, o mercado tende a continuar (~80%). Regra derivada: em range, "fade" de rompimento sem follow-through; em tendência, comprar/vender pullback.
- **Cunha (wedge) / 3 pushes** [FATO]: três pernas com momentum decrescente → reversão costuma ter ≥ 2 pernas, com alvo inicial no início da cunha. **Final flag**: flag horizontal tardia numa tendência esgotada cujo rompimento falha → reversão.
- **Measured move** [FATO]: alvo = altura da perna 1 projetada a partir do fim do pullback (AB = CD), ou altura do range projetada no rompimento; fórum cita ~60% de chance de um rompimento forte atingir o MM.
- **Trader's equation** [FATO]: P(ganho)×ganho médio > P(perda)×perda média. Swing típico: ~40% de acerto com alvo ≥ 2× risco ("40–60 rule"). Scalp com risco 2× alvo precisa de ~67% só para empatar.
- **Scalp vs swing** [FATO]: Brooks diz que a maioria (e especialmente iniciantes) deve operar swing, não scalp; 1–2 swings por dia.
- **Timeframe** [FATO]: gráfico de 5 min do E-mini S&P. [INFERÊNCIA] Em FX o equivalente mais próximo é M5 em EURUSD durante Londres/NY; fora desses horários o mercado é lateral e de baixa qualidade.
- **Setups de maior probabilidade citados** [FATO, síntese do material]: H2/L2 a favor de tendência forte perto da EMA20; segunda entrada em reversão (major trend reversal) após quebra de linha de tendência + teste do extremo; falha de rompimento em range.

### (b) Evidência
- [FATO] Não há estudo acadêmico independente validando as probabilidades de Brooks; os números (40%, 60%, 80%) são estimativas discricionárias dele. Fóruns do próprio curso discordam sobre exatamente o que conta como "tentativa".
- [INFERÊNCIA] Com stops de 3–8 pips em M5, 0,8 pip de custo consome 10–25% do risco por trade: scalps 1:1 provavelmente não sobrevivem a custos; swings 2:1 têm margem.

### (c) Armadilhas
- Codificar "contexto" é a parte mais difícil; a mesma figura H2 tem resultado oposto em tendência vs range.
- Muita liberdade de interpretação → overfitting fácil se ajustarmos definições depois de ver os resultados.
- Barra de sinal em M5 de FX tem muito ruído fora do horário de liquidez.

### (d) Melhorias testáveis (sem overfitting)
1. Fixar *a priori* uma definição única de AI (EMA20 + estrutura de swings) e testar H2/L2 **apenas** a favor dele, com alvo fixo 2R. Uma única configuração, sem otimizar.
2. Comparar alvo 1R vs 2R vs measured move com o mesmo conjunto de entradas (3 variantes, pré-declaradas).
3. Filtro de sessão: só 07:00–16:00 UTC.

---

## 2. London Open / rompimento do range asiático

### (a) Regras mais comuns
- [FATO, fontes secundárias] Range asiático: máxima/mínima entre 00:00 e 06:00 UTC (variantes: 23:00–07:00 UTC ou 00:00–07:00).
- Entrada: ordem stop alguns pips acima da máxima / abaixo da mínima, válida 07:00–11:00 UTC; OCO (cancelar a outra ao executar).
- Stop: lado oposto do range ou ponto médio; alvo 1R–2R ou fechamento até ~16:00 UTC.
- Filtros usados: tamanho do range (ex.: descartar se range > X% do ATR diário ou muito pequeno), evitar dias de notícias de alto impacto (BoE, NFP, CPI), evitar segundas e sextas em algumas versões, um trade por dia.

### (b) Evidência
- [FATO, vendedor único, secundário] Backtest GBPUSD M15 out/2016–out/2026 (range 00–06 UTC, entradas 07–11 UTC, bracket 2:1): retorno total ≈ −60%. EURUSD: ~36% de acerto contra 33% de equilíbrio a 2:1 → quase neutro **antes** de custos realistas.
- [FATO] Não encontrei estudo acadêmico revisado por pares mostrando lucro persistente; evidência em fóruns (BabyPips) é anedótica e mista.
- [FATO] Conhecido problema de "fakeout" de Londres (rompimento falso seguido de reversão), número exato não verificado.

### (c) Armadilhas / decaimento
- Estratégia amplamente divulgada → provável erosão (consistente com Neely & Weller, seção 3).
- Spread alarga perto de 22:00–00:00 UTC (rollover); range asiático incorpora esse ruído.
- Horário de verão Reino Unido/EUA desloca janelas se usar horário do servidor MT5 (geralmente GMT+2/+3).

### (d) Melhorias testáveis
1. **Inverter** o sinal (fade do primeiro rompimento sem follow-through), coerente com a tese de Brooks de falha de rompimento — testar como hipótese pré-declarada, comparando com a versão direta.
2. Filtro de regime: só operar rompimento se range asiático < percentil 30 dos últimos 60 dias (compressão → expansão).
3. Trabalhar sempre em UTC, convertendo do horário do servidor.

---

## 3. Reversão à média em FX (Bollinger, RSI(2) de Connors, intraday)

### (a) Regras típicas
- **RSI(2) Connors (versão original, ações, diário)** [FATO]: compra se preço > SMA200 e RSI(2) < 5–10; sai quando fecha acima da SMA5 (ou RSI(2) > 70). Sem stop na versão original. Venda espelhada.
- **Bollinger reversion** [FATO, regra padrão]: BB(20,2); compra quando fecha abaixo da banda inferior e volta para dentro; alvo = média central; stop = além da extremidade do movimento ou 1–1,5 ATR.
- Filtro intraday comum [INFERÊNCIA]: operar só na sessão asiática (range estreito) ou em pares de baixa tendência (EURCHF pré-2015 era exemplo clássico — e explodiu em jan/2015).

### (b) Evidência
- [FATO] RSI(2) foi documentado em índices de ações; não encontrei teste rigoroso em moedas, só scripts TradingView auto-declarados.
- [FATO] Neely & Weller (1999, intraday FX): com custos e horários realistas, regras otimizadas não deram excesso de retorno.
- [FATO] Neely, Weller & Ulrich (2009, JFQA): retornos de regras técnicas populares (filtro, médias móveis) em FX desapareceram por meados dos anos 1990; regras menos estudadas também caíram. Consistente com Hipótese de Mercados Adaptativos.
- [INFERÊNCIA] Em FX diário, a literatura favorece momentum/tendência em horizonte de meses (seção 4) e não reversão de curto prazo; reversão intraday pode existir, mas lucros por trade são pequenos (poucos pips) e o custo de 0,8 pip pesa muito.

### (c) Armadilhas
- Sem stop, a reversão tem cauda esquerda (ex.: choque SNB 2015).
- Alta taxa de acerto mascara perdas grandes raras — avaliar por expectativa e drawdown, não por win rate.

### (d) Melhorias testáveis
1. RSI(2) em H1 de EURUSD com filtro de tendência SMA200 e stop de 2 ATR — configuração única, sem otimizar limiares.
2. Restringir reversão a horário de baixa volatilidade (21:00–06:00 UTC, excluindo 21:00–23:00 do rollover) e exigir alvo ≥ 3× custo.
3. Desligar quando ATR(14) diário > percentil 80 (regime de tendência/choque).

---

## 4. Turtle / Donchian e momentum de série temporal (TSMOM)

### (a) Regras
- **Turtles (versão documentada por Curtis Faith / ex-Turtles)** [FATO]:
  - Sistema 1: entra em rompimento de 20 dias (pula se o último sinal S1 teria sido vencedor); sai em rompimento contrário de 10 dias.
  - Sistema 2: rompimento de 55 dias; saída em 20 dias.
  - Stop: 2N (N = ATR de 20 dias). Tamanho: 1 unidade = 1% do capital / (N × valor do ponto); pirâmide até 4 unidades a cada +0,5N.
- **TSMOM (Moskowitz, Ooi & Pedersen 2012, JFE)** [FATO]: sinal = sinal do retorno dos últimos 12 meses; posição escalada para volatilidade-alvo (ex.: 40% a.a. por ativo no paper; vol estimada por EWMA); rebalanceio mensal. Funciona em 58 futuros (ações, bonds, moedas, commodities), 1985–2009.
- **AQR "A Century of Evidence" (Hurst, Ooi & Pedersen, JPM 2017)** [FATO]: combinação de sinais de 1, 3 e 12 meses, 67 mercados, 1880–2016; lucrativo em todas as décadas, inclusive depois de taxas simuladas 2/20; positivo em 8 das 10 maiores crises do 60/40; drawdowns de até ~25%.

### (b) Evidência e por que FX piorou
- [FATO] Baltas & Kosowski documentam fraco desempenho de trend following após 2008; explicações discutidas: restrições de capacidade, falta de tendências, correlação alta entre ativos ("risk-on/risk-off"). Eles não acham evidência forte de capacidade como causa.
- [FATO] Estudo de crises (UCC): retornos médios de tendência no período estendido pós-crise são menos da metade dos períodos normais.
- [FATO, preprint 2026] Enfraquecimento pós-2008 do trend de curto prazo é heterogêneo: forte em índices de ações e **moedas**, poupa juros e maioria das commodities.
- [INFERÊNCIA] Causas prováveis em FX: juros próximos de zero e convergência de política monetária (2009–2021) reduziram tendências macro; intervenções/forward guidance de BCs. Pós-2022 (ciclo de juros divergente) as tendências em FX voltaram parcialmente.
- [FATO] Menkhoff et al. (2012, JFE): momentum *cross-sectional* em moedas ~até 10% a.a. bruto, mas custos reduzem bastante (concentrado em moedas caras/exóticas) — em majors, o efeito é menor.
- **Ouro/metais** [INFERÊNCIA baseada nos papers multiativo]: commodities, incluindo metais, foram componentes consistentemente positivos de TSMOM; XAUUSD é candidato natural para um operador de tendência no MT5 (atenção: spread e swap do ouro na Tickmill são maiores que nos majors).

### (c) Armadilhas
- Retornos vêm de poucos trades grandes; win rate 30–40%; anos negativos seguidos são normais.
- Com 1 ou 2 instrumentos a diversificação some — a evidência é de carteiras de 50+ mercados.
- Swap diário em posições de semanas pode somar ou subtrair muito.

### (d) Melhorias testáveis
1. Usar o sinal de consenso AQR (média dos sinais 1, 3 e 12 meses) em vez de um único Donchian — parâmetros vêm da literatura, não de otimização.
2. Volatilidade-alvo por ativo (ex.: 10% a.a. por posição, vol EWMA 60 dias) em vez de lotes fixos.
3. Carteira mínima: EURUSD, GBPUSD, USDJPY, AUDUSD, USDCAD, XAUUSD (e XAGUSD) para ter alguma diversificação.

---

## 5. Carry trade em FX

### (a) Regras
- [FATO, literatura] Ordenar moedas pelo diferencial de juros (ou forward discount); comprar as de juros altos e vender as de juros baixos; rebalanceio mensal. Lustig & Verdelhan usam portfólios por quantis.
- [INFERÊNCIA] Implementação MT5: usar o **swap long/short** publicado pela corretora como proxy do diferencial; comprar o lado com swap positivo nos pares com maior swap líquido, equal-risk (vol-target), rebalanceio mensal.

### (b) Evidência
- [FATO] Prêmio de carry historicamente positivo (Lustig & Verdelhan; Menkhoff et al.), mas com assimetria negativa: Brunnermeier, Nagel & Pedersen (2008) mostram que "desmontes" abruptos ocorrem quando o apetite a risco e a liquidez de funding caem (ex.: 2008, ago/2024 no iene).
- [FATO] Farhi, Fraiberger, Gabaix, Ranciere & Verdelhan: risco de desastre explica mais de um terço do prêmio em países desenvolvidos.
- [FATO] Lustig & Verdelhan, em comentário, notam que portfólios diversificados de carry podem ter skew menos negativo que pares individuais.

### (c) Riscos para varejo
- [INFERÊNCIA] Swap de varejo embute markup da corretora: o swap positivo recebido é bem menor que o diferencial teórico e o negativo é maior; muitas combinações ficam com swap negativo dos dois lados. Verificar tabela de swaps Tickmill antes.
- Quarta-feira cobra swap triplo; contas swap-free mudam a lógica.
- Com poucos pares, o crash de um único par domina o resultado.
- Paper trading em conta demo pode não reproduzir os swaps reais.

### (d) Melhorias testáveis
1. Carry + filtro de tendência (só manter se TSMOM de 3 meses do par for a favor) — combinação documentada como redutora de crashes.
2. Filtro de risco: zerar quando VIX ou vol implícita/realizada do JPY sobe acima do percentil 80.
3. Vol-target por par e limite de exposição a um único "funding currency" (JPY/CHF).

---

## 6. Benchmarks e avaliação

### (a) Protocolo recomendado
- **Benchmark de entrada aleatória** [prática comum]: para cada operador, gerar N (≥ 1.000) estratégias com entradas aleatórias no mesmo instrumento, mesmo horário, mesma distribuição de duração/stop/alvo e mesmo custo; a estratégia real deve ficar acima do percentil 95 da distribuição. Isso isola o valor do *sinal* do valor da gestão de saída.
- **Custos sempre incluídos** (0,8 pip + slippage estimada + swap).
- **Probabilistic Sharpe Ratio (PSR) e Minimum Track Record Length (MinTRL)** [FATO, Bailey & López de Prado 2012]: o tempo necessário cresce quanto menor o Sharpe e mais negativo o skew / maior a curtose. Implementado em R (PerformanceAnalytics::MinTrackRecord).
- **Deflated Sharpe Ratio (DSR)** [FATO, Bailey & López de Prado, JPM 2014]: corrige o Sharpe pelo número de variantes testadas (viés de seleção) e não-normalidade. Registrar *todas* as variantes testadas para poder deflacionar.
- **Limiar t ≥ 3** [FATO, Harvey, Liu & Zhu, RFS 2016]: por causa de data mining, um novo fator deveria ter t > 3,0, não 2,0.

### (b) Quantos trades? [INFERÊNCIA, cálculo nosso]
- t ≈ (expectativa média por trade / desvio-padrão por trade) × √n. Para um sistema 2R com 40% de acerto (E = +0,2R, σ ≈ 1,47R): t = 2 exige n ≈ 216 trades; t = 3 exige n ≈ 490.
- Edge de +0,1R com σ ≈ 1R: t = 2 → ~400 trades; t = 3 → ~900.
- Conclusão: com 1–3 trades/dia por operador, distinguir habilidade de sorte leva **meses a mais de um ano**. Menos de ~100 trades é praticamente ruído.

### (c) Armadilhas
- Testar muitas variantes e reportar a melhor (sem DSR).
- Trades correlacionados (vários operadores no mesmo par/movimento) não são independentes → n efetivo menor.
- Mudança de regime: o passado não garante distribuição estável (premissa do MinTRL).

### (d) Melhorias para o projeto
1. Para cada operador, gerar e salvar o benchmark aleatório equivalente diariamente e comparar.
2. Manter um "registro de tentativas" (cada variante testada) para calcular DSR.
3. Declarar a hipótese e regras **antes** do período de avaliação; separar in-sample/out-of-sample cronologicamente (walk-forward).

---

## Fontes

### Al Brooks
- https://www.brookstradingcourse.com/support-forum/12-market-cycle/breakout-fail/
- https://brookstradingcourse.com/support-forum/general-trading-discussion/breakout-probability
- https://www.brookstradingcourse.com/support-forum/41-trading-breakouts/bo-has-60-probability-of-reaching-mm-target-but-is-it-really/
- https://brookstradingcourse.com/support-forum/14-trends/14b-trends-entry-points
- https://www.brookstradingcourse.com/support-forum/13-always-in/13c-scalp-vs-swing/
- https://www.brookstradingcourse.com/es/operacoes-ao-vivo/rules-for-scalping/
- https://www.brookstradingcourse.com/?p=45321
- https://elitetrader.com/et/threads/what-is-a-second-entry.376793/
- Livros: Al Brooks, *Trading Price Action Trends*, *Trading Ranges*, *Reversals* (Wiley, 2012).

### London breakout
- https://backtrex.com/en/backtests/london-breakout-gbp-usd (secundária, vendedor)
- https://backtrex.com/en/backtests/london-breakout-eur-usd (secundária, vendedor)
- https://forums.babypips.com/t/london-breakout-strategy-1h-timeframe-modified/326993
- https://www.quantconnect.com/forum/discussion/1597

### Reversão à média / regras técnicas em FX
- https://files.stlouisfed.org/files/htdocs/wp/2006/2006-046.pdf (Neely, Weller & Ulrich — AMH em FX)
- https://econpapers.repec.org/RePEc:cup:jfinqa:v:44:y:2009:i:02:p:467-488_09
- https://files.stlouisfed.org/files/htdocs/wp/2011/2011-021.pdf (Neely & Weller, revisão 2011)
- https://www.cxoadvisory.com/technical-trading/foreign-exchange-market-adaptation-to-technical-trading
- Connors & Alvarez, *Short Term Trading Strategies That Work* (2008) — origem do RSI(2).

### Trend following / TSMOM
- https://www.aqr.com/insights/research/journal-article/a-century-of-evidence-on-trend-following-investing
- https://fairmodel.econ.yale.edu/ec439/hurst.pdf
- https://alphaarchitect.com/time-series-momentum-aka-trend-following-the-historical-evidence/
- Moskowitz, Ooi & Pedersen (2012), "Time Series Momentum", *Journal of Financial Economics* 104(2).
- https://efmaefm.org/0EFMAMEETINGS/EFMA%20ANNUAL%20MEETINGS/2012-Barcelona/papers/BK_MOMF_Full.pdf (Baltas & Kosowski)
- https://spiral.imperial.ac.uk/bitstream/10044/1/41472/4/SSRN-id2140091.pdf
- https://research.ucc.ie/en/publications/is-this-time-different-trend-following-and-financial-crises-2/
- https://www.alphaxiv.org/abs/2607.01550.md (preprint "Is Trend Still Your Friend?")
- https://www.bis.org/publ/work366.pdf (Menkhoff et al., Currency Momentum)
- Curtis Faith, *Way of the Turtle* (2007) — regras Turtle.

### Carry
- https://www.nber.org/system/files/working_papers/w15062/w15062.pdf (Farhi et al., disaster risk)
- https://nber.org/system/files/chapters/c7288/c7288.pdf (Brunnermeier, Nagel & Pedersen + comentário)
- https://econpapers.repec.org/RePEc:pri:econom:2008-1
- Lustig & Verdelhan (2007), "The Cross Section of Foreign Currency Risk Premia and Consumption Growth Risk", *AER*.

### Avaliação
- https://papers.ssrn.com/abstract=2460551 (Deflated Sharpe Ratio)
- https://www.risk.net/journal-risk/2223785/sharpe-ratio-efficient-frontier (PSR/MinTRL)
- https://rdrr.io/cran/PerformanceAnalytics/man/MinTrackRecord.html
- https://newyork.qwafafew.org/wp-content/uploads/sites/4/2017/01/Lopez_de_Prado_Sharpe.pdf
- https://www.nber.org/papers/w20592 (Harvey, Liu & Zhu)
- https://www.cxoadvisory.com/big-ideas/taming-the-factor-zoo/
