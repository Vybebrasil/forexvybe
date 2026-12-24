# Resultados de Pesquisa do Motor Brooks

## 2026-11-15: Setups S1, S2, S4 codificados (H1, M15, M5)

**Dados:** MT5 Tickmill-Demo. EURUSD, GBPUSD, USDJPY e AUDUSD, 50.000 barras por par (H1 = 11,8 anos).
**Custos:** spread mediano + comissão Raw (US$ 6/lote ida e volta) + slippage, cerca de 0,8 pip nos majors.
**Protocolo:** regras de seleção definidas antes de rodar; seleção só no in-sample (60% iniciais); aprovação no out-of-sample (40% finais) e em pelo menos 3 de 4 pares. Scripts: `scripts/pesquisa_h1.py`, `scripts/vies_ambiguo.py`, `scripts/filtro_sessao.py`.

### Variantes testadas (48 no H1)
- Famílias: S1-1 (H1/L1), S1-2 (H2/L2), S2 (1º toque na EMA após gap), S4 (falha de rompimento)
- Gestão: parcial (50% em 1R + runner), swing 2R, scalp 1R
- Filtros: grau da barra de sinal (A/B), a favor do contexto H4, sessão Londres+NY

### Resultado
| Teste | Conclusão |
|---|---|
| In-sample, 4 pares, 48 variantes | **0 variantes** com expectativa > +0,05R |
| Melhor caso da barra ambígua (alvo antes do stop) | Continua negativo em tudo (S4 H1: −0,06R; S1-2: −0,09R) |
| Filtro de sessão 12h–16h UTC | Não resolve; positivos isolados não se repetem entre as metades do histórico |
| Melhores famílias | S4 (falha de rompimento) e S1-2 (H2/L2): ~ −0,05 a −0,10R, próximo de "aleatório menos custo" |
| Piores | S1-1 (H1/L1) e S2: −0,2 a −0,3R |

### Interpretação
1. **A tradução mecânica que fiz dos setups do Brooks não tem edge** em forex intraday/H1, mesmo antes de considerar o viés conservador.
2. Isso **não prova que o método do Brooks não funciona**: ele é fortemente discricionário (leitura de contexto barra a barra), e a codificação simplifica muito.
3. O H2/L2 e a falha de rompimento ficam perto do zero a zero. São os candidatos para uma codificação mais fiel, se continuarmos nessa linha.
4. **Regra mantida:** nenhum sinal vai para a conta real sem passar no protocolo IS/OOS.

## 2026-11-15 (2ª rodada): Brooks mais fiel + trend following D1

### Brooks mais fiel (H1, 4 pares, mesmo protocolo)
- **S1F (H2/L2 fiel):** pullback precisa tocar a EMA, barra de sinal de reversão grau A, stop na barra de sinal.
  IS +0,02R e **OOS −0,20R**: a melhora no in-sample não se repetiu. Reprovado.
- **S4F (2ª falha de rompimento):** OOS −0,01 a −0,04R. Positivo em EURUSD e AUDUSD e negativo em GBPUSD e USDJPY. Reprovado.
- Arquivo: `dados/pesquisa_h1_S1-2_S1F_S4_S4F.json`.

### Trend following D1 (12 ativos desde 2000/2003/2004/2010, parâmetros clássicos fixos)
| Estratégia | IS (≈2000–2016) | OOS (≈2016–2026) | OOS positivos | Veredito |
|---|---|---|---|---|
| Donchian 55/20, stop 2 ATR | +0,10R, PF 1,15 (806 trades) | **−0,23R**, PF 0,67 (524) | 2/12 | reprovada |
| EMA 50/200, stop 3 ATR | +0,49R, PF 1,74 (272) | **−0,22R**, PF 0,70 (227) | 3/12 | reprovada |

- Bate com a literatura: trend following em moedas teve uma década fraca desde ~2011–2016.
- **Ouro (XAUUSD)** foi positivo nas duas estratégias e nos dois períodos, mas com só 8 a 24 trades por período.
  Escolher esse ativo depois de ver o resultado seria data snooping. Fica como **hipótese para validar no futuro** (forward test), não como aprovação.
- Limitação: o swap (carry) não está incluído.
- Arquivo: `dados/pesquisa_d1.json`.

### Conclusão das duas rodadas
Nenhuma regra mecânica testada (Brooks intraday/H1, Brooks fiel, trend following D1) passou no protocolo.
**O Brooks fica como assistente discricionário + guardião de risco + diário.** A vantagem, se existir,
precisa aparecer nas estatísticas reais do operador (aba Banca → Diário), na conta demo, antes de qualquer conta real.

## 2026-11-15 (3ª rodada): robustez do ouro e forward test pré-registrado

**Robustez (`scripts/robustez_ouro.py`, `scripts/ouro_lados.py`):**
- Donchian nos metais: XAUUSD, XAGUSD e XAUEUR positivos nos dois períodos. Na vizinhança de parâmetros
  (entrada 40/55/70 × saída 15/20/25 × stop 1,5/2/3 ATR), **25/27 (93%) positivos** nos dois períodos. Robusto a parâmetros.
- EMA cross no ouro: só 6/15 (40%) da grade positiva. **Frágil, descartado.**
- **Mas todo o lucro veio de COMPRAS**: as vendas foram negativas nos 3 metais. O OOS coincide com a alta histórica
  (ouro de 1.700 para 3.880, prata de 15 para 48). O resultado não separa "sistema de tendência" de "metais subiram".

**Forward test registrado em 2026-11-15** (`backend/forward.py`, aba Setups):
Donchian 55/20, stop 2 ATR, XAUUSD + XAGUSD + XAUEUR, os dois lados. Só contam entradas a partir de 16/11/2026.
Aprovação: ≥ 30 trades (≈2 anos) com expectativa > 0 e PF > 1,2. Abandono: DD < −25R ou exp < −0,3R após 20 trades.

**Viabilidade:** no ouro, 0,01 lote com stop de 2 ATR (ATR D1 ≈ US$ 89) arrisca ≈ US$ 177. Com 1% de risco, exige
conta de ≈ US$ 17.700. Na conta de US$ 100 é apenas paper trading.

### Próximas linhas possíveis
- **A.** Usar o motor Brooks como **assistente discricionário de estudo**: ele lê o contexto e marca os setups, e o operador decide e registra cada trade no diário. As estatísticas reais do operador decidem.
- **B.** Testar edges **documentados academicamente** em FX (escola probabilística): trend following / momentum no D1 com vários pares e carry. Têm décadas de evidência, mas com drawdowns longos.
- **C.** Codificação Brooks mais fiel: exigir barra de reversão como sinal, stop na barra de sinal, alvos por movimento medido, segunda entrada em falhas de rompimento. Sempre validando com IS/OOS.

## 2026-12-15 (4ª rodada): Zona de Toque (ideia do DonForex/DomForex)

**Dados:** M5 (0,7 ano), M15 (2 anos) e H1 (9,9 anos), 4 majors, 50.000 barras por par, custo de cerca de 0,8 pip.
**Protocolo:** o de sempre (IS 60%, OOS 40%, seleção só no IS). Zonas recalculadas barra a barra só com o passado e
conferidas contra a função usada no gráfico. Script: `scripts/pesquisa_toque.py`.
**Variantes:** 24 por tempo (rejeição, ordem limite na borda e rompimento; alvo 1R/2R; 2+/3+ toques; com/sem EMA100).
Duas rodadas: zonas como na 1ª versão e zonas separadas por 1 ATR (versão atual). Total: 144.

**Resultado: 0 de 144 selecionadas.** Todas negativas no IS e no OOS.
- Melhor caso OOS no H1: −0,05R. No M15: −0,16R. No M5: −0,27R.
- Sem custos também fica negativo (cerca de −0,01 a −0,12R).
- **Controle:** zonas deslocadas ao acaso dão praticamente o mesmo resultado. O número de toques não mostrou informação útil.
- LTA/LTB e a confluência entre tempos (H1+M15) não foram testadas.

**Uso:** referência visual de região. Não é sinal de entrada.

### 3ª rodada da Zona de Toque: só viradas grandes, com força de 1 a 5
**Mudou a zona, não o protocolo:** mesmos dados, custos, entradas e critérios. Só contam viradas de 3 ATR ou mais, e o
filtro de toques virou filtro de força (2+ / 3+). 24 variantes por tempo, 72 no total.

**Resultado: 0 de 72 selecionadas** (0 de 216 somando as três rodadas). Todas negativas no IS e no OOS.
- Melhor caso OOS: H1 −0,03R, M15 −0,12R, M5 −0,22R. Menos ruim que as versões antigas, ainda prejuízo.
- Sem custos, contra zonas deslocadas ao acaso: diferença média de +0,01R no H1, zero no M15 e no M5. Não é vantagem.
- Não testado: força somada por tempo maior ou confluência (a força 5/5 do gráfico) e LTA/LTB.

## 2026-12-15 (5ª rodada): padrões de reversão e de candle
**Dados e protocolo:** os mesmos da Zona de Toque (4 majors, 50.000 barras por par, M5/M15/H1, custos, IS 60% / OOS 40%).
**Testado:** ombro-cabeça-ombro, topo/fundo duplo, martelo/estrela cadente, engolfo, estrela da manhã/noite. Alvo 1R, 2R ou medido;
com e sem EMA100. 24 variantes por tempo, 72 no total. Script: `scripts/pesquisa_padroes.py`.

**Resultado: 0 de 72 selecionadas.** Com alvo 1R, o acerto ficou entre 42% e 52%: perto de cara ou coroa, e o custo leva o resto.
- Único OOS positivo: duplo no H1, alvo medido, a favor da EMA: +0,006R. Negativo no IS, então não conta.
- Ombro-cabeça-ombro: poucos casos (cerca de 250 a 310 por tempo) e prejuízo nos três tempos.
- O teste rodou 2 vezes: a regra que anula um OCO não confirmado mudou por leitura do gráfico. Nas duas, 0 selecionadas.
