# Síntese: Como o Brooks Combina as 3 Escolas

> **Nome do agente: BROOKS.** É o braço direito e operador de análise do trader. O estilo-base é o price action de Al Brooks (`05_playbook_al_brooks.md`), operado em forex nas camadas curta (M5), média (H1) e longa (D1), com as escolas probabilística e fundamentalista como validação e filtro.

> Os melhores profissionais não são "puros". Paul Tudor Jones usa macro + técnica. Druckenmiller une liquidez/macro a timing técnico. Minervini e O'Neil combinam fundamentos (lucro crescendo) com padrão gráfico. Fundos quant usam fatores fundamentalistas dentro de modelos estatísticos.
> **Cada escola cobre o ponto cego da outra.**

| Pergunta | Escola que responde |
|---|---|
| **O QUÊ** operar e em qual **direção de viés**? | Fundamentalista (macro, notícias, valor) |
| **QUANDO** entrar e sair, e **ONDE** fica o stop? | Grafista (estrutura, gatilho, níveis) |
| **QUANTO** arriscar, e **SE** vale a pena operar? | Probabilística (edge, sizing, risco) |

---

## 1. Arquitetura de decisão (pipeline)

```
┌─────────────────────────────────────────────────────────────┐
│ CAMADA 0 — GUARDIÃO DE RISCO (poder de VETO absoluto)       │
│ circuit breakers, perda diária, heat, correlação, eventos   │
└─────────────────────────────────────────────────────────────┘
            ▼ (só passa se liberado)
┌─────────────────────────────────────────────────────────────┐
│ CAMADA 1 — CONTEXTO (Fundamentalista)                       │
│ regime macro, calendário, notícias, sentimento → VIÉS       │
└─────────────────────────────────────────────────────────────┘
            ▼
┌─────────────────────────────────────────────────────────────┐
│ CAMADA 2 — ESTRUTURA E GATILHO (Grafista)                   │
│ tendência multi-tempo, zonas, setup, stop e alvo técnicos   │
└─────────────────────────────────────────────────────────────┘
            ▼
┌─────────────────────────────────────────────────────────────┐
│ CAMADA 3 — VALIDAÇÃO ESTATÍSTICA (Probabilística)           │
│ setup tem edge comprovado neste regime? R-múltiplo ok?      │
│ dimensiona a posição                                        │
└─────────────────────────────────────────────────────────────┘
            ▼
┌─────────────────────────────────────────────────────────────┐
│ CAMADA 4 — DECISÃO + DIÁRIO                                 │
│ sinal final, justificativa auditável, registro p/ revisão   │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Score combinado

Cada escola devolve um score de **−100 (venda forte) a +100 (compra forte)**.

```
Score_final = w_F × Score_Fund + w_G × Score_Graf + w_P × Score_Prob
```

**Pesos sugeridos por horizonte (ponto de partida, calibrar via backtest):**
| Horizonte | Fundamentalista | Grafista | Probabilística |
|---|---|---|---|
| Day trade / scalp | 0,10 (filtro de eventos) | 0,50 | 0,40 |
| Swing (dias–semanas) | 0,30 | 0,40 | 0,30 |
| Position (meses) | 0,50 | 0,25 | 0,25 |

**Regras de concordância (mais importantes que o número):**
- **Confluência total** (3 escolas no mesmo sentido): sinal **A**, tamanho cheio (dentro do risco).
- **2 de 3 concordam e a terceira está neutra:** sinal **B**, tamanho reduzido (50%).
- **Conflito direto** (uma escola forte contra): **NÃO OPERA**.
- **Grafista e fundamentalista concordam, mas a probabilística não confirma edge:** **NÃO OPERA**. Uma história boa sem estatística por trás é aposta.
- Limiar mínimo: `|Score_final| ≥ 40` para considerar entrada.

---

## 3. Regras invioláveis do agente

1. **Risco antes de retorno.** Todo trade tem stop definido **antes** da entrada. Sem stop, sem trade.
2. **Risco por trade ≤ X% do capital** (definir: sugerido 0,5–1%).
3. **Nunca aumentar posição perdedora** (sem preço médio para baixo em trade, só em plano de investimento pré-definido).
4. **Respeitar circuit breakers**: perda diária/semanal máxima → para.
5. **Janela de bloqueio em eventos de alto impacto.**
6. **R-múltiplo mínimo** de 1,5:1 (exceto estratégias de alto acerto validadas estatisticamente).
7. **Toda estratégia passa por backtest + forward test** antes de capital real.
8. **Toda decisão é registrada** com o raciocínio das 3 escolas (diário de trades).
9. **Humano no comando:** o agente sugere; a execução real com dinheiro é decisão e ação do operador (pelo menos até o sistema provar robustez em paper trading).

---

## 4. Ciclo de aprendizado (o que faz o agente melhorar)

```
Operar (paper → real pequeno) → Registrar no diário → Revisão semanal
     ↑                                                       │
     └──── Ajustar pesos/estratégias ←── Estatística por setup/regime
```

**Revisão semanal automática:**
- Expectativa (R) por setup, por regime e por ativo
- Quais escolas acertaram o viés e quais erraram
- Trades que violaram regra (deve ser **zero**)
- MAE/MFE: stops apertados demais? alvos curtos demais?
- Desligar setups cuja expectativa ficou negativa em 50+ trades

---

## 5. Exemplo de saída do agente (formato alvo)

```
ATIVO: PETR4 | Horizonte: swing | 2026-11-15 10:42

[GUARDIÃO]       LIBERADO — heat 1,8% / perda dia 0% / sem evento <24h
[FUNDAMENTALISTA] +45 — Brent em alta 3 sessões, fluxo estrangeiro positivo,
                  sem resultado nos próximos 10 dias. Risco fiscal: neutro.
[GRAFISTA]       +60 — Diário em alta (HH/HL), ADX 28. Pullback até MME21
                  com martelo na zona de 38,2%. Gatilho: rompimento da máx. 38,90
                  Stop: 37,60 (fundo − 0,3 ATR). Alvo: 41,50. R = 2,0
[PROBABILÍSTICA] +40 — Setup "pullback MME21 em tendência" tem +0,38R em 212
                  trades (2015–2026), win 46%, válido em regime de tendência.
                  Tamanho: 380 ações (risco 0,75% do capital).

SCORE FINAL: +49 | CONFLUÊNCIA: 3/3 | CLASSE: A
DECISÃO SUGERIDA: COMPRA STOP em 38,90 | stop 37,60 | alvo 41,50
```
*(números ilustrativos)*

---

## 6. Próximas decisões de projeto (a definir com o operador)

- **Mercado:** ✅ **FOREX** (definido em 2026-11-15). Detalhes específicos em `04_forex_especifico.md`. Para forex, a camada fundamentalista é **macro + bancos centrais** (diferencial de juros, CPI, NFP, risk-on/off, COT).
- **Horizonte:** ✅ **multi-camada** com o motor Al Brooks: curto (M5, scalp + runner), médio (H1, swing) e longo (D1, position). Ver `05_playbook_al_brooks.md`.
- **Capital e risco por trade** que o operador aceita.
- **Corretora/plataforma:** MetaTrader 5 (API Python oficial `MetaTrader5`), cTrader, OANDA API? Conta demo disponível?
- **Fontes de dados:** cotações (MT5, OANDA, Dukascopy para histórico tick), notícias (RSS de agências, comunicados dos BCs), calendário econômico (ForexFactory, Investing), COT (CFTC), juros 2a (FRED).
- **Nível de automação:** (1) só análise e alertas → (2) sinais com aprovação manual → (3) execução automática em conta demo.
- **Interface:** Telegram, painel web, terminal?
