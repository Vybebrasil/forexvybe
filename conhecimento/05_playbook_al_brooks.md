# Playbook Al Brooks: Motor de Price Action Multi-Tempo

> Princípio: **price action é fractal**. O mesmo comportamento (tendência, canal, range, falha de rompimento) aparece no M5, no H1 e no diário. Brooks opera o gráfico de 5 minutos, mas afirma que os princípios valem para qualquer tempo e qualquer mercado líquido.
> Por isso o agente tem **um único motor Brooks**, que roda em **3 camadas de tempo** simultaneamente. Cada camada tem seu contexto, seu orçamento de risco e suas próprias estatísticas.
> Referências: Al Brooks, *Trading Price Action: Trends*, *Trading Ranges*, *Reversals* (trilogia) e *Reading Price Charts Bar by Bar*.

---

## 1. As 3 camadas

| Camada | Gatilho | Contexto (always-in) | Duração típica | Alvo mín. EUR/USD | Peso fundamentalista | Orçamento de risco* |
|---|---|---|---|---|---|---|
| **Curto (scalp + runner)** | M5 | H1 | minutos–horas | 8–10 pips | Filtro de notícias apenas | 0,5R por trade |
| **Médio (swing)** | H1 | H4 / D1 | horas–dias | 25–40 pips | Viés do dia/semana | 1R por trade |
| **Longo (position)** | D1 | W1 | dias–semanas | 100+ pips | Forte (juros, BCs, COT) + swap | 1R por trade |

\*R = risco unitário definido pelo operador (ex: 1R = 0,5% do capital). O agente nunca excede o **heat total** nem o limite de **exposição por moeda**, somando as 3 camadas.

**Regras entre camadas:**
1. **A camada maior manda.** Um trade no M5 a favor do always-in do H1 é normal. Contra ele, só scalp (sem runner), com tamanho 50% e apenas em setup de reversão grau A.
2. **Mesmo par em camadas diferentes:** posições somam exposição. Se o longo já está comprado em EUR/USD, a camada curta só pode **comprar** (ou ficar fora) no EUR/USD.
3. **Cada camada tem estatística própria.** Um setup pode ter expectativa positiva no H1 e negativa no M5 (por custos). O agente liga e desliga setup **por camada**.
4. Quanto maior o tempo, **menor o peso do custo** (spread/comissão), **maior o peso do swap** e da macro.

---

## 2. Leitura de contexto: o espectro do mercado

Todo gráfico, em qualquer tempo, está em algum ponto deste espectro:

```
ROMPIMENTO (spike) → CANAL ESTREITO → CANAL AMPLO → TRADING RANGE
   forte tendência                                   equilíbrio
```

| Estado | Como o agente detecta | Como operar |
|---|---|---|
| **Spike / rompimento** | 3+ barras de tendência consecutivas, corpos grandes, pouca sobreposição, fechamentos perto do extremo | Entrar a favor (mesmo "caro"); stop no início do spike; nunca vender topo de spike |
| **Canal estreito** | Pullbacks de 1–3 barras, quase não toca a EMA20 | Só a favor: compra H1/H2 (alta) |
| **Canal amplo** | Pullbacks maiores, tocam a EMA20, pernas sobrepostas | A favor nos pullbacks; scalps contra nos extremos do canal são possíveis |
| **Trading range** | Barras sobrepostas, muitos dojis, EMA20 achatada, preço cruzando a EMA | **Comprar embaixo, vender em cima**, fazer scalp; apostar que rompimentos **falham** |
| **Barbwire (arame farpado)** | 3+ barras grandes sobrepostas com dojis, dentro de range estreito | **NÃO OPERAR** |

**Always In (AIL / AIS):** em cada momento, se fosse obrigatório estar posicionado, de que lado estaria? O lado muda após um **rompimento forte com follow-through** (a barra seguinte confirma). Esse é o filtro de direção de cada camada.

---

## 3. Anatomia das barras (feature engineering)

O agente calcula para cada barra:
- `corpo_pct` = |close − open| / (high − low)
- `pos_fechamento` = (close − low) / (high − low): 1 = fechou na máxima
- `sombra_sup_pct`, `sombra_inf_pct`
- `sobreposicao` com a barra anterior (% do range compartilhado)
- `tipo`: **barra de tendência** (corpo_pct > 0,5) | **doji/range** (corpo_pct < 0,3)
- `dist_ema20` em ATR

**Barra de sinal de compra boa (grau A):** corpo de alta, fecha no terço superior, sombra inferior visível, sombra superior pequena, não sobreposta demais à anterior, tamanho ≤ ~1,5 ATR (barra enorme = stop longe, R ruim).
**Barra de sinal ruim:** doji, sombra superior grande, fecha no meio. **Reduz o grau ou veta.**

---

## 4. Contagem de pernas: H1/H2/L1/L2

Em **tendência de alta**, durante um pullback:
- **H1** = primeira barra cuja máxima supera a máxima da barra anterior. É a primeira tentativa de retomar a alta.
- Se o pullback continua e aparece uma segunda tentativa, essa é o **H2**, a entrada clássica de pullback de 2 pernas.
- **H3** costuma formar uma **cunha de pullback** (3 empurrões), também válida.
- Em **baixa**, o espelho: L1, L2, L3.

**Regras:**
- Em canal estreito, o **H1/L1** já é comprável/vendível.
- Em canal amplo ou após um movimento longo, esperar o **H2/L2** ("segundas entradas são mais confiáveis").
- Em trading range, H2 na **parte de baixo** do range = compra; L2 na **parte de cima** = venda.
- **H2 que falha** (preço perde a mínima da barra de sinal) é um aviso de que a tendência pode estar virando range ou reversão.

---

## 5. Setups do agente (codificáveis)

Cada setup define: contexto exigido, gatilho, entrada, stop, alvo, gerenciamento.
**Entrada padrão Brooks:** ordem **stop** 1 tick/pipette além da barra de sinal (compra acima da máxima, venda abaixo da mínima). Só entra se o mercado confirmar.

### S1: Pullback H2/L2 a favor da tendência
- **Contexto:** always-in do tempo do gatilho e da camada maior no mesmo sentido; canal (não range).
- **Gatilho:** barra de sinal H2 (ou H1 em canal estreito) perto da EMA20.
- **Stop:** abaixo da mínima do pullback (swing stop) ou da barra de sinal (scalp stop).
- **Alvo:** scalp = 1R; runner = teste do topo anterior e depois movimento medido.

### S2: Primeiro toque na EMA após "gap de média" (20 gap bars)
- **Contexto:** 20+ barras seguidas sem tocar a EMA20 (tendência muito forte).
- **Gatilho:** primeiro pullback que toca a EMA20 com boa barra de sinal → entrada a favor.
- **Observação:** costuma gerar pelo menos um teste do extremo.

### S3: Rompimento com follow-through / pullback do rompimento
- **Contexto:** saída de um range ou de uma bandeira com barra de tendência forte (corpo grande, fecha no extremo), seguida de **barra de follow-through** no mesmo sentido.
- **Entrada:** acima da barra de follow-through ou no **primeiro pullback** (breakout pullback) que não volta para dentro do range.
- **Alvo:** **movimento medido** = altura do range projetada do rompimento.

### S4: Falha de rompimento em trading range (fade)
- **Contexto:** trading range claro na camada. Rompimento de máxima/mínima do range (ou do dia anterior) **sem follow-through**: barra fraca, sombra contra, próxima barra reverte.
- **Entrada:** ordem stop na direção de volta ao range.
- **Stop:** além do extremo do rompimento falho.
- **Alvo:** meio do range (scalp) e o lado oposto (runner).
- **Base estatística (Brooks):** ~80% das tentativas de romper um range falham. **Validar no backtest por par e camada.**

### S5: Cunha (3 empurrões) / Bandeira final
- **Contexto:** 3 pernas no mesmo sentido perdendo força (pernas menores, sobreposição crescente, sombras contra).
- **Entrada:** reversão após o 3º empurrão, com boa barra de sinal.
- **Alvo:** scalp = início da 3ª perna; runner = início da cunha (2 pernas contra).

### S6: Reversão de tendência maior (MTR, Major Trend Reversal)
Brooks exige **sequência**, não uma barra só:
1. Tendência forte vigente.
2. **Rompimento da linha de tendência** (o primeiro sinal de que a tendência perde força).
3. **Teste do extremo**: topo mais baixo / fundo mais alto ou topo/fundo duplo.
4. Barra de sinal de reversão forte no teste → entrada.
- **Probabilidade típica é modesta (~40%)**, mas o **payoff é grande** (2R+). É um trade de **swing**, não de scalp.
- Sem a etapa 2, o agente **não** classifica como MTR, e a reversão vale no máximo como scalp contra a tendência.

### S7: Topo/fundo duplo e bandeiras de baixa/alta em range
- Topo duplo (ou fundo duplo) dentro de range, com segundo teste que falha → fade com alvo no meio/fundo do range.

---

## 6. Gerenciamento: o que transforma setup em lucro

**Equação do trader (obrigatória em cada sinal):**
```
P(sucesso) × Ganho  >  (1 − P(sucesso)) × Risco   + custos
```

| Tipo de trade | P(sucesso) exigida | Relação ganho:risco |
|---|---|---|
| **Scalp** (alvo ≤ risco) | ≥ 60–70% | ~1:1 ou menos |
| **Swing** (alvo ≥ 2× risco) | ≥ ~40% | 2:1 ou mais |

O agente **não estima P por intuição**: usa a taxa de acerto histórica do setup **naquela camada, naquele par e naquele contexto** (vinda do backtest e do diário). Até ter amostra suficiente, usa os valores de referência acima de forma conservadora.

**Saída em duas partes (padrão das camadas curta e média):**
1. Entrada com o tamanho total (risco = orçamento da camada).
2. **50% sai em 1R** (scalp, garante a estatística).
3. Stop do restante vai para o **breakeven** (+ custos).
4. **Runner** segue com stop móvel na mínima das barras de pullback (ou abaixo do último fundo em M5/H1) até: movimento medido, extremo anterior, sinal de reversão oposto, ou fim da janela de sessão (camada curta).

**Saídas antecipadas (Brooks):**
- Barra forte contra a posição logo após a entrada = sai (a premissa falhou).
- Trade parado por muitas barras sem sair do lugar = sai no scratch.
- Camada curta: zera tudo antes de notícia de alto impacto e no fim da janela 09h–13h BRT (configurável).

---

## 7. Regras de "não operar" (Brooks: *if in doubt, stay out*)

- Barbwire / range estreito com dojis sobrepostos.
- Barra de sinal ruim (doji, sombra contra, ou grande demais → R ruim).
- Contra o always-in da camada maior sem setup de reversão grau A.
- Comprar no topo de range / vender no fundo de range (exceto rompimento confirmado com follow-through).
- Alvo realista menor que ~3× o custo total (spread + comissão).
- Janela de bloqueio de notícia (escola fundamentalista).
- Circuit breakers ativos (escola probabilística).

---

## 8. Grau do sinal (output do motor Brooks por camada)

```
camada:              curto | medio | longo
tf_gatilho / tf_ctx: M5 / H1
estado_mercado:      spike | canal_estreito | canal_amplo | range | barbwire
always_in_ctx:       AIL | AIS | indefinido
always_in_gatilho:   AIL | AIS | indefinido
setup:               S1..S7 (nome)
contagem:            H1/H2/H3/L1/L2/L3
barra_sinal:         qualidade A | B | C (+ motivos)
entrada:             preço (ordem stop)
stop:                preço (scalp_stop / swing_stop)
alvos:               scalp 1R = X | runner = Y (movimento medido / extremo)
P_historica:         XX% (n trades, par, camada)
equacao_trader:      OK | FALHA (valores)
custo_vs_alvo:       custo/alvo = X%
grau_final:          A | B | C | VETO
score_grafista:      -100..+100   → entra no motor de síntese (00)
```

---

## 9. Plano de validação (escola probabilística aplicada ao Brooks)

1. Codificar o motor uma vez, **agnóstico de tempo gráfico**.
2. Backtest de cada setup × camada × par, com spread variável, comissão, swap e slippage.
3. Manter apenas as combinações com **expectativa > 0 após custos**, robustez de parâmetros e amostra ≥ 100 trades.
4. Forward test em **conta demo** por camada.
5. Ativar as camadas na ordem em que se provarem. É provável que **médio e longo** passem antes do **curto**, já que o custo pesa menos neles, mas os dados decidem.
