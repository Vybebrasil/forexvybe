# Escola Fundamentalista (Macro, Notícias e Valuation)

> Premissa: o preço converge, no tempo, para o **valor**. No curto prazo ele reage à **surpresa** em relação ao esperado, não à notícia em si.
> Referências-base: Benjamin Graham (*O Investidor Inteligente*, *Security Analysis*), Warren Buffett, Philip Fisher, Peter Lynch, Aswath Damodaran (valuation), George Soros (reflexividade), Stanley Druckenmiller, Ray Dalio (*Como funciona a máquina econômica*, ciclos de dívida), Paul Tudor Jones (macro + técnica), Howard Marks (ciclos e sentimento).

---

## 1. Princípio central para trading: expectativa x realidade

> **"Compre o boato, venda o fato."** O mercado precifica o *esperado*. O que move o preço é o **desvio** entre o realizado e o consenso.

```
Surpresa = (Realizado − Consenso) / Desvio_histórico_das_surpresas
```

- Dado forte **mas abaixo do esperado** costuma derrubar o preço.
- Resultado ruim **mas melhor que o temido** costuma fazer o preço subir.
- **Guidance** (projeção futura da empresa) pesa mais que o número passado.
- **Reação do preço à notícia** é informação: notícia boa que não faz subir sinaliza fraqueza (distribuição) e notícia ruim que não derruba sinaliza força.

---

## 2. Macro: os motores do mercado

### 2.1 Juros e política monetária (o motor nº 1)
- **Juros sobem** → valuation de ações cai (taxa de desconto maior), dólar se fortalece no país que sobe, growth/tech sofre mais.
- **Juros caem** → ativos de risco sobem, small caps e growth se beneficiam.
- Brasil: **Copom / Selic**, curva de DI futuro (DI1F), ata e comunicado. EUA: **FOMC / Fed Funds**, dot plot, falas do presidente do Fed.
- O mercado opera a **curva de juros futura**, não a taxa atual. O que importa é a mudança na trajetória esperada.
- **Curva invertida** (curto > longo) é um sinal histórico de recessão à frente.

### 2.2 Inflação
- Brasil: **IPCA**, IPCA-15, IGP-M. EUA: **CPI**, Core CPI, **PCE** (preferido pelo Fed), PPI.
- Inflação acima do esperado indica juros mais altos por mais tempo, o que é negativo para ações e para títulos prefixados.

### 2.3 Atividade e emprego
- EUA: **Payroll (NFP)**, taxa de desemprego, jobless claims, **ISM** (PMI), vendas no varejo, PIB.
- Brasil: PIB, PMS, PMC, produção industrial, IBC-Br, CAGED.
- China: PMI, PIB. Afeta commodities e, portanto, Vale, Petrobras e o real (BRL).

### 2.4 Câmbio e fluxo
- **Dólar (DXY)** forte costuma ser negativo para emergentes (Ibovespa, BRL).
- **Fluxo estrangeiro na B3** é um dado relevante (divulgado diariamente).
- Brasil é **beta de commodities + risco fiscal**. Notícias fiscais (arcabouço, gastos, dívida/PIB) movem DI, dólar e bolsa juntos.

### 2.5 Commodities
- Petróleo (Brent/WTI) afeta Petrobras, PRIO e inflação. Minério de ferro (Dalian/Singapura) afeta Vale e siderúrgicas.
- Ouro sinaliza medo/proteção e juros reais. Cobre é termômetro da atividade global.

### 2.6 Ciclo econômico e rotação setorial
| Fase | Melhores setores |
|---|---|
| Recuperação (juros caindo, atividade fundo) | Consumo discricionário, financeiro, small caps, imobiliário |
| Expansão | Tecnologia, industriais |
| Final de ciclo (inflação alta, juros subindo) | Energia, materiais, commodities |
| Recessão | Defensivos: utilities (elétricas, saneamento), saúde, consumo básico |

### 2.7 Reflexividade (Soros)
Percepção afeta fundamentos, que afetam a percepção. Bolhas e crashes são **autorreforçantes** até um ponto de inflexão. O mercado pode ficar irracional mais tempo do que você fica solvente.

---

## 3. Calendário econômico: o que o agente monitora

**Eventos de impacto ALTO (vetam ou reduzem posição perto do horário):**
- Decisão de juros (Copom, FOMC, BCE) + coletiva/ata
- CPI/IPCA, Payroll, PCE, PIB
- Resultados trimestrais das empresas operadas (earnings)
- Eventos políticos/fiscais (eleições, votações de orçamento, falas do ministro da Fazenda/presidente)
- Vencimento de opções/índice (aumenta volatilidade)

**Regras de proteção do agente:**
- **Não abrir posição nova** X minutos antes de evento de alto impacto (ex: 30min intraday; 1 dia para swing antes de earnings).
- Posição aberta antes de evento: reduzir tamanho ou aceitar conscientemente o **risco de gap** (o stop não protege contra gap).
- Após o evento: esperar a **primeira reação se assentar** (whipsaw inicial é comum: 5–15min).

---

## 4. Fundamentos de empresas (para swing/position)

### 4.1 Múltiplos de valuation
| Múltiplo | Fórmula | Uso | Cuidado |
|---|---|---|---|
| P/L (P/E) | Preço / Lucro por ação | Comparar com setor e com o próprio histórico | Lucro pode ser não recorrente |
| EV/EBITDA | Valor da firma / EBITDA | Comparar empresas com dívidas diferentes | Ignora capex |
| P/VP | Preço / Valor patrimonial | Bancos, seguradoras | Inútil para empresas de ativos intangíveis |
| Dividend Yield | Dividendos / Preço | Renda | DY alto pode ser armadilha (preço caiu por motivo) |
| PEG | P/L / crescimento do LPA | Growth a preço razoável (Lynch) | Depende de projeção |
| FCF Yield | Fluxo de caixa livre / Valor de mercado | O mais honesto | — |

### 4.2 Qualidade (Buffett/Fisher)
- **ROE / ROIC** consistentemente > custo de capital (ROIC > WACC cria valor).
- Margens estáveis ou crescentes; **vantagem competitiva (moat)**: marca, custo, rede, troca, regulação.
- **Endividamento:** Dívida líquida/EBITDA < 2–3x (depende do setor).
- Crescimento de receita e lucro **consistente**; geração de caixa real (lucro ≈ caixa operacional).
- Governança: tag along, histórico do controlador, alinhamento da gestão.

### 4.3 Valuation intrínseco
- **DCF (fluxo de caixa descontado, Damodaran):** valor = soma dos fluxos futuros descontados pelo WACC + perpetuidade. Muito sensível a premissas, então use **cenários** (pessimista/base/otimista).
- **Margem de segurança (Graham):** comprar com desconto relevante ao valor intrínseco (20–40%).
- Para trading, valuation **não é gatilho de entrada** (ação barata pode ficar mais barata). Ele serve como **filtro de viés** e de assimetria.

### 4.4 Eventos corporativos que movem preço
Earnings, guidance, M&A, recompra de ações, follow-on (diluição: geralmente negativo), mudança de CEO, rebaixamento/elevação de rating, inclusão/exclusão em índices (fluxo forçado), data-com de dividendos, processos/regulatório, fatos relevantes na CVM.

---

## 5. Notícias e sentimento: como o agente lê o fluxo de informação

### 5.1 Hierarquia de fontes (confiabilidade)
1. **Fontes primárias:** comunicados oficiais (BCB, Fed, IBGE, BLS), fatos relevantes CVM/SEC (8-K), releases de resultado.
2. **Agências de notícias:** Reuters, Bloomberg, Valor Econômico, Broadcast/Estadão, InfoMoney, WSJ, FT.
3. **Consenso de mercado:** Focus (BCB), consensos de analistas.
4. **Redes sociais / rumores:** só como **sinal de sentimento**, nunca como fato. Exigir confirmação.

### 5.2 Classificação de cada notícia (pipeline do agente)
```
ativo(s)_afetado(s):  [tickers]
tipo:                 macro | corporativo | político | setorial | geopolítico
fonte / confiabilidade: primária | agência | rumor
novidade:             nova | já conhecida/precificada
direcao:              positiva | negativa | neutra (para cada ativo)
magnitude_esperada:   baixa | média | alta
surpresa_vs_consenso: valor padronizado (se houver consenso)
horizonte_de_impacto: minutos | dias | semanas | estrutural
reacao_do_preco:      confirma | diverge (sinal importante)
```

### 5.3 Indicadores de sentimento
- **VIX** (medo nos EUA) / **VXEWZ** (Brasil). VIX > 30 indica pânico, que historicamente é zona de oportunidade de longo prazo.
- **Put/Call ratio**, **Fear & Greed Index** (CNN), **AAII sentiment survey**, posicionamento **COT** (CFTC).
- Posicionamento de estrangeiros/institucionais na B3.
- **Contrarian nos extremos:** euforia generalizada costuma vir perto de topos e pânico generalizado perto de fundos (Howard Marks, "pêndulo").

### 5.4 Uso de NLP / LLM nas notícias
- O agente pode classificar sentimento de manchetes e releases (FinBERT, LLMs).
- **Cuidado:** sentimento de manchete ≠ impacto de preço. Medir sempre **contra o consenso** e **contra a reação do preço**.
- Notícias de baixa confiabilidade com alto impacto exigem confirmação de 2+ fontes antes de qualquer ação.

---

## 6. O que a escola fundamentalista NÃO faz bem

- **Timing:** "barato" pode ficar barato por anos. Precisa da técnica para timing.
- **Precificação já feita:** quando a notícia chega ao varejo, geralmente já está no preço.
- **Excesso de narrativa:** histórias convincentes geram viés de confirmação. Precisa do filtro probabilístico.

---

## 7. Checklist fundamentalista do agente (output por ativo / contexto)

```
regime_macro:            risk-on | risk-off | neutro
tendencia_juros:         subindo | estável | caindo (BR e EUA)
dolar/commodities:       leitura relevante p/ o ativo
eventos_proximos:        [evento, data/hora, impacto] → janela de bloqueio?
noticias_recentes:       [classificadas conforme 5.2]
sentimento:              extremo_medo | medo | neutro | ganância | euforia
fundamentos (swing+):    qualidade A/B/C, valuation barato/justo/caro
vies_fundamentalista:    COMPRA | VENDA | NEUTRO
risco_de_evento:         baixo | médio | alto
score_fundamentalista:   -100 a +100
```
