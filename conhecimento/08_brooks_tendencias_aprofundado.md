# Al Brooks, "Trading Price Action: Trends": Estudo Aprofundado

> Resumo com palavras próprias, a partir do conhecimento do livro (Wiley, 2012, 1º volume da trilogia).
> O link enviado (FlipHTML5) é um leitor em JavaScript sem texto extraível e parece ser um upload não oficial; o texto não foi copiado.
> Objetivo: separar o que o Brooks (agente) **já codificou** do que **falta**, e transformar o que falta em hipóteses testáveis.

---

## 1. A ideia central do livro
- O mercado está sempre em **tendência** ou em **trading range**; a maior parte do tempo, em algo entre os dois (canal amplo).
- O trader precisa responder, barra a barra: **quem controla agora ("always in")** e **a tendência é forte ou fraca?**
- **Tendência forte → compre "caro" e venda "barato"** (a favor, sem esperar desconto). Tendência fraca → trate como range.
- A maioria dos lucros vem de **swings a favor da tendência**; scalps contra a tendência são para profissionais.

## 2. Sinais de força de uma tendência (o checklist do livro, resumido)
1. Abertura em tendência ("trend from the open") ou gap a favor que não é preenchido.
2. **Barras de tendência grandes e seguidas**, com fechamento perto do extremo e sombras pequenas.
3. **Pouca sobreposição** entre as barras (cada barra abre perto do fechamento da anterior).
4. **Pullbacks pequenos e curtos** (1 a 3 barras), que mal tocam a média de 20.
5. **Muitas barras seguidas sem tocar a média** ("20 gap bars").
6. **Microcanais**: sequência em que nenhuma barra rompe a mínima (alta) da anterior.
7. Rompimentos de topos anteriores **com follow-through** e sem reversão.
8. Poucas barras de reversão contra e tentativas contra que falham rápido.
9. Cada pullback termina **acima** do topo anterior rompido (em alta), mostrando que vendedores não conseguem empurrar.

**Implicação prática:** quanto mais sinais, mais o **primeiro pullback** (H1/L1) e até a entrada no fechamento de barra forte valem. Em tendência fraca, espere H2/L2 ou trate como range.

## 3. Estruturas descritas
- **Spike e canal:** rompimento forte (spike) seguido de canal mais lento; o canal costuma terminar voltando ao início do canal.
- **Canal estreito × amplo:** no estreito, só a favor; no amplo, a favor nos pullbacks e scalps contra nos extremos.
- **Pullbacks em 2 pernas (H2/L2)** e **cunhas (3 empurrões)** como fim de pullback.
- **Movimento medido:** a 2ª perna costuma ter tamanho parecido com a 1ª; a altura de um range projeta o alvo do rompimento.
- **Gap de média (20 gap bars):** o primeiro toque na média após muito tempo sem tocar costuma ser comprado ou vendido.
- **Tendência a partir da abertura**, **tendência de escada** (stairs) e **tendência em range** (trending trading range).

## 4. Gestão e mentalidade (como o livro trata)
- **Equação do trader:** probabilidade × ganho > (1 − probabilidade) × risco. Sem isso, o trade não vale.
- Para iniciantes: **operar swing a favor da tendência**, com stop na estrutura (abaixo do pullback) e alvo de pelo menos 2x o risco ou um movimento medido.
- "Se tiver dúvida, fique de fora." A barra de sinal ruim reduz a probabilidade.
- Os números do livro (probabilidades de 40%, 60%, 80%) são **estimativas do autor**, não estatísticas publicadas.

---

## 5. O que já está codificado × o que faltava
| Conceito | Situação no agente |
|---|---|
| Always in, estados (spike/canal/range/barbwire) | ✅ `brooks.market_state` / `always_in` |
| Contagem H1/H2/L1/L2, cunha | ✅ S1 (cunha parcial) |
| 20 gap bars | ✅ S2 |
| Falha de rompimento em range | ✅ S4 / S4F |
| Rompimentos e bandeiras (marcação) | ✅ `brooks.estrutura` |
| **Sinais de força da tendência** | ❌ faltava → **S5** (nesta rodada) |
| **1º pullback em tendência forte** | ❌ faltava → **S5-H1 / S5-L1** |
| Movimento medido como alvo | parcial (alvo 2R ou extremo anterior) |
| Spike e canal (alvo no início do canal) | ❌ hipótese futura |
| Reversão de tendência maior (MTR) | ❌ hipótese futura (playbook S6) |

## 6. Do livro "Trading Ranges" (PDF enviado; resumo com palavras próprias)
- **Sinais de rompimento forte (cap. 2):** barra de rompimento grande e com pouca sombra; 2 a 3 barras seguintes também a favor;
  o spike rompe vários níveis (média, topos, LTs) com folga; micro gaps (a barra seguinte não volta à máxima/mínima da barra
  anterior à barra forte); o primeiro pullback só vem depois de 3+ barras, dura 1–2 barras e não volta ao ponto de rompimento.
  **Sinais de falha:** barra de rompimento pequena com sombra grande contra; barra seguinte de reversão; rompimento de só 1 tick;
  pullback que volta ao ponto de rompimento ou ao zero a zero; "sensação de confusão".
- **Como operar o range (cap. 21):** "compre embaixo, venda em cima"; pense em scalp; ganho pelo menos igual ao risco;
  cerca de 80% das tentativas de romper o range falham (estimativa do autor); depois de 5–10 barras subindo dentro do range,
  procure vendas. Melhores entradas para iniciantes: **H2 perto do fundo, L2 perto do topo** (2ª tentativa, como fundo/topo duplo),
  cunhas nas bordas e pullback do rompimento perto da borda. Evite entrar por stop no meio do range.
- **Matemática (cap. 25):** vantagens são pequenas; quando uma variável (risco, ganho, probabilidade) é muito boa, outra é ruim.
  A vantagem do trader manual vem da **leitura do gráfico** com acerto alto, não de um padrão mecânico.

## 7. Hipóteses testadas nesta rodada (S5 e S7)
| Setup | Regra | H1 (4 pares, 11,8 anos) | M15 (4 pares) | Veredito |
|---|---|---|---|---|
| **S5** 1º pullback em tendência forte | H1/L1 com 4+ de 6 sinais de força (cap. 19) | IS −0,10 a −0,16x · OOS −0,17 a −0,22x | IS −0,21x · OOS −0,26x | reprovado |
| **S7** 2ª tentativa na borda do range | range + fundo/topo duplo no terço extremo + barra de reversão A; alvo no meio | IS −0,10 a −0,18x · OOS −0,14 a −0,37x | melhor variante: IS +0,03x → OOS −0,10x | reprovado |

**Leitura honesta:** os dois livros descrevem bem o que o Brooks vê, mas as regras mecânicas tiradas deles seguem sem vantagem
depois de custos em forex. O próprio autor diz (cap. 25) que a vantagem do trader discricionário vem da leitura com alto acerto.
S5 e S7 entram no torneio de operadores para o ao vivo confirmar ou não.

## 8. Hipótese testada nesta rodada (S5), detalhe da regra
**"Primeiro pullback em tendência FORTE"**: quando a pontuação de força (seção 2) é alta, entra no H1 (alta) ou L1 (baixa) com ordem stop na barra de sinal; stop abaixo/acima do pullback; posição inteira com alvo de 2x o risco. Testado com o protocolo in-sample/out-of-sample (ver `06_resultados_pesquisa.md`).
