# Al Brooks: Estudo Completo dos Livros Enviados

**Fontes (PDFs do usuário):**
- *Trading Price Action: Trading Ranges*, livro completo, 628 p., lido **inteiro** em 4 blocos.
- *Trading Price Action: Trends*, um **resumo de terceiros** (Bookey), 305 p., lido inteiro. 9 capítulos vêm cortados nessa versão, e os comentários do resumidor estão separados.

As notas abaixo são **paráfrases**, não citações. Os números são **estimativas do autor**, não estatísticas independentes.

---

## 1. Síntese: o que muda no nosso entendimento

1. **A maioria das tentativas falha.** Cerca de 80% das tentativas de reverter uma tendência falham, e cerca de 80% das tentativas de romper um range também. A vantagem está em reconhecer cedo, nas **1–3 barras seguintes**, se o rompimento é forte: barra seguinte com corpo a favor ≥ média, micro gap, fechamento que supera muitas barras anteriores, 1º pullback curto que não volta ao ponto de rompimento.
2. **Contexto manda mais que o padrão.** Em tendência forte, a qualidade da barra de sinal importa pouco. Contra a tendência, a barra precisa ser forte. Um H2 só vale **em tendência** (na média ou acima) ou **na base de um range**. H1/H2 no topo de range são para *fade*, não para compra.
3. **A nossa contagem H/L era mais frouxa que a do livro.** Para o Brooks, o H2 exige que o pullback **volte a cair** depois do H1, idealmente com uma pequena quebra de linha de tendência entre os dois. Se o H2 falha com força, ele **recomeça a contagem** (espera um H4, ou um H3 em forma de cunha). A nossa versão não fazia isso. **É uma causa provável de parte dos resultados ruins**, e a corrigir.
4. **Alvos não são múltiplos fixos de R.** O alvo preferido é o **movimento medido do spike**: fechamento da última barra do spike + (esse fechamento − abertura da 1ª barra). Também: perna 1 = perna 2, meio do measuring gap e altura do range. O **início do canal** num spike-e-canal é ímã de saída. Usar sempre o alvo mais próximo primeiro. **Ímãs servem para sair, não para entrar.**
5. **Range é para scalp nas bordas.** Venda só no terço de cima e compra só no terço de baixo. Não entre por stop no meio. **Range apertado / barbwire** (3+ barras muito sobrepostas com doji, até ~25% do range médio) "vence tudo": não opere dentro dele.
6. **Gestão diferente da nossa.** Stop 1 tick além da barra de sinal, apertado para além da barra de entrada só se ela fechar forte. **Zero a zero só na metade do caminho** até o alvo, não em 1R. Em tendência forte: **metade em 2R, um quarto em 3R e o resto com trailing por fundos.** Alvo menor que o risco, entrando por stop, é perdedor. O único exemplo de forex do livro: EUR/USD com range diário de ~100 pips, stop de ~10, alvo de ~20 e ~60% de acerto, em pullback à média.
7. **Matemática.** A vantagem é pequena: quando uma variável é ótima, outra é ruim. Testar muitas variantes produz "80% de acerto" que não se repete ao vivo. O autor pede validação fora da amostra, o mesmo protocolo que já usamos.

## 2. Hipóteses novas, consolidadas (para testar com o protocolo IS/OOS)
| # | Hipótese | Origem |
|---|---|---|
| 1 | **Contagem H/L fiel ao livro** (H2 só após nova perna de pullback, reinício após falha forte, contexto tendência/base de range) e reteste do S1 | Ranges caps. 16–18 |
| 2 | **Alvo pelo movimento medido do spike** em vez de 2R; medir a frequência com que é atingido antes de voltar à abertura do spike (autor: 60%+) | Ranges caps. 2, 7 |
| 3 | **Breakout test:** após rompimento forte, volta a ±0,1 ATR do nível rompido sem fechar além; entrada por stop na barra de teste; alvo na 2ª perna | Ranges caps. 3–5 |
| 4 | **Spike e canal:** quebra da linha do canal e 2ª entrada (topo mais baixo/fundo mais alto) com alvo no **início do canal** | Trends caps. 22; Ranges cap. 10 |
| 5 | **Overshoot da linha de canal:** passa a paralela e fecha de volta em até 2 barras com barra de reversão; alvo na linha de tendência | Trends caps. 13–14 |
| 6 | **Gestão Brooks:** ½ em 2R, ¼ em 3R, ¼ com trailing; zero a zero só na metade do caminho; aperto pela barra de entrada forte | Ranges caps. 29–31 |
| 7 | **Filtro anti-barbwire / range apertado** aplicado a todos os setups, e saída no zero se a posição cair num range apertado | Ranges cap. 22 |
| 8 | **Fade de barra climática (≥1,8 ATR) na borda do range**, alvo no meio | Ranges cap. 21 |
| 9 | **Triângulo (3+ empurrões)**: entra no pullback após o rompimento; alvo = altura | Ranges cap. 23 |
| 10 | **Small pullback trend com trailing** (extremo da sessão nas primeiras barras e correções < 30%), sem alvo fixo | Trends cap. 24 |

**Prioridade sugerida:** 1, 2 e 6 primeiro (corrigem o motor atual e a gestão); depois 3, 4 e 7.

---

## 2.1 Resultado das hipóteses 1, 2 e 6 (testadas em 2026-11-15)
Implementado em `backend/brooks.py`: `leg_counts_fiel` (H2 só após nova perna abaixo da barra do H1; descarta pullback com barra forte contra;
pullback raso em relação à EMA), setup **S8** (stop na barra de sinal, alvo = perna 2 igual à perna 1) e gestões **"brooks"** (½ em 2R, ¼ em 3R,
¼ com stop móvel, zero a zero após 1R) e **"mm"** (posição inteira até o movimento medido, zero a zero na metade do caminho).

| Teste (4 pares, IS 60% / OOS 40%) | Melhor variante | IS | OOS | Veredito |
|---|---|---|---|---|
| S8 · H1 | gestão "mm", a favor do tempo maior | +0,005x (326) | −0,105x (524) | reprovado |
| S8 · M15 | "parcial", a favor | −0,17x | −0,23x | reprovado |
| S1-2 antigo · H1 com gestão "brooks" | grau A/B | −0,02x (1382) | −0,11x (2122) | reprovado |

**Leitura:** a contagem fiel e o alvo medido **melhoraram o in-sample** (de −0,05 para ≈0), mas não o bastante, e o OOS seguiu negativo,
positivo só no GBP/USD. A correção era necessária, mas não cria vantagem sozinha. O S8 entra no torneio ("Brooks Fiel", H1) para o ao vivo julgar.

## 2.2 Resultado das hipóteses 3, 4 e 7 (testadas em 2026-11-15)
| Hipótese | H1 (4 pares, 11,8 anos) | M15 (4 pares, ~2 anos) | Veredito |
|---|---|---|---|
| **S9 · teste do rompimento** (volta ao nível rompido em 2–15 barras e segura; alvo medido do spike) | ≈ −0,11x | melhor IS −0,13x | reprovado |
| **S10 · spike e canal** (quebra do canal + 2ª entrada; alvo no início do canal) | poucos trades, −0,11 a −0,34x | **selecionado**: IS +0,07x (168) → OOS **+0,11x** (125), mas positivo em só 2/4 pares | reprovado por pouco |
| **Validação do S10 em 4 pares nunca vistos** (USDCAD, USDCHF, NZDUSD, EURJPY; mesma variante congelada) | – | **−0,11x** (285 trades), só USDCHF positivo | **reprovado** |
| **Filtro anti-barbwire** aplicado a S1-2, S4, S8, S9, S10 | não melhorou nenhum | não melhorou | sem efeito |

**Lição:** o S10 foi o primeiro setup Brooks a passar do in-sample e a ficar positivo no out-of-sample, e mesmo assim caiu na validação em
pares novos. Bom resultado concentrado num par só (EUR/USD) é o retrato de sorte. O protocolo funcionou como deveria.
O S10 fica no torneio ("Spike e Canal", M15) para o teste ao vivo.

## 3. Notas completas por bloco
(Anexadas abaixo, na ordem: A, rompimentos · B, ímãs e pullbacks · C, ranges · D, gestão · E, Trends.)


---

# Notas de estudo — Al Brooks, *Trading Price Action: Trading Ranges*
## Bloco A: linhas 1–6305 (pré-textuais, Introdução, Parte I "Breakouts", Cap. 1–6)

> Paráfrases e sínteses próprias. Páginas = marcadores "=== PAGINA N ===" do texto extraído.
> Contexto: o livro foi escrito com base no Emini de 5 min; "tick" deve ser lido como 1 pip / fração do ATR em forex.

---

## 0. Material inicial (p. 12–67)

### Glossário — definições operacionais úteis (p. 12–26)
- **Breakout**: a máxima/mínima da barra ultrapassa algum preço relevante (swing, máxima/mínima de qualquer barra anterior, LTA/LTB, canal). **Barra de rompimento** geralmente é uma trend bar forte.
- **Breakout pullback**: correção pequena de 1 a ~5 barras, poucos barras após o rompimento, que se espera ser retomada. (p. 12)
- **Breakout test**: pullback que volta até perto do preço de entrada original (testa o stop no breakeven), podendo passar ou ficar alguns ticks aquém; pode ocorrer 1–2 barras depois ou 20+ barras depois. (p. 13)
- **Failed failure**: o rompimento falha (ex.: barra de reversão baixista após rompimento de alta e o preço perde a mínima dela), mas em poucas barras o preço volta a superar a máxima de uma barra anterior → a falha falhou; é um sinal secundário e mais confiável. (p. 14–15)
- **Gap (definição ampla)**: espaço entre quaisquer dois preços. Inclui gap de abertura, gap de média móvel (barra que não toca a EMA), e os equivalentes intradiários dos gaps clássicos (breakout, measuring, exhaustion) na forma de trend bars. (p. 15)
- **Micro measuring gap**: barra de tendência forte em que a barra anterior e a posterior não se sobrepõem (na alta: mínima da barra seguinte ≥ máxima da barra anterior). O ponto médio desse espaço serve para medir o movimento. (p. 18)
- **Pause bar**: na alta, barra cuja máxima não supera (ou supera por ~1 tick) a anterior. (p. 19)
- **Shrinking stairs**: 3+ extremos em tendência em que cada novo rompimento é menor que o anterior → perda de momentum. (p. 21)
- **Stairs**: tendência em degraus; cada pullback após o rompimento entra levemente na faixa anterior. (p. 22)
- Escala de linguagem do autor: "likely/probably/usually" = ≥60%; "unlikely" = ≤40%. (p. 17, 19, 26)
- Equação do trader: P(sucesso)×ganho > P(falha)×risco; na dúvida assumir 50%, quando confiante 60/40. (p. 24)

### Introdução (p. 27–52)
- Mercado em ~50/50 de movimento equidistante na maior parte do tempo; em tendências fortes pode chegar a 60–70%, mas por pouco tempo — ele "gravita para a incerteza" (faixa de negociação) e para zonas de suporte/resistência, geralmente a um movimento medido de distância. (p. 40–41)
- Tendências fortes = muitos pontos em poucas barras com pouca sobreposição; o primeiro pullback tende a ser seguido de teste do extremo. Se o pullback retrai ≥75%, a chance de voltar ao extremo cai muito. (p. 46)
- Persistência: em tendência a maioria das tentativas de reversão falha; em range, a maioria dos rompimentos falha (o autor fala em "70% ou mais" de que o que vem ocorrendo continue). (p. 50)
- Reversões bem-sucedidas normalmente primeiro rompem a LT com momentum e depois testam o extremo; divergência sem isso é estratégia perdedora. (p. 37)

### Sinais de força (p. 56–65)
- Lista de características de tendência forte: barras de tendência na direção, pouca sobreposição de corpos, sombras pequenas, gaps entre corpos (abertura acima do fechamento anterior), gaps de medição, ausência de clímax, pullbacks pequenos/laterais, 20 barras sem tocar a EMA, nenhum par de fechamentos consecutivos do lado oposto da EMA, "trending anything" (fechamentos, máximas, mínimas ou corpos em sequência).
- Barra de reversão mínima: corpo na direção ou fechamento além do ponto médio. As melhores: abertura perto/além do fechamento anterior; sombra oposta de 1/3 a 1/2 do range; pouca sobreposição; fecha além dos fechamentos/extremos de mais de uma barra; barra de entrada seguinte forte (não doji inside). (p. 61–62)

### Contagem de barras (p. 66–67)
- H1/H2/L1/L2/H3(cunha)/H4. Se o H4 falha, provavelmente não é mais pullback. (já testado pelo projeto)

---

## Parte I — Introdução "Breakouts: transição para nova tendência" (p. 68–85)
- Ideia central: o mercado vive tentando romper e tentando fazer cada rompimento falhar. Toda trend bar é um rompimento (e spike, gap e clímax). A decisão essencial: o rompimento terá continuidade ou falhará? (p. 68)
- **A maioria dos rompimentos falha**; entrar em todo rompimento é estratégia perdedora. (p. 68, 101)
- Termos: ponto de rompimento (breakout point) → teste (breakout test) → o espaço entre eles é o **breakout gap**. Rompimento significativo quase sempre é uma trend bar relativamente grande e sem sombras relevantes. (p. 68–69)
- **Contexto da tela inteira**: se a perna de alta forte ainda está abaixo das máximas de 20–30 barras atrás, provavelmente ainda é range → não comprar fechamento perto do topo; comprar só pullbacks. Se não há barras à esquerda naquele nível, comprar fechamentos com stop abaixo do spike é bom. (p. 69–70, 73)
- Institucionais compram o spike em pedaços e com tamanho reduzido (stop longe = posição menor). O primeiro pullback é causado por realização de lucro em resistência (alvo medido, LT, canal, nova máxima). (p. 70–71)
- Formas de entrar no rompimento: fechamento da barra de rompimento; fechamento da barra seguinte se também for de alta; limite no fechamento/mínima da primeira barra de pausa; limite na máxima da barra anterior ao rompimento (breakout test) com risco até a mínima da barra de rompimento; stop acima da barra de pausa; H1. Gerenciar como swing até o alvo medido. (p. 72)
- **Fade de spike contra a tendência**: em tendência de alta, uma trend bar baixista grande fechando na mínima é tentativa de reversão que geralmente falha → comprar no fechamento; alvo 1 = máxima da barra baixista; alvo 2 = movimento medido igual à altura da barra; stop ≈ altura da barra. Se vier 2ª e 3ª barra baixista forte, o always-in virou. (p. 72–73)
- Rompimento de nova máxima tem 3 desfechos: (1) nova compra (vai longe o bastante para um scalp); (2) realização (lateraliza); (3) venda forte (reversão → correção de ≥2 pernas e ≥10 barras). (p. 73–74)
- Em pullback de tendência de baixa forte, o rompimento da 1ª/2ª máxima do pullback costuma ser vendido (não é nova alta, é bear flag). (p. 75)
- Tendência madura: pullbacks maiores passam a se comportar como ranges → novos extremos viram tentativas de rompimento de range com tendência a falhar. (p. 77)
- **Barra de rompimento grande em tendência fraca** seguida de 3–4 barras menores sobrepostas (canal estreito): o mercado costuma voltar ao início do canal, entrando levemente no gap do rompimento; esse teste do gap geralmente leva à retomada, não à reversão. (p. 79)
- Em extremos de range há 3 desfechos (reversão, rompimento que falha e reverte, rompimento bem-sucedido) — só 1 vira tendência. (p. 80)
- Spike contra a tendência (ex.: 1–2 barras de alta grandes num canal de baixa) normalmente vira parte de bear flag. (p. 80)
- Clímax consecutivos (3 spikes de compra seguidos sem correção) → correção de ~10 barras, 2 pernas, abaixo da EMA. (p. 82)
- Comparação de força: se o spike de rompimento é mais forte que a barra de reversão, a reversão tende a falhar e vira breakout pullback. Comprar acima de uma barra de alta (sinal com corpo a favor) aumenta a chance. (p. 81–82)

## Cap. 1 — Exemplo de como operar um rompimento (p. 86–93)
- Após spike forte, P(movimento medido ≥ altura do spike) ≥ 60%, às vezes até 80% (estimativa do autor). Stop = 1 tick abaixo da mínima do spike → risco ≈ ganho com P≥60% = equação positiva. Se o spike continua crescendo depois da entrada, o risco é fixo mas o alvo sobe. (p. 86–87)
- Trailing prático: subir o stop para abaixo de uma barra de alta forte, ou para dentro do micro measuring gap (abaixo da mínima da barra que cria o gap). (p. 87–88)
- O spike termina quando aparece barra inside/baixista em vez de outra trend bar forte; começa a fase de canal. (p. 87)
- Comprar o rompimento de swing high com stop geralmente é pior que comprar o pullback (melhor risco, recompensa e probabilidade). (p. 89)
- Quando a tendência fica bilateral (pullbacks > 5 barras, mais profundos), parar de comprar fechamentos e só comprar pullbacks; depois passar a scalps vendidos. (p. 89–90)
- **Buy stop "de última chance"**: no primeiro pullback de um spike que tornou o mercado always-in, deixar ordem de compra 1 tick acima da máxima do spike; stop inicial abaixo da mínima do pullback menor. (p. 90)
- Após rompimento de alta de um swing, o mercado normalmente testa dentro do breakout gap; canal de 4 barras após o spike seguido de teste do início do canal. (p. 92)
- A primeira barra que supera a máxima anterior após 3 clímaxes de venda: realização de lucro causa o primeiro pullback de toda tendência forte. (p. 92–93)

## Cap. 2 — Sinais de força num rompimento (p. 94–115)
- Critério mínimo de sucesso: quem entrou no rompimento consegue ao menos um scalp. (p. 94)
- **Lista "rompimento forte"** (p. 94–96): corpo grande e sombras pequenas; spike de vários barras rompendo vários níveis (EMA, swings, LTs) por muitos ticks; barra em formação com retrações < 1/4 do tamanho; 2–3 barras seguintes com corpos ≥ média; spike de 5–10 barras sem pullback > 1 barra; rompe um swing por distância suficiente para scalp; mínima de alguma barra ≤1 tick abaixo do fechamento anterior; abertura acima do fechamento anterior; fechamento na máxima; micro gap; contexto favorável; vários dias de tendência recente; pressão compradora no range; primeiro pullback só após ≥3 barras, dura 1–2 barras, não atinge o ponto de rompimento nem o breakeven; a barra de rompimento "reverte" (fecha acima de) muitas máximas/fechamentos recentes (5 a 20+), sendo mais forte pelo fechamento que pela máxima.
- **Lista "rompimento que tende a falhar"** (p. 96–97): corpo pequeno/médio com sombra grande na ponta do rompimento; barra seguinte baixista (reversão ou inside) fechando perto da mínima com corpo ~médio; contexto de range de vários dias; rally de teste com barras sobrepostas, sombras e pullbacks; mínima da barra pós-trend bar abaixo da máxima da barra pré-trend bar (sem micro gap); primeiro pullback 2 barras após; pullback longo; retomada que faz topo mais baixo com barra de sinal baixista; supera a resistência por só ~1 tick; rompe um nível mas não os vizinhos; quem comprou no stop acima do swing não consegue scalp; barra em formação retrai >2/3, ou retrai ≥1/3 duas vezes; pullback abaixo do ponto de rompimento, sem gaps entre a mínima de uma barra e a máxima de 2 barras antes; pullback abaixo da mínima da primeira barra do spike; bate no breakeven.
- O rompimento é uma busca rápida por um novo preço de "valor" (novo range); probabilidade de continuidade tipicamente 60–70%. O canal após o spike geralmente define topo e fundo do range seguinte; no fim do canal a probabilidade favorece reversão para o meio. (p. 100–101)
- Ranges têm atração magnética para o meio; mesmo após rompimento que atinge um movimento medido, o preço tende a voltar ao range (base das final flags). (p. 101–102)
- Em spike-and-channel, o canal costuma ser retraçado até seu início, formando double bottom bull flag. (p. 103)
- Mesmo os rompimentos mais fortes falham ~30% das vezes. Rompimento muito forte: ≥3 trend bars com sombras pequenas e pouca sobreposição. (p. 104)
- Volume 10–20× a média aumenta a chance de follow-through (não necessário; não aplicável em forex spot). (p. 104)
- Barra excepcionalmente grande depois de tendência longa: ou acelera a tendência ou é clímax. Se o pullback retrai pouco da barra → H1/L1 de breakout pullback; se retrai além do ponto de rompimento → mais provável clímax; bulls esperam ~10 barras / H2. (p. 105)
- Após pullback (pequeno range), o rompimento dele mira um movimento medido igual à altura desse range. (p. 105–106)
- Regra geral: **fade se falhar; reentrar a favor se a falha falhar (breakout pullback); entrar no rompimento só se muito forte**. (p. 106)
- Ursos vendem no limite no swing high rompido e adicionam acima, saindo no teste do ponto de rompimento (a maioria dos pullbacks volta ao swing). (p. 107)
- **Flag rompendo para o lado "inesperado"** (bear flag rompendo para cima após L2/cunha disparar): costuma criar measuring gap e movimento medido; ursos presos não voltam a vender antes de 2 pernas. (p. 107; Fig. 2.2 p. 113)
- Última hora de dias de tendência: spikes de liquidação forçada sem follow-through. (p. 107–108)
- Fig. 2.1 (EUR/USD diário, p. 109–112): rompimento de 4 barras baixistas fortes → canal e movimento medido da abertura da 1ª ao fechamento da última barra do spike; o pullback reverteu antes de tocar o ponto de rompimento e a EMA → urgência; o espaço vira measuring gap ~ meio do movimento. Canais após spike costumam ter 3 empurrões.
- Barra cuja mínima e fechamento ficam abaixo das mínimas de 12–13 barras anteriores = reversão forte; todos os compradores dessas barras ficam presos. (p. 114)
- Barra de rompimento pequena também pode iniciar movimento longo se a seguinte tem corpo a favor e não volta abaixo do ponto de rompimento. (p. 115)

## Cap. 3 — Rompimento inicial (p. 116–125)
- Rompimentos fortes: barra maior que as anteriores, sem/pequenas sombras; série de trend bars com pouca sobreposição. Sinal de urgência: a barra seguinte abre no fechamento e nunca volta a ele (limites no fechamento não são executados). (p. 116, 118)
- Se a barra depois de um rompimento de 1–2 barras é pequena, doji, inside, com sombras grandes ou de cor oposta → rompimento pode falhar. (p. 116)
- Movimento medido comum: da abertura (ou mínima) até o fechamento (ou máxima) do spike, projetado a partir do fechamento/máxima. (p. 119–120) P(MM) > 70% num spike muito forte (estimativa).
- Setups claros e fáceis tendem a dar só scalps; os que vão longe costumam ser incertos/assustadores. (p. 117)
- Spike de baixa forte revertido por outside up bar: compradores grandes esperavam preço menor; quando entram, P(movimento equidistante a favor) ≥ 60%. (p. 121)
- Comprar acima de uma barra de alta forte é melhor que acima de doji. (p. 122)
- **Venda contra sinal de compra provavelmente falho**: vender acima da barra de sinal ruim (ex.: 3º empurrão, cunha) mirando o stop dos compradores fracos: risco 6 ticks para ganhar 8 com ~60% (exemplo). (p. 122)
- Armadilhas: barras grandes com sombra inferior longa/corpo pequeno numa tendência de baixa sem quebra de LT → vender 1 tick abaixo da mínima delas (onde ficam os stops dos compradores). (p. 123–124)
- Barbwire (3+ barras sobrepostas com doji): nunca comprar na máxima nem vender na mínima; esperar rompimento por trend bar que falhe. (p. 124)
- Outside bar forte que inicia nova tendência reseta a contagem de barras. Alvos de rali: máximas das barras de sinal de alta anteriores que falharam. (p. 125)

## Cap. 4 — Entradas de rompimento em tendências fortes existentes (p. 126–132)
- Em tendência forte, todo rompimento de extremo anterior é entrada válida, mas o pullback (H1/H2) quase sempre é melhor. (p. 126)
- Spike always-in com 3 trend bars fortes: os primeiros pullbacks são H1 (não espere H2). Limite abaixo da mínima da barra anterior; stop acima do H1; e buy stop acima da máxima do spike como última garantia. (p. 126)
- **Teste de força**: após o pullback, o rompimento da máxima do dia encontra mais compradores (anda o suficiente para scalp) → tendência forte; se reverte em 1–2 barras → comportamento de range. (p. 127)
- Entrada por stop em novo extremo → scalp, salvo tendência muito forte. Ursos vendem no limite no swing high, adicionam acima e saem no breakeven do 1º lote no teste. (p. 127, 129–130)
- Não comprar rompimento que seja 3º empurrão ou topo mais alto após quebra de LT. (p. 129)
- Sinais de força: nenhum fechamento abaixo da EMA e 20+ barras acima dela. (p. 132)

## Cap. 5 — Falhas, breakout pullbacks e breakout tests (p. 133–153)
- Sequência universal: rompimento → falha → (reversão) ou (breakout pullback → retomada). Todo início de pullback converte o rompimento em "falha" temporária; se a reversão dura só 1–2 barras, vira pullback. (p. 133)
- Se a tendência retoma, a barra de rompimento tende a virar **measuring gap**; se reverte, vira **exhaustion gap** e a barra contrária vira breakout gap. (p. 133)
- Quando força do rompimento ≈ força da reversão, olhar a barra seguinte à barra de sinal de reversão: se for barra forte de baixa → reversão continua; se for barra de reversão de alta → sinal de breakout pullback 1 tick acima dela. (p. 134)
- **Alvos típicos do pullback após rompimento de alta** (p. 135): ponto de rompimento; topo do spike (em spike-and-channel); topo do spike antes de final flag; último swing high em stairs; topo do range inferior (trending trading range); topo do 2º empurrão de cunha; **máxima da barra de sinal**; **mínima da barra de entrada** (se perder, geralmente numa barra forte de baixa, dá ao menos scalp); fundo da perna (double bottom); EMA/LT/swing.
- Sinais de falha mais provável: 2ª barra é reversão/inside de baixa forte, barra de rompimento não muito grande, rompimento é 3º empurrão, volta para dentro da linha de canal. Se vender e a barra seguinte for reversão de alta forte → reverter para comprado. (p. 136)
- **Breakout test** (volta até poucos ticks do preço de entrada) = setup particularmente confiável; colocar buy stop 1 tick acima da barra de teste. (p. 136)
- Se compradores voltam a vencer no teste → ao menos 2 pernas de alta (o rompimento = 1ª). Se vendedores vencem → 2 tentativas falharam, provável 2 pernas de baixa. (p. 136–137)
- **Breakout pullback sem rompimento real**: se o mercado corre forte até perto do extremo sem superá-lo e recua quietamente 1–4 barras, negocia-se como se tivesse rompido. (p. 137; Fig. 5.2 p. 142)
- Se houve uma perna forte cedo no dia, rompimento a favor mais tarde tende a funcionar; se o dia foi lateral com rompimentos de 1–2 barras, falhas viram reversões. (p. 137)
- "Breakeven" na prática: ativos tendem a "correr" stops por alguns ticks; aceitar um pequeno risco extra no teste em vez de sair e reentrar pior; ou reentrar 1 tick além da barra de teste. (p. 137–138, 144–145)
- Rompimento de range estreito de 1 barra: ~50/50 de falhar. (p. 138)
- Spikes por notícia contra a tendência (diário) costumam falhar; compradores entram no fechamento/mínima do spike. (p. 139)
- Fig. 5.2: rompimento de 3 barras fortes → pullback à EMA → L2 = um dos setups mais confiáveis. Range dos primeiros ~2h ≈ metade do range médio diário → espera-se trending trading range. (p. 141–142)
- Pullback de cunha topo pode fazer topo mais alto (não precisa ser lower high). Final flag: a flag cujo rompimento falha e reverte; pode reverter de extremo novo ou não. (p. 147, 150–153)
- Rompimento abaixo de double bottom que tenta reverter e falha = cunha falha → ~movimento medido. (p. 149)

## Cap. 6 — Gaps (p. 154–175)
- Classificação clássica: breakaway (início), measuring (meio), exhaustion (fim); só se classifica a posteriori. (p. 154)
- **Measuring gap**: alvo = (meio do gap − início da perna) projetado a partir do meio do gap. Costuma estar na fase de spike. (p. 154)
- **Exhaustion**: depois de dezenas de barras, em resistência, um novo gap/trend bar grande; se o mercado volta abaixo da máxima da barra anterior ao gap → fraqueza, esperar ≥10 barras e 2 pernas. Se aparece barra forte contrária e o always-in vira → exaustão confirmada + breakout gap oposto; barras entre eles = island. (p. 154–155)
- Após reversão: H1 fraco (doji pequeno ou barra baixista) → mais gente vende acima dele do que compra; H2 também tende a falhar; rompimento do range resultante mira altura do range (máxima até mínima do sinal H2), barra de rompimento vira measuring gap. (p. 156)
- "Todos os gaps são preenchidos" = na verdade "todos os preços anteriores são testados"; gaps são ímãs fracos, mais fortes quanto mais perto. (p. 157)
- Gaps intradiários: abertura de barra acima do fechamento anterior = sinal sutil de força; 2–3 consecutivos em barras de alta = touros fortes. (p. 157, 175)
- **Breakout gap intradiário**: entre a máxima da barra antes da trend bar e a mínima da barra depois (ou o corpo inteiro). Tolerância: o mercado pode furar 1–2 ticks abaixo da máxima da barra anterior; se fura mais que isso, a confiança cai; o rompimento só "morre" se perder a mínima da barra de rompimento. (p. 157–158)
- Se a tendência dura 5–10 barras e vem outra trend bar: pode ser gap comum, measuring ou exhaustion; outra barra forte em seguida aumenta a chance de measuring. (p. 158)
- **Gap de média móvel**: primeiro bar acima da EMA em tendência de baixa (mínima > EMA) → vender 1 tick abaixo; em range, gap bars servem para scalps até a EMA. (p. 158–159) (já testado parcialmente)
- **Quando usar o MM do gap**: só quando a distância início da perna→gap for ~1/3 a 1/2 do range médio diário. Gap no início de tendência quando o dia ainda está estreito → **não** realizar lucro no MM (é sinal de força, alvo curto demais). (p. 159)
- Procedimento: ponto de rompimento = swing high do range; teste = mínima da barra seguinte (ou mínima do pullback nas próximas barras); meio do gap = (ponto + teste)/2; alvo = meio + (meio − fundo da perna). (p. 159)
- **Gap negativo**: teste cai um pouco abaixo do ponto de rompimento; ainda usável mas menos confiável; stairs têm gaps negativos. (p. 160)
- Micro measuring gaps nas primeiras barras da tendência → o mercado costuma ir bem além; usar só como confirmação de força. (p. 160)
- **Gap de 3 barras**: em 3 barras consecutivas de alta, mínima da 3ª ≥ máxima da 1ª → gap/teste; frequentemente testado mas não preenchido. (p. 161)
- **Barra excepcionalmente grande após tendência longa** (especialmente rompendo linha de canal): raramente acelera; mais comumente é clímax → correção lateral/baixa de ~10 barras. Ursos vendem no fechamento, acima, no fechamento das 1–2 seguintes se fracas, ou abaixo. (p. 161)
- Múltiplos pontos de rompimento → múltiplas projeções; confluência com outros alvos = zona de realização. (p. 162)
- Bear spike-and-channel: correção volta ao topo do canal (fundo do gap) e tenta double top. (p. 162)
- Barra de canal que fecha vários ticks além do extremo anterior: observar se a próxima mínima fica acima da máxima anterior → possível measuring gap; se fecha o gap → exaustão. (p. 163)
- Fig. 6.3: range de abertura ≈ metade do range médio → espera-se dobrar o range → rompimento do range de abertura é measuring gap provável. Breakout test que errou o ponto de rompimento por 1 tick e virou para cima = força. (p. 167–168)
- Fig. 6.4: as 3 barras de maior corpo do dia levaram a reversões — trend bar grande depois de tendência longa = capitulação. (p. 173)
- **Entrada agressiva em micro gap**: após fechar a barra de rompimento, limite 1 tick acima da máxima da barra anterior ao rompimento, risco ~3 ticks; P ≈ 40% mas ganho muitas vezes o risco. (p. 173–174)
- MMs frequentemente começam na **abertura da primeira trend bar do spike**. (p. 175)

---

## 2. Regras codificáveis (só OHLC)

Notação: barra `i` = barra de rompimento. `ATR` = ATR(14) ou range médio de 20 barras. `corpo(i)=|C−O|`, `range(i)=H−L`, `corpo_med = média(|C−O|, 10–20 barras)`. Versões de alta descritas; baixa é o espelho.

### 2.1 Definir o "rompimento"
- **Ponto de rompimento (BP)**: máxima do range de N barras (ex.: `max(H[i−20..i−1])`) ou último swing high (fractal de 2–3 barras).
- **Barra de rompimento forte** (B):
  - `C[i] > BP` (fecha além, não só a máxima);
  - `corpo(i) ≥ 1.5 × corpo_med` (o autor: "maior que as barras recentes");
  - `C[i] ≥ L[i] + 0.75·range(i)` (fecha no quarto superior) e sombra superior `≤ 0.25·range(i)`;
  - "reverte" fechamentos: `C[i] > max(C[i−k..i−1])` e `C[i] > max(H[i−k..i−1])` com k ≥ 5 (mais forte com k ≥ 10–20).
- **Filtro de contexto "espaço à esquerda"**: `C[i] > max(H[i−30..i−1])` (não há preço acima à esquerda) → permitido comprar fechamento; caso contrário, só pullback (p. 69–70, 73).

### 2.2 Score de follow-through (barras i+1..i+3)
Pontos positivos (cada um +1):
1. `C[i+1] > O[i+1]` e `corpo(i+1) ≥ corpo_med` (follow-through bar);
2. `L[i+1] ≥ H[i−1]` (**micro measuring gap**);
3. `O[i+1] ≥ C[i]` (gap de corpo) ou `L[i+1] ≥ C[i] − 1 tick`;
4. 3+ barras consecutivas de alta com fechamentos crescentes;
5. `L[i+2] ≥ H[i]` (gap de 3 barras);
6. rompimento ≥ X do BP: `H[max(i..i+2)] − BP ≥ 0.3·ATR` (seria scalp para quem comprou no stop).
Pontos negativos (−1 cada):
- barra i+1 baixista com `corpo(i+1) ≥ corpo_med` e fechamento no terço inferior; ou inside bar baixista;
- `L[i+1] < H[i−1]` (sem micro gap);
- `H[i] − BP` < ~1 tick/0.05·ATR (rompeu "por um tick");
- sombra superior de B > 1/3 do range;
- rompimento é o 3º empurrão (3º swing high crescente recente).
**Uso**: score ≥ 3 → tratar como rompimento bem-sucedido (spike); ≤ −1 → candidato a falha.

### 2.3 Setup A — Compra no fechamento do spike (Cap. 1, 3)
- Gatilho: após B + barra i+1 de alta forte (score ≥ 2), comprar no fechamento de i+1 (ou i).
- Stop: 1 tick abaixo da mínima da 1ª barra do spike (`L[início_spike]`).
- Alvo: movimento medido = `C[último do spike] + (C[último] − O[primeira barra do spike])` (ou mínima→máxima).
- Filtro: espaço à esquerda (2.1); spike ≥ 2 barras; não depois de 2+ clímaxes consecutivos.
- Trailing: depois de um micro gap, stop para `L[barra que criou o gap] − 1 tick`.

### 2.4 Setup B — Breakout pullback / H1 de rompimento (Cap. 4, 5)
- Pré-condição: spike de rompimento com score ≥ 2 e ≥ 3 barras antes do 1º pullback.
- Pullback: 1–2 barras (máx. 5) com `L > BP` (ou não mais que 1–2 ticks abaixo) e que **não** atinge a mínima da barra de rompimento.
- Gatilho: buy stop 1 tick acima da máxima da barra de pullback; preferir barra de sinal com corpo de alta (p. 82, 90, 122). Alternativa: buy stop 1 tick acima da máxima do spike ("última chance").
- Stop: abaixo da mínima do pullback.
- Alvo: MM do spike ou 2×risco; parcial no extremo do spike.
- Invalidade: pullback que dura > 5 barras ou cai abaixo da 1ª barra do spike.

### 2.5 Setup C — Breakout test (volta ao preço de entrada)
- Entrada original hipotética: buy stop 1 tick acima da máxima da barra de sinal que gerou o rompimento (preço `E`).
- Teste: nas barras i+1..i+20, alguma `L` com `|L − E| ≤ 0.1·ATR` (pode passar ou ficar aquém por poucos ticks), sem fechar abaixo de `E − 0.2·ATR`.
- Gatilho: buy stop 1 tick acima da máxima da barra de teste.
- Stop: mínima da barra de teste − pequena folga (0.05–0.1 ATR).
- Alvo: novo extremo + MM (rompimento = 1ª perna, espera 2ª perna de tamanho similar).

### 2.6 Setup D — Measuring gap (Cap. 6)
- Detectar gap: `G_baixo = BP` (máxima da barra antes do rompimento ou swing rompido), `G_alto = mínima do 1º pullback/teste` (barra i+1 ou mínima do pullback em ≤ 5 barras). Gap positivo se `G_alto > G_baixo`.
- Meio `M = (G_alto + G_baixo)/2`; `alvo = M + (M − início_da_perna)`.
- Filtro do autor: só usar como alvo se `(M − início_da_perna)` estiver em ~1/3 a 1/2 do range médio diário; se menor, o gap é só sinal de força (não realizar lá).
- Uso: (a) alvo de saída para setups A/B/C; (b) se o preço chega ao alvo com fraqueza (barra de reversão), possível fade.
- Gap negativo (`G_alto < G_baixo`, pouco): projeção menos confiável.

### 2.7 Setup E — Fade do spike contra a tendência (p. 72–73, 91, 142)
- Tendência de alta definida (ex.: preço acima da EMA20 em ≥ 80% das últimas 20 barras e slope positivo).
- Barra baixista grande (`corpo ≥ 2× corpo_med`, fechamento no quarto inferior), que não é a 2ª barra baixista forte seguida.
- Gatilho: compra no fechamento dela, ou (mais conservador) buy stop acima da barra seguinte se esta tiver corpo de alta.
- Stop: ≈ altura da barra baixista abaixo da entrada.
- Alvo 1: máxima da barra baixista; alvo 2: MM = entrada + altura da barra.
- Cancelar se a barra seguinte também for baixista forte (always-in virou).

### 2.8 Setup F — Flag rompendo no sentido inesperado (p. 107, 113)
- Tendência de baixa + bear flag cujo L2/L3 (cunha) disparou (preço perdeu a mínima da barra de sinal) e, em ≤ 2 barras, volta acima da máxima da barra de sinal com trend bar de alta.
- Gatilho: buy stop acima da máxima da flag; stop abaixo da mínima pós-disparo; alvo = MM da altura da flag a partir do rompimento (measuring gap entre topo da flag e o 1º teste).

### 2.9 Setup G — Clímax / barra excepcional depois de tendência longa (p. 76, 105, 161, 173)
- Tendência com ≥ 20 barras, e barra com `range ≥ 2.5× range médio` na direção da tendência, idealmente o 2º/3º spike sem correção.
- Expectativa: correção lateral/contrária de ~10 barras, 2 pernas (não necessariamente reversão).
- Uso codificável: (a) **filtro** para não comprar fechamento dessas barras; (b) setup vendido se a barra seguinte for fraca: venda abaixo da mínima da barra seguinte, alvo = máxima da barra anterior ao clímax (fechar o gap) ou EMA.

### 2.10 Filtros gerais
- Rompimento de range estreito (`range do range ≤ 1×ATR`, muitas sobreposições/dojis) por 1 barra = 50/50 → evitar.
- Dia lateral com rompimentos de 1–2 barras nos dois sentidos → falhas tendem a virar reversões; dia com perna forte inicial → rompimentos a favor funcionam melhor.
- Range de abertura ≈ 1/2 do range médio diário → rompimento tende a dobrar o range (alvo = altura do range de abertura).

---

## 3. Números do autor (estimativas subjetivas, não estatísticas testadas)

| Afirmação | Contexto | Página |
|---|---|---|
| "Likely/probably/usually" ≥ 60%; "unlikely" ≤ 40% | Convenção do livro | 17, 19, 26 |
| Mercado ~50/50 de movimento equidistante na maior parte do tempo; 60–70% em tendência forte, por pouco tempo | Probabilidade direcional | 40–41 |
| Pullback que retrai ≥ 75% → chance de testar o extremo cai muito | Pullback de tendência | 46 |
| ~70%+ de que "o que está acontecendo continue" (reversões em tendência e rompimentos em range falham) | Persistência | 50 |
| Rompimento forte: ≥ 60% de chance de atingir MM ≈ altura do spike | Comprar fechamentos com stop no fundo do spike | 73, 86–87 |
| Às vezes até 80% para o MM do spike | Spike muito forte (T-Note) | 87 |
| > 70% de MM num trend-from-the-open muito forte | Fig. 3.1 | 119 |
| Probabilidade de follow-through de rompimento: ~60–70% | Rompimento como "período de certeza" | 100, 103 |
| Mesmo os mais fortes falham ~30% | Rompimentos fortes | 104 |
| Volume 10–20× a média aumenta chance de follow-through | (não aplicável a forex OHLC) | 58, 104 |
| Após outside up forte revertendo spike baixista: ≥ 60% de mover 2 pts antes de cair 2 | Fig. 3.2 | 121 |
| Vender sinal de compra fraco: ~60% de ganhar 8 ticks arriscando 6 | Fig. 3.2 bar 15 | 122 |
| Rompimento de 1 barra de range estreito: tão provável falhar quanto continuar (~50%) | Cap. 5 | 138 |
| Comprar 1 tick acima da barra pré-rompimento após fechamento do rompimento, risco ~3 ticks: ~40% de acerto, mas ganho muitas vezes o risco | Micro gap / breakout gap | 173–174 |
| Scalp com alvo < risco exige ≥ 70% de acerto | Glossário | 21 |
| Clímax consecutivos (2–3) → correção de ≥ 10 barras e 2 pernas | Recorrente | 82, 111, 141 |
| Só 1 de 3 desfechos em extremo de range vira tendência | Range | 80 |
| MM do gap só útil quando perna até o gap ≈ 1/3 a 1/2 do range médio diário | Gaps | 159 |

---

## 4. Hipóteses para testar (diferentes das já testadas)

> Custos ~0,8 pip; usar H1 / M15 / M5. Medir em múltiplos de ATR para comparabilidade entre pares. Todas usam OHLC apenas.

**H-A1 — "Follow-through score" no fechamento da 2ª barra (Setup A)**
Comprar/vender no fechamento da barra i+1 quando a barra i rompe a máxima/mínima de 20 barras com corpo ≥ 1,5× média e fechamento no quartil extremo, **e** i+1 confirma (corpo a favor ≥ média + micro gap `L[i+1] ≥ H[i−1]`). Stop no extremo oposto do spike; alvo = MM do spike (abertura da 1ª barra → fechamento da última). Filtro "espaço à esquerda": fechamento acima da máxima de 30–50 barras. Previsão do autor: ≥ 60% de atingir o MM com R:R ≈ 1. Testar também a versão sem o micro gap para isolar seu valor preditivo.

**H-A2 — Micro measuring gap como preditor de continuação (estudo de evento antes de estratégia)**
Para toda trend bar forte (corpo ≥ 1,5× média), comparar a distribuição de retornos futuros (MFE/MAE em ATR, 5–20 barras) entre os casos com gap (`L[i+1] ≥ H[i−1]`) vs. sem gap (`L[i+1] < H[i−1]`), e vs. o gap de 3 barras (`L[i+2] ≥ H[i]`). Se a diferença for significativa líquida de custo, usar como filtro de entrada a mercado no fechamento de i+1, stop abaixo de `L[i+1]` (curto) e alvo = MM a partir do meio do gap.

**H-A3 — Breakout test no preço de entrada (Setup C)**
Após rompimento de máxima de 20 barras com score ≥ 2, esperar o primeiro retorno (até 20 barras) com mínima dentro de ±0,1 ATR do nível de rompimento (BP) **sem** fechar abaixo de BP − 0,2 ATR e sem perder a mínima da barra de rompimento. Entrar 1 pip acima da máxima da barra de teste; stop sob a mínima do teste; alvo = extremo do rompimento + altura (BP − início da perna), i.e., "2ª perna". O autor o considera "particularmente confiável". Diferente do já testado (lá era falha de rompimento; aqui é a continuação após teste bem-sucedido).

**H-A4 — Measuring gap como alvo de saída/fade (Setup D)**
Detectar gaps positivos entre BP e a mínima do 1º pullback (≤ 5 barras após o rompimento). Duas variantes: (a) usar o alvo `M + (M − início)` como take-profit para H-A1/H-A3 vs. alvo fixo 1R/2R — o alvo do gap melhora a expectativa? (b) quando a perna até o gap estiver entre 1/3 e 1/2 do range médio diário (em H1, range diário médio; em M5/M15, range da sessão), avaliar se o preço reverte ≥ 0,5 ATR ao tocar o alvo (fade com barra de reversão). Testar a regra do autor de que gaps "cedo demais" (perna < 1/3 do range diário) devem ser ignorados.

**H-A5 — Fade da barra de clímax contra-tendência (Setup E)**
Em tendência definida (EMA20 inclinada e ≥ 80% das últimas 20 barras do mesmo lado), quando surge uma única barra contra-tendência com corpo ≥ 2× média e fechamento no quartil extremo, comprar no fechamento dessa barra (a favor da tendência); stop = 1× altura da barra; alvo 1 = extremo oposto da barra, alvo 2 = 1× altura. Cancelar/sair se a próxima barra também for forte contra. Ideia diferente dos pullbacks H1/H2 testados: o gatilho é a própria barra grande, não a contagem de pernas.

**H-A6 — Flag que rompe no sentido inesperado (Setup F)**
Em tendência de baixa, após um L2 ou L3 (cunha) disparar, se em até 2 barras o preço superar a máxima da barra de sinal com trend bar de alta (fechamento no quartil superior), comprar; stop abaixo da mínima pós-disparo; alvo = MM da altura da flag projetada a partir do rompimento. Espelho para bull flags. Mede o "trapped traders" de forma objetiva e é distinto do failed breakout de range de 20 barras já testado (aqui o padrão base é a flag, e o trade é a favor do rompimento da flag para o lado oposto ao esperado).

(Extras de baixa prioridade: (i) filtro "clímax" (barra ≥ 2,5× range médio após ≥ 20 barras de tendência) como veto para entradas a favor; (ii) range de abertura de sessão (Londres/NY) ≈ 1/2 do range médio diário → rompimento mira dobrar o range.)


---

# Notas B — Brooks, *Trading Ranges*: Ímãs (Parte II, cap. 7–10) e Pullbacks (Parte III, cap. 11–20)

Bloco lido: linhas 6306–12458 (págs. ~176–361). Notas e paráfrases minhas; sem reprodução do texto original.
Contexto do autor: quase tudo foi pensado no Emini de 5 min (tick, pontos); para forex vale a lógica, mas os números absolutos (ticks) não se transferem.

---

## 1. Ideias-chave por capítulo

### Introdução da Parte II — Ímãs: suporte e resistência (p. 176–189)
- Suporte/resistência funcionam como **ímãs**: o preço tende a ir até eles. Quando há um ímã próximo, Brooks recomenda operar só **na direção do ímã** até ele ser atingido; depois avaliar se reverte, lateraliza ou atravessa (p. 176).
- O ímã diz o destino, não o caminho: pode haver pullbacks grandes no meio (p. 176).
- Tendência tem inércia: a maioria dos suportes **não** para uma tendência de baixa; mas **toda** reversão acontece em algum suporte/resistência. Por isso trades de reversão com ~40% de acerto ainda podem ter expectativa positiva se o alvo for muitas vezes o risco (p. 176).
- Ímãs são, acima de tudo, **lugares para realizar lucro**. Sair exige um sinal mais fraco do que entrar contra (p. 177).
- O mercado costuma **ultrapassar um pouco** o ímã; se a tendência volta, passa mais e reverte uma **segunda vez**, isso é um setup contra-tendência mais confiável, sobretudo com boa barra de reversão (p. 177).
- Lista de ímãs: LTA/LTB, linhas de canal, médias móveis de qualquer TF, alvos de measured move, topos/fundos de swing, mínima da barra de entrada compradora / máxima da vendedora, máxima da barra-sinal compradora / mínima da vendedora, máxima/mínima/abertura/fechamento de ontem, extremos e fechamento de barras grandes, pivôs, Fibonacci, bandas (p. 177–178).
- Definição operacional: um preço só é "suporte" se houver desequilíbrio direcional — ele fala em ~60%+ de chance de um repique do tamanho de um scalp; 52–53% não conta (p. 178).
- **Efeito vácuo**: quando o preço se aproxima de um ímã, o lado contrário se afasta esperando o toque → barra forte na direção do ímã, que muitas vezes é seguida de reversão imediata no ímã (p. 179–180).
- Testes repetidos (4–5) de um suporte aumentam a chance de rompimento; se o preço fica 10–20 barras abaixo da média sem compradores, tende a virar tendência de baixa ou range abaixo dela. Suporte rompido vira resistência (p. 180–181).
- Qualquer canal ascendente deve ser tratado como bear flag (um dia rompe para baixo) e vice-versa (p. 189).
- Em tendência forte o preço passa da maioria dos ímãs; mas, mesmo assim, measured moves muitas vezes funcionam "no tick" (p. 185).

### Cap. 7 — Measured moves baseados na primeira perna (spike) (p. 190–201)
- Measured move = segundo swing do mesmo tamanho que o primeiro. Justificativa do autor: se você compra no topo de um spike com stop abaixo do início dele (risco = altura do spike) e acredita em ≥60% de acerto, a estratégia só fecha a conta se o alvo ≥ risco for atingido ~60% das vezes (p. 190).
- MM baseado em spike tende a terminar em range; MM baseado em range tende a gerar spike (p. 190–191).
- **Leg1 = Leg2** (ABC / AB=CD): alvo = C + (B − A). Prefere chamar de perna 1, pullback, perna 2 (p. 191).
- Também se usa para estimar o fim de um pullback de duas pernas: comprimento da 1ª perna de queda subtraído do topo do pullback (p. 192).
- **Spike forte**: alvo preferido = (fechamento da última barra do spike − abertura da primeira) somado ao fechamento da última. Variações: mínima da 1ª até fechamento/máxima da última. Usar primeiro o alvo **mais próximo/conservador**; só olhar o próximo se o primeiro for ultrapassado (p. 192–193, 200).
- O spike termina na primeira **barra de pausa** (doji, cauda grande contra, corpo oposto) (p. 193, 200).
- Spike pode gerar MM em qualquer direção — inclusive para o lado oposto se falhar (ex.: rali na abertura que falha na média e cai uma MM) (p. 201).
- Após o spike, o canal costuma ir até o alvo e então corrigir até o **início do canal**, onde frequentemente se forma fundo duplo (p. 194).
- Probabilidade direcional: ~50% no meio de um range; 60–70% logo após spike forte; cai para ~50–55% quando o canal já percorreu metade do caminho até o alvo (p. 192, 194).
- Leg 1 nem sempre termina na mínima absoluta: às vezes a correção começou antes (correção "flat" com mínima mais baixa) e o MM correto parte de outro pivô (p. 197–198).
- Rompimento falho acima de um topo duplo vira, na prática, um **wedge top** (3 empurrões) (p. 198).

### Cap. 8 — Measured moves com gaps e ranges (p. 202–211)
- No diário, o meio de um gap costuma ser o meio da perna (p. 202).
- Intraday: **measuring gap** = espaço entre o **ponto de rompimento** (máxima do swing rompido) e a **mínima do primeiro pullback/pausa** após o rompimento. Se as barras seguintes ainda forem grandes de tendência, esperar a primeira barra pequena/oposta/doji; sua mínima é o topo do gap (p. 202).
- Se o ponto de rompimento não estiver claro, usar o **meio da barra de rompimento** como meio da perna (p. 202).
- Alvo = meio do gap + (meio do gap − início da perna) (p. 204, 267).
- **Gap negativo**: pullback volta abaixo do ponto de rompimento; ainda dá para usar o meio, mas é menos confiável; nesse caso costuma funcionar melhor (ponto de rompimento − fundo do range inicial) projetado (p. 202, 205).
- Altura do range anterior também serve como medida; tudo é aproximado (p. 203).
- Começar a medição pelo **início da perna atual** (alvo mais próximo) antes de pernas maiores (p. 209).
- Estar no alvo não basta para operar contra: precisa de força contra-tendência prévia (ex.: rompimento de LT, gap bar acima da EMA) (p. 203, 209).
- Duas pernas fortes até o alvo seguidas de pausa → frequentemente vem correção de ≥2 pernas que pode testar o ponto de rompimento (p. 203).
- Rompimento de flag: segurar parte da posição até o MM (p. 210).

### Cap. 9 — Reversões terminam em barras-sinal de reversões anteriores que falharam (p. 212–214)
- Numa tendência de baixa com várias tentativas compradoras falhas, os preços de entrada e as **máximas das barras-sinal** dessas tentativas viram alvos quando uma reversão finalmente funciona; muitas vezes o rali vai até a **mais alta** delas antes de um pullback relevante (p. 212).
- Racional: quem fez preço médio sai no zero na primeira entrada; e a probabilidade direcional estava a favor dos vendedores naquele preço da última vez (p. 212–213).
- Muitas vezes forma topo duplo com uma dessas barras de entrada (p. 213).

### Cap. 10 — Outros ímãs (p. 214–217)
- Operar a favor da tendência até o ímã ser testado e, de preferência, ultrapassado; só operar contra se já houve força contrária (quebra de LT) ou se o movimento é pullback de TF maior (p. 215).
- Ímãs adicionais: início do canal em spike-and-channel; topos/fundos recentes (base de double top bear flags / double bottom bull flags); pontos de rompimento; gaps (incluindo gaps de média); o extremo da tendência após qualquer pullback; ranges anteriores (extremos e meio); meio do range do dia; **final flags** (preço volta à flag e sai pelo outro lado); stops de barras de entrada/sinal; preço de entrada (teste de rompimento); **extremo oposto de uma barra de tendência enorme**; alvos usuais de scalp/swing; **um movimento igual ao stop necessário**; números redondos (p. 215–216).
- Barra enorme com caudas pequenas: o mercado costuma ir buscar os stops além dela e depois retomar a direção da barra (p. 217).

### Introdução da Parte III — Pullbacks (p. 218–241)
- Todo pullback é um pequeno range; todo range é pullback num TF maior. No gráfico atual, a maioria dos rompimentos de range falha, mas a maioria dos rompimentos de **pullback** funciona (p. 218).
- Pullbacks nascem da realização de lucro em alvos (resistências, ou X ticks acima de uma barra-sinal) (p. 218–219).
- Evolução: tendência forte → H1; amadurecendo → H2, triângulo, wedge bull flag; depois correções de duas pernas com mínima mais baixa (H2 grande); depois range (p. 219–221).
- Após romper um range numa tendência, o mercado costuma andar **~uma altura do range** (p. 221).
- A última perna de um pullback é muitas vezes um **micro canal** contra a tendência; o rompimento dele anda 1–2 barras e frequentemente tem tentativa de falha (p. 222).
- Definição estrita de pullback: barra que ultrapassa o extremo da anterior contra a tendência; definição útil: qualquer pausa (inside, barra oposta, doji) (p. 223).
- Num canal, o mercado tende a voltar à **primeira área de negociação bilateral** (início do canal; topo de um wedge de baixa) (p. 223–224).
- Pullbacks costumam ter **duas pernas**; com uma ou três também são comuns. Ao romper a máxima da 1ª perna de um pullback numa tendência de baixa forte, mais vendedores que compradores aparecem (p. 224).
- Duas pernas podem ser inferidas: uma barra de baixa numa sequência de altas já é a perna A mesmo sem fazer mínima menor; barra de alta com máxima abaixo do topo = B; nova barra de baixa ou mínima abaixo da anterior = C. Quanto mais inferência, menos confiável (p. 225).
- Se a tendência terminou em clímax ou padrão claro de reversão, **não** comprar pullbacks da tendência velha (p. 225).
- Todo pullback começa com algum padrão de reversão que assusta (p. 226, 234).
- Pausas de 1–2 barras no topo são difíceis; só vale H1/L1 no **início de tendência forte** (ex.: 3 barras de alta fechando perto da máxima). Se o trade anterior veio de um H2, desconfiar: pullbacks costumam ficar mais fundos, não mais rasos (p. 226–227).
- Pullback pequeno: entrar logo que termina. Pullback grande (contra-movimento forte): esperar o segundo sinal / breakout pullback (p. 227).
- Pullback que retrai **≥75%** reduz muito a chance de voltar ao extremo (melhor pensar em nova tendência) (p. 231–232).
- Em tendência forte é melhor entrar a mercado do que esperar um pullback que talvez não venha (p. 232–233).
- Canais muito inclinados: não operar o primeiro rompimento da LT; esperar o **breakout pullback** (topo mais baixo, topo duplo ou topo mais alto) (p. 239–240).

### Cap. 11 — Sequência do primeiro pullback (p. 242–251)
- Cada tipo de pullback tem um "primeiro"; cada primeiro costuma ser seguido de teste/novo extremo. Ordem típica numa alta: barra → LT menor → toque na média (20 gap bar) → fechamento abaixo da média → barra inteira abaixo da média (MA gap bar) → quebra de LT maior → depois disso, teste do extremo e correção de ≥2 pernas ou reversão (p. 242–247).
- Lista de sinais de enfraquecimento (corpos menores, caudas, sobreposição, doji, corpo contrário, H1, H2 de 5–10 barras, wedge/triângulo de 5–15 barras, ...) (p. 242–245).
- Pullbacks crescem à medida que a tendência envelhece (p. 245).
- Se o preço não sai da média em 10–20 barras, os compradores querem desconto maior (p. 246).
- Depois de vários trades vencedores seguidos (H1, H1, H2), desconfiar de um novo H1 sem pullback maior — possível final flag (p. 246).
- Testes sucessivos da média que penetram cada vez mais: cuidado com entradas a favor da tendência (p. 249–250).
- Range lateral dentro de tendência: comprar perto da base, não comprar rompimento do topo (p. 247).

### Cap. 12 — Double top bear flags e double bottom bull flags (p. 252–270)
- Pullback numa alta é uma mini tendência de baixa que pode terminar num **fundo duplo** → double bottom bull flag (um H2 especialmente confiável). Simétrico para topo duplo em baixa (p. 252).
- Mecânica: touros defendem seus stops sob a última mínima mais alta; ursos defendem o último topo mais baixo (p. 252–253).
- Se o mesmo pullback tem topo duplo e fundo duplo → breakout mode; o momentum anterior desempata (p. 252–253).
- O primeiro fundo mais alto de uma nova alta costuma ser double bottom bull flag (p. 255).
- Em spike-and-channel, o teste do início do canal forma fundo duplo com ele, mesmo que dezenas de barras antes (p. 254, 259).
- **Falha que falha**: fundo duplo rompido para baixo que reverte para cima em 1–2 barras = fundo de **três empurrões** (funciona como wedge). Se o rompimento para baixo segue, há MM para baixo da altura do padrão (p. 255, 269).
- Entrada padrão de flag: buy stop 1 tick acima da barra anterior; stop 1 tick abaixo da barra-sinal; após fechar a barra de entrada (se for barra de tendência), subir stop para abaixo dela (p. 256).
- Alvo mínimo após rompimento do pequeno range: MM da altura do range (p. 256). Após o teste do fundo do canal, repique mínimo ≈ **25% da altura do range** (p. 259, 260, 326).
- Os fundos não precisam ser iguais; pequenos undershoots/overshoots são normais (p. 259, 265).
- Fundo duplo seguido de forte subida a partir do segundo fundo e lateralização logo após o rompimento (sem pullback) → muitas vezes vira tendência forte (p. 264).
- Rompimento falso de 1 tick abaixo do primeiro fundo, duas vezes → wedge bottom falho; se perder, MM para baixo (p. 262–263).
- Clímaxes consecutivos (2–3 spikes) → correção de ≥2 pernas e ≥10 barras (p. 265, 270).

### Cap. 13 — Twenty gap bars (p. 271–276)
- 20+ barras seguidas sem tocar a média = tendência forte mas esticada; o primeiro toque costuma dar scalp de alta probabilidade para teste do extremo, **se não houve reversão clara antes** (p. 271).
- Melhor esperar entrada por price action (reversão + stop) do que limit na média, porque o pullback pode atravessá-la (p. 271).
- Depois, vem o primeiro **MA gap bar** (barra inteira do outro lado): comprar 1 tick acima da máxima da barra anterior; se falhar, aceitar uma segunda entrada; nunca uma terceira (p. 271).
- Swingar parte; mas, se houve clímax/movimento parabólico antes, a correção tende a ter ≥2 pernas e ≥10 barras → um toque de uma perna só na média é compra arriscada (p. 272, 275).
- Se a tendência virou range (20–30 barras laterais), o primeiro gap bar já não é setup confiável (p. 276).

### Cap. 14 — First moving average gap bars (p. 277–281)
- Primeiro MA gap bar numa tendência forte → normalmente teste do extremo (máxima mais alta ou mais baixa). Esse pullback costuma quebrar a LT; depois do teste, correção de 2 pernas ou reversão (p. 277).
- "Segundo MA gap bar" = segunda tentativa de fechar o gap até a média; probabilidade alta de rali negociável (p. 277).
- Sem tendência forte, fade de gap bar é só scalp até a média, e só se houver espaço (p. 278, 279–280).

### Cap. 15 — Horários-chave (p. 282–287)
- Emini (horário do Pacífico): 7:00/7:30 (relatórios), 11:00–11:30 (stop run contra-tendência em dias de tendência), meio-dia. Em dias de range, armadilha de rompimento do lado oposto perto de 11:30 (p. 282, 286).
- O stop run costuma quebrar a LT maior; o novo extremo que se segue prepara trade oposto na manhã seguinte (p. 282–283).
- Para forex: não transferível diretamente; a ideia seria "armadilhas em horários de liquidez/notícias".

### Cap. 16 — Contando pernas (p. 288–292)
- Depois de qualquer movimento, o mercado tenta revertê-lo, muitas vezes em duas tentativas; toda perna tenta se subdividir em duas (p. 288).
- Duas pernas num canal apertado (ex.: wedge) podem ser só subdivisões da 1ª perna — especialmente se o número de barras é pequeno em relação ao padrão corrigido (wedge de 2 h corrigido por 6 barras → falta perna) (p. 288–289).
- Spike-and-channel é, por definição, um movimento de duas pernas (p. 290).
- Teste perfeito de rompimento (mínima exatamente na máxima da barra-sinal original) → alta chance de MM (p. 290).

### Cap. 17 — Contagem de barras: H1–H4, L1–L4, ABC (p. 293–336)
- Definição base: num movimento lateral/de baixa **dentro de alta ou range**, a primeira barra cuja máxima supera a máxima da barra anterior é H1 (fim da 1ª perna). Se o mercado **continua de lado/para baixo**, a próxima ocorrência é H2 (p. 293).
- **Exigência de força**: entre H1 e H2 precisa haver pelo menos uma pequena quebra de linha de tendência; sem isso, H1 e H2 são só parte de um canal de baixa (1ª perna complexa) — não comprar (p. 293; ilustrado na p. 313–314).
- H2 pode ter entrada mais alta que H1 em alta forte (p. 293).
- **H2 em tendência ≠ H2 em range**: em tendência de alta, H2 costuma estar na/acima da EMA e pode-se comprar perto da máxima do dia. Em range, só comprar H2 **abaixo da média e perto da base**; H2 acima da média perto do topo de range tende a falhar → até vender com limit na máxima da barra-sinal (p. 294).
- Em tendência de baixa clara **não** procurar H1/H2 — eles têm ~40% de acerto e viram oportunidade de vender acima da máxima da barra anterior (p. 295–296). Simétrico: em alta clara, comprar abaixo da mínima da barra anterior.
- Range apertado/barbwire: a contagem não funciona; não operar (p. 296–297, 324).
- Variações: uma barra de baixa (ou duas) já pode ser a 1ª perna mesmo sem a próxima superar a máxima; a entrada seguinte é tecnicamente H1 mas trata-se como H2 (p. 297).
- **Evolução após falha do H2**: se a barra-sinal do H2 é perdida, observar o momentum da quebra: quebra fraca/formato de cunha que reverte numa linha de canal → **H3 = wedge bull flag**, compra confiável; quebra forte (barras grandes de baixa) → **recomeçar a contagem** e esperar ≥2 pernas a mais (H4); se o H4 falhar, provavelmente é tendência de baixa (p. 297–298, 304).
- H4 muitas vezes = H2 de TF maior (cada perna subdividida) ou spike-and-channel de baixa (p. 295, 298).
- Barras-sinal de H4/L4 pequenas (doji) costumam ter o stop "violinado" por 1 tick: usar stop alguns ticks além da barra ou stop monetário (p. 299, 305, 320).
- H1/L1: só na **fase de spike de tendência forte**, sem clímax, e não no topo de range. Três critérios para L1: tendência de baixa forte, spike de baixa forte, sem clímax de venda forte (p. 300–302). H1 no topo de range com doji é fade (p. 302, 311).
- O terceiro H1 consecutivo: só scalp (p. 295).
- H1/L1 mais confiáveis = falso rompimento de **micro linha de tendência** durante o spike (p. 300, 309).
- H3/L3 = wedge; em tendência contrária chamar de wedge bottom/top (reversão) e não de H3/L3 (p. 299).
- Wedge com 1ª perna desproporcionalmente forte funciona como "L2" (as duas pernas seguintes são uma só) (p. 306).
- Falha de H2/L2 definida: preço ultrapassa o extremo do padrão antes de atingir lucro de scalp (p. 303).
- Quem entrou cedo contra a tendência deve sair (ou virar) no L2/L3 — por isso o L2 abaixo da média funciona: é exatamente onde os comprados prematuros saem (p. 307, 314–315).
- H2 em tendência é mais confiável que em range; normalmente forma-se na média ou perto dela (p. 305–306). O segundo teste da média costuma ficar mais perto ou penetrar mais que o primeiro; L2 longe da média é pior (p. 323–324).
- Não operar contagem mecanicamente: ex. 4ª barra de baixa seguida, 2ª perna muito menor que a 1ª → esperar (p. 308). H4 sem nenhuma força nas pernas anteriores não vale (p. 318).
- Um setup contra-tendência (L2 em alta) sem quebra prévia de LT quase sempre falha e vira ótima entrada a favor (H2) (p. 322).
- Falha do L4 numa alta → disparada de ~MM da altura do padrão L4; o primeiro bear bar do canal vira ímã (p. 320–321).

### Cap. 18 — Wedges e outros pullbacks de três empurrões (p. 337–350)
- Pullback contido entre LT e linha de canal convergentes: horizontal = triângulo; inclinado contra a tendência = wedge, rompe a favor (p. 337).
- O essencial é ter **três empurrões contra a tendência**, não o formato perfeito; o 2º empurrão muitas vezes passa o swing anterior (p. 337, 348).
- **Wedge pullback (a favor)**: entrar já no primeiro sinal. **Wedge de reversão (contra)**: esperar 2º sinal/breakout pullback (p. 337).
- Wedge flags costumam durar **10–20 barras**; wedges de reversão precisam ~20+ barras e linha de canal clara (p. 337).
- Spike-and-channel contra a tendência é um tipo comum de wedge pullback; o canal pode até ser paralelo (p. 338).
- O 3º empurrão prende os contra-tendência que acham que virou (p. 338).
- Wedge inclinado (não importa contexto) tende a sair pelo lado oposto à inclinação (p. 338).
- Wedge íngreme / 7ª barra seguida no mesmo sentido: preferir esperar fundo mais alto (p. 341–342).
- Wedge bull flag que falha (sem boa barra-sinal, entra em range apertado e rompe para baixo) → possível MM para baixo (p. 350).
- Wedges/padrões falhos frequentemente levam a measured moves (p. 321).

### Cap. 19 — Dueling lines (p. 351–355)
- Pullback contido por linha de canal terminando exatamente numa linha de suporte/resistência de TF maior (LT da tendência maior, fundo anterior horizontal, média) → trade a favor da tendência maior (p. 351).
- Forma mais confiável: pullback em canal com 3 empurrões, barra-sinal que fura a linha e reverte (p. 351).
- Pullback íngreme até a intersecção → esperar 2ª entrada (fundo mais alto) (p. 353).

### Cap. 20 — "Reversões": topos/fundos duplos e OCO (p. 355–361)
- Esses padrões são, na maioria das vezes, **continuação**: OCO de topo numa alta é triângulo / wedge bull flag (três quedas: após ombro esquerdo, cabeça, ombro direito) (p. 356, 359).
- A entrada clássica de topo duplo (venda abaixo do vale) raramente funciona porque ~80% dos rompimentos falham; os experientes vendem no segundo topo ou no topo mais baixo seguinte (p. 357–358).
- Rompimento do pescoço sem follow-through = oportunidade de compra (p. 360).

---

## 2. Regras codificáveis (somente OHLC)

Notação: `O,H,L,C` da barra i; `ATR` ou "corpo médio" de N barras como régua; `EMA20`.

### 2.1 Spike (base dos alvos)
- **Barra de tendência de alta**: `C>O`, corpo ≥ X% do range (ex. 60%), fechamento no terço superior.
- **Spike de alta**: ≥3 barras de tendência de alta consecutivas, cada `O_i ≥ C_{i-1} − pequena tolerância` (pouca sobreposição) e caudas pequenas.
- **Fim do spike**: a primeira barra de pausa (doji, corpo de baixa, cauda inferior grande, ou corpo < metade do anterior). O spike termina na barra anterior.
- Stop teórico: 1 tick abaixo da mínima (ou abertura) da primeira barra do spike.

### 2.2 Alvos de measured move
1. **Spike forte (preferido)**: `alvo = C_ult + (C_ult − O_prim)`. Alternativas (mais longe): `L_prim→C_ult`, `L_prim→H_ult`, `O_prim→H_ult`. Regra: sempre o alvo mais próximo primeiro; só considerar o próximo se o anterior for ultrapassado.
2. **Leg1 = Leg2**: pivôs A (início), B (fim da perna 1), C (fim do pullback). `alvo = C + (B − A)` (alta); simétrico na baixa. Atenção: A pode não ser o extremo absoluto (correções "flat").
3. **Pullback de duas pernas**: fim esperado da perna 2 = `topo do pullback (B) − (A − B_1ª perna)`, i.e., perna 2 ≈ perna 1.
4. **Altura de range**: após rompimento de um range [Lr, Hr]: alvo = `Hr + (Hr − Lr)` (alta). Vale para double bottom/top flag, OCO falho, wedge falho, padrão L4 falho.
5. **Measuring gap**: ponto de rompimento `P = máxima do swing rompido`; `G = mínima da primeira barra de pausa/pullback após o rompimento`. Se `G > P` → gap positivo; `meio = (P+G)/2`; `alvo = meio + (meio − início da perna)`. Se `G ≤ P` → gap negativo (menos confiável); alternativa: `alvo = P + (P − fundo do range inicial)`. Sem P claro: `meio = (H+L)/2 da barra de rompimento`.
6. **Gap diário**: `meio = (H_{ontem} + L_{hoje})/2` (gap de alta); alvo = meio + (meio − início da perna).
7. **Range médio**: durante um range de pullback, ir reajustando o ponto médio; projetar a mesma distância.

### 2.3 Ímãs usáveis como saída (ou como "não operar contra antes do toque")
- Extremo da tendência (após qualquer pullback, espera-se teste — pode ser topo mais baixo, duplo ou mais alto).
- Início do canal em spike-and-channel (primeira barra de pausa/pullback após o spike).
- Máxima/mínima/abertura/fechamento do dia anterior; meio do range do dia.
- Pontos de rompimento (swing rompido); preço de entrada (teste do rompimento).
- **Máximas das barras-sinal de reversões compradoras falhas** numa tendência de baixa (e mínimas das vendedoras numa alta): alvo de rali = a mais próxima; depois a mais alta.
- Extremo oposto de barra de tendência enorme (stop run).
- Distância igual ao stop exigido.
- Final flag: após rompimento, preço volta à flag.
- Números redondos.
- Regra de uso: se o ímã está perto, só operar na direção dele; só operar contra após o teste/overshoot **e** com força contrária prévia (quebra de LT); setup contra mais confiável = segunda reversão após overshoot.

### 2.4 Contagem H1–H4 / L1–L4 (versão Brooks)
Pré-condições (filtro de contexto):
- H-counts só em **tendência de alta ou range**; L-counts só em **baixa ou range**. Em tendência contrária clara, H1/H2 são fades (vender acima da máxima da barra anterior).
- Não contar em range apertado (ex.: ≥3–5 barras sobrepostas com dojis).

Contagem (pullback numa alta):
1. Pullback começa quando, depois de um topo de swing, surge uma barra de baixa ou uma barra com `H_i ≤ H_{i-1}`.
2. **H1** = primeira barra com `H_i > H_{i-1}` depois disso.
3. Para virar candidato a H2, o mercado precisa **retomar a queda/lateral** após o H1 (nova barra com `L_i < L_{i-1}` ou nova barra de baixa) **sem** ter feito novo topo do swing.
4. **H2** = próxima barra com `H_i > H_{i-1}`. Validade: entre a 1ª perna e o H1 houve uma pequena quebra de LT (aproximação: a perna de alta do H1 teve pelo menos 2 barras ou fechou acima da máxima de alguma barra anterior da queda / superou uma linha traçada pelas máximas da queda).
5. H3, H4 idem. Reset: novo extremo de tendência (nova máxima acima do topo do swing) **ou** quebra forte (barra grande de baixa, corpo ≥ ~1,5× corpo médio) abaixo da barra-sinal de um H2 → recomeçar a contagem (espera-se 2 novas pernas).
6. Falha de H4 (preço abaixo da mínima da barra-sinal do H4) → considerar tendência de baixa; parar de comprar.
- Variante: uma barra de baixa seguida de barra de alta com máxima abaixo do topo pode contar como 1ª perna mesmo sem `H_i > H_{i-1}`.

Entrada/stop/alvo:
- Entrada: buy stop 1 tick acima da máxima da barra-sinal (a barra que precede o gatilho).
- Stop: 1 tick abaixo da mínima da barra-sinal (para barras-sinal pequenas/doji em H4/L4: alguns ticks além ou stop monetário fixo).
- Gerenciamento: após barra de entrada de tendência fechar, mover stop para abaixo dela.
- Alvo: scalp ≥ risco; swing = teste do extremo da tendência (ou MM).
- Qualidade: preferir barra-sinal de alta (bull reversal bar), H2 perto/na EMA em tendência; em range, H2 só abaixo da EMA e no terço inferior.
- H1 só quando: spike de ≥3 barras fortes, tendência já estabelecida, sem clímax (ex.: última barra do spike não é a maior em tamanho após longa tendência), não perto do topo de range anterior. Terceiro H1 consecutivo → só scalp.

### 2.5 Wedge / três empurrões
- Pullback com ≥3 extremos contra a tendência (pivôs de swing: mínimas para wedge bull flag), em qualquer formato; idealmente cada vez mais baixos com momentum decrescente; 2º pivô pode passar o swing anterior.
- Duração típica do wedge flag: 10–20 barras.
- Variante: fundo duplo + rompimento falso (1–2 barras) abaixo dele = 3 empurrões.
- Wedge pullback a favor → entrar no primeiro sinal (buy stop acima da barra-sinal no 3º empurrão); stop abaixo do 3º empurrão.
- Se o pullback é íngreme (ex.: ≥7 barras seguidas no mesmo sentido, canal apertado) → esperar breakout pullback (fundo mais alto ou mais baixo) e entrar no segundo sinal.
- Falha (rompe abaixo do 3º empurrão com força) → MM para baixo da altura do wedge.
- Dueling lines: bônus se o 3º empurrão coincidir com LT da tendência maior, EMA ou fundo anterior.

### 2.6 Double bottom bull flag / double top bear flag
- Contexto: tendência de alta (ou spike de alta recente). Pullback com dois fundos `L1, L2` com `|L2 − L1| ≤ tolerância` (ex. 0,2–0,3 ATR), separados por um repique, **acima** do último fundo relevante (fundo mais alto) ou no início do canal após spike.
- Entrada: buy stop acima da barra-sinal do 2º fundo (preferir barra de alta).
- Stop: abaixo do menor dos dois fundos.
- Alvos: (a) teste do topo da tendência; (b) MM da altura do range do pullback; (c) mínimo ≈ 25% da altura do range (quando o fundo duplo é teste do início do canal).
- Falha: rompimento abaixo do fundo duplo → venda stop 1 tick abaixo, alvo MM da altura do padrão; mas se o rompimento falha em 1–2 barras (barra supera máxima da anterior) → compra de 3 empurrões.
- Simétrico para double top bear flag (topo mais baixo que testa o último topo mais baixo).

### 2.7 20 gap bars / MA gap bar (para comparação com o que já testamos)
- 20+ barras com `L > EMA` (alta). Primeiro toque: entrada por stop após barra de reversão, não limit. Excluir se houve clímax/parabólico antes. Depois: primeiro **MA gap bar** (`H < EMA`): buy stop acima da máxima da barra; 2ª entrada permitida; nunca 3ª. Alvo: teste do extremo; swing parcial.

---

## 3. Números do autor (estimativas do autor, não estatísticas medidas)
| Número | Contexto | Pág. |
|---|---|---|
| ~60%+ | chance mínima de repique (tamanho scalp) para um preço contar como suporte; 52–53% não conta | 178 |
| ~40% | acerto típico de trades de reversão em suporte, compensado por alvo grande | 176 |
| ≥60% | probabilidade de atingir o MM quando se conhece a direção always-in; necessário para a lógica risco=altura do spike | 190 |
| 60%, às vezes 70% | follow-through após spike forte | 192 |
| 50% | probabilidade direcional no meio de um range | 192, 195 |
| 50–55% | quando o canal já percorreu ~metade da distância ao alvo | 194 |
| ~80% | das tentativas de reversão de tendência falham | 193, 224, 229 |
| ~80% | das tentativas de rompimento de range falham | 193, 221, 357 |
| 4–5 testes | de um suporte tornam o rompimento mais provável | 180 |
| 10–20 barras | sem compradores abaixo da média → tendência/range abaixo dela | 181, 246 |
| ≥60% | trade a favor da tendência num pullback ("assumir 60%") | 229 |
| ≥60% | L2 na média com barra-sinal de baixa em tendência de baixa | 234 |
| ~70% | ex. AAPL: subir 2–3 dólares antes de recuar 1 numa alta forte | 232 |
| ≥75% | retração que derruba a chance de voltar ao extremo | 231 |
| ~80% | chance de retomada após H1 na fase de spike (visão das instituições) | 301 |
| ~40% | acerto de comprar H1 numa tendência de baixa → vender acima da máxima da barra anterior | 295 |
| 5–10 barras | duração típica do H2 | 243 |
| 5–15 barras | duração típica de wedge/triângulo como pullback | 243 |
| 10–20 barras | duração típica de wedge flag; reversões precisam ~20+ barras | 337 |
| ≥2 pernas, ≥10 barras | correção esperada após clímax / clímaxes consecutivos | 265, 270, 275 |
| ~25% | repique mínimo (da altura do range) após fundo duplo no início do canal | 259, 260, 326 |
| ≥ metade das barras | do wedge: correção mínima depois de um wedge/clímax antes de operar a favor de novo | 314 |
| 2–3 ticks além / ~2 pts | stop para barras-sinal pequenas de H4/L4 no Emini | 299, 305, 320 |
| 70% / 80% | fração do volume (total / institucional) feita por algoritmos (afirmação do autor) | 182 |

---

## 4. Hipóteses para testar (diferentes das já testadas)

### Onde nossas definições divergem de Brooks (possíveis causas das falhas)
1. **Contagem H{n}**: nossa regra "H{n} quando a máxima supera a máxima da barra anterior durante o pullback" pode estar contando barras **consecutivas** de uma mesma perna de alta (H1, H2, H3 numa subida de 3 barras). Em Brooks, H2 exige que o pullback **retome a queda/lateral** após o H1 (uma nova perna) — e mais: que a perna do H1 tenha mostrado alguma força (quebra mínima de LT). Sem isso, é apenas um canal de baixa, e ele explicitamente diz para não comprar. Verificar o código.
2. **Filtro de contexto ausente**: Brooks só usa H2 em tendência (na/acima da EMA) ou em range **abaixo** da EMA e perto da base; H2 acima da EMA em range é fade. H1 só na fase de spike, sem clímax, fora do topo de range. Se testamos "H1/H2 perto da EMA20" sem distinguir tendência x range e sem filtro de clímax, misturamos setups que ele considera bons com setups que ele considera armadilhas.
3. **Reset**: além do reset em novo extremo, ele reinicia a contagem após uma quebra **forte** abaixo da barra-sinal do H2 (espera mais duas pernas → H4). Nossa contagem provavelmente seguiu comprando o H3 nessas situações.
4. **Barra-sinal**: ele condiciona tudo à qualidade da barra-sinal (corpo a favor, não doji, não grande e sobreposta). Não filtramos.
5. **20 gap bars**: ele prefere entrada por stop após reversão (não toque/limit), exclui casos pós-clímax/parabólicos e destaca o **primeiro MA gap bar** (barra inteira do outro lado) como o setup de swing, com no máximo 2 entradas. "Primeiro toque após 20+ barras" é só o scalp mais fraco da sequência.
6. **Alvos**: os MMs dele não são múltiplos fixos de R; são baseados na altura do spike (abertura da 1ª → fechamento da última), no measuring gap ou na altura do range, sempre começando pelo alvo mais próximo. Saídas por R fixo podem estar cortando ou estendendo demais.
7. **Rompimento falho de range de 20 barras**: Brooks compara a força da barra de rompimento com a da barra de reversão; e diz que rompimentos de **pullback** em tendência geralmente funcionam (o que falha é rompimento de range sem tendência). Um teste que não separa as duas coisas mistura populações.

### Hipóteses (até 6)
**HB1 — Measured move do spike como alvo (teste de probabilidade pura).**
Detectar spikes (≥3 barras de tendência consecutivas, pouca sobreposição, término na 1ª barra de pausa). Medir com que frequência o preço atinge `C_ult + (C_ult − O_prim)` **antes** de voltar abaixo de `O_prim` (H1/M15). Brooks implica ≥60%. Se > breakeven após custo de ~0,8 pip, dá base para um sistema: comprar no fechamento da barra de pausa (ou no H1 seguinte) com stop abaixo do spike e alvo no MM. Variar a definição de spike (tamanho ≥1,5× ATR acumulado).

**HB2 — Measuring gap após rompimento de swing.**
Evento: barra de tendência grande rompe a máxima do último swing (P). G = mínima da primeira barra de pausa/pullback. Se G > P, alvo = meio + (meio − início da perna); stop = abaixo de P (o gap fechado invalida). Comparar hit rate de gap positivo x negativo (Brooks: negativo é menos confiável). Pode servir como entrada no pullback que fica dentro do gap.

**HB3 — Double bottom bull flag em tendência (com filtro de contexto).**
Tendência: EMA20 subindo e último swing high acima da EMA. Pullback forma dois fundos dentro de 0,25 ATR, separados por ≥3 barras, acima do último fundo de swing (ou no início do canal após spike). Entrada: buy stop acima da barra-sinal do 2º fundo (exigir fechamento > abertura). Stop: abaixo do menor fundo. Alvos alternativos: teste do topo da tendência; MM da altura do pullback. Incluir o espelho (double top bear flag). Variante "falha que falha": rompimento abaixo dos fundos revertido em 1–2 barras → compra de 3 empurrões.

**HB4 — Wedge bull flag (3 empurrões) após H2 que falhou com momentum fraco.**
Após um H2 disparar e falhar (preço abaixo da mínima da barra-sinal), classificar a barra de quebra: se corpo < ~1× corpo médio de 10 barras e não há 2 barras grandes de baixa seguidas → comprar o próximo gatilho (H3 = wedge flag), stop abaixo do 3º empurrão, alvo = teste do extremo. Se a quebra é forte → pular H3 e só considerar H4. Testar a diferença entre os dois ramos (a hipótese é que o ramo "fraco" tem edge e o "forte" não). Exige pullback total de 10–20 barras e tendência prévia.

**HB5 — Ímãs como saída (em vez de R fixo) para entradas a favor da tendência.**
Usar as entradas que já temos (ou HB3/HB4) e trocar a saída por "primeiro ímã à frente": extremo anterior da tendência, máxima/mínima do dia anterior, MM do spike, ou ponto de rompimento. Comparar expectativa versus R fixo e trailing stop. Corolário testável: **não** abrir trades contra um ímã próximo (ex.: vender quando a máxima de ontem está a < 0,5 ATR acima) — medir se filtrar esses casos melhora sistemas existentes.

**HB6 — Teste do início do canal após spike-and-channel (alvo de reversão).**
Detectar spike de alta (como em HB1) seguido de canal (≥10 barras com mínimas crescentes e menor inclinação). Quando houver quebra da LT do canal, medir a frequência com que o preço volta à **origem do canal** (mínima da primeira barra de pausa após o spike) e, nesse ponto, a frequência de repique de ≥25% da altura do range formado (fundo duplo com o início do canal). Dois trades possíveis: venda após quebra da LT com alvo no início do canal; compra no fundo duplo com o início do canal (a "double bottom bull flag" típica do spike-and-channel).

Observações complementares (não hipóteses separadas):
- Filtro de clímax para qualquer setup a favor da tendência: depois de dois spikes opostos consecutivos ou de uma barra muito grande após tendência longa, bloquear entradas a favor por ≥10 barras / até haver correção de 2 pernas.
- Filtro de range apertado: bloquear sinais de contagem quando ≥3–5 barras recentes se sobrepõem em >50% e há dojis.


---

# Notas C — Brooks, *Trading Ranges*: Parte IV (intro + Cap. 21–23) e Parte V Cap. 24

Fonte: linhas 12459–16409 do texto extraído (páginas ~362–473). Notas em palavras próprias; números são **estimativas do autor**, não estatísticas medidas. Contexto original: Emini 5 min, faixa diária média (ADR) ~10–15 pontos, stop típico ~2 pontos.

---

## 1. Ideias-chave por capítulo

### Parte IV — Introdução: o que é um trading range (p. 362–404)
- Definição ampla: qualquer região de negociação nos dois sentidos; pode ser uma barra (doji) ou a tela inteira. Se inclinar demais, é canal, não range. Pullbacks e canais são, na prática, ranges (p. 362–363).
- Canal de tendência = sequência de pequenos ranges + pequenos rompimentos; com o amadurecimento as oscilações crescem e vira range; rompe o lado oposto e testa o início do canal (p. 363, 365–366).
- Sinais típicos de range (p. 363–364): sensação de incerteza; trades com ~55% no máximo; setups de compra e venda válidos ao mesmo tempo; várias mudanças de direção; barras das bordas da tela no terço médio vertical; stops corridos com barras fortes e reversão na barra seguinte; poucas sequências de 3–4 barras de mesma cor; muitas sombras; muitas barras sobrepondo ≥50% da anterior; vários grupos de 3+ barras assim; muitos dojis; MME plana; clímax recente; "efeito vácuo" (spikes fortes nas bordas que falham); legs que se subdividem em duas; L1/L2 no fundo e H1/H2 no topo falham; barras de sinal fracas.
- Pullback vs range: se ≥60% de confiança de retomada da tendência, é pullback; abaixo disso, range — que é "um pullback que durou tanto que perdeu poder preditivo". ~80% das tentativas de rompimento falham (p. 364).
- Em range a operação dominante é scalping de ambos os lados: "compre baixo, venda alto e faça scalp" (p. 366). Cada alta no range é uma bandeira de baixa e cada queda é bandeira de alta (p. 367).
- Topo do range: institucionais vendem acima de barras (inclusive barras fortes de alta) e acima de resistências; fundo: compram abaixo de barras (inclusive barras fortes de baixa) e abaixo de suportes (p. 367).
- Valor nos extremos e também no meio (ímã). O mercado passa a maior parte do tempo no meio (p. 367–368, 373).
- Canal íngreme rompido a favor costuma falhar em 1–2 tentativas, em ~5 barras, e então atravessar o outro lado do canal (p. 368).
- Efeito vácuo (p. 369–370): perto da borda, compradores fortes se afastam esperando preço melhor → 1–4 barras grandes de tendência levam o preço ao extremo (frequentemente num alvo de medida/suporte); ali entram compras agressivas (bears realizando + bulls iniciando). Por isso o range "parece que vai romper" e reverte.
- Não se deixe prender por surtos de momentum nas bordas. Apenas experientes devem fadear no fechamento da barra de rompimento; a maioria deve entrar com stop quando o preço volta para dentro do range, e só se a barra de sinal não for grande demais (para entrar perto do extremo, não no meio) (p. 370).
- Rompimento: chance de um rompimento qualquer dar certo ~20%; de o range eventualmente romper a favor da tendência anterior ~60%; comprar o rompimento exige stop muito longe — inviável para a maioria (p. 371).
- Probabilidade direcional de movimento equidistante: ~50% no meio do range; ≥60% contra o lado em que se está perto da borda; após tendência forte sem topo claro, 53–55% a favor mesmo no meio, e 70–80% de alta a partir do fundo (p. 371–372). Exemplo: range de 50 ticks, compra acima de barra de reversão de 8 ticks num pullback de 2 pernas ao fundo → ~70% de chance de +20–30 ticks antes de −10 (p. 372).
- Ímã: após rompimento de range apertado de 10+ barras, é comum o mercado voltar a ele dias depois (p. 373).
- Range lateral de 5–20 barras muito apertado: cuidado; rompimentos caros, sombras nas bordas (p. 374).
- Ranges são de continuação e tendem a romper para longe da MME (acima da MME → para cima), sobretudo se adjacentes a ela; quanto mais duram, maior a chance de virarem reversão (p. 374–375).
- Terço médio da sessão + preço no meio da faixa do dia = alto risco de range apertado; evitar operar (p. 375, 391).
- Spike para cima + spike para baixo = clímax; seguido de range; rompimento final tende a medir ~a altura do spike (p. 376).
- Padrões de reversão (OCO, topos duplos) são ranges; a maioria vira continuação → preferir entradas a favor da tendência quando aparece padrão de reversão (p. 376–377).
- Dilema do range: alvo limitado (scalp) exige probabilidade alta, que não pode durar num ambiente de incerteza. Mitigação: entrar com ordens limite contra o movimento (vender acima de H1/H2 fracos ou barras de alta no topo; comprar abaixo de L1/L2 fracos no fundo) ou começar menor e escalar (p. 377–378).
- H2/L2 em range só valem na borda certa: H2 só no fundo, L2 só no topo (p. 378).
- Após 5–10 barras subindo, só procure vendas (sobretudo perto do topo); após 5–10 descendo, só compras (p. 378). Não entre no meio se o range não comportar o alvo (ex.: range de 10 ticks, não compre 6 ticks acima do fundo) (p. 378–379).
- Armadilha: 3+ barras grandes sobrepostas perto da borda com sinal que obriga a comprar no topo (ou vender no fundo) → geralmente é trap; melhor ordem limite no extremo da barra de sinal, contra ela (p. 379).
- Melhor entrada: 2ª entrada na borda, barra de reversão não muito grande e sem sobreposição excessiva; mas aparência da barra de sinal importa menos em range (shorts no topo com corpo de alta são aceitáveis) (p. 379).
- Exemplo do equacionamento (p. 379–380): ADR 10–15, stop 2; vender abaixo de forte barra de baixa no topo de range ≥6 pontos (2ª entrada) → ≥60% para +2 com risco 2. Se houver espaço para 4, realizar 1/4–1/2 em 2 e manter o resto com stop no zero ou ~5 ticks.
- Range de 3–4 pontos (com ADR 10–15): entradas com stop são perdedoras; é range apertado (p. 380).
- Se a perna que testa a borda for um micro canal, não fadeie a primeira; espere o pullback do rompimento do micro canal (LH, DT ou HH) e venda abaixo da barra anterior, stop acima da barra de sinal (p. 380).
- Pressão acumulada nas últimas ~10 barras (sombras superiores, corpos de baixa no topo) aumenta a chance do short; idem inverso no fundo (p. 380–381).
- Experientes podem comprar no fechamento de barra grande de baixa que rompe swing low após range calmo de horas, especialmente se ela atinge linha de tendência/canal/medida (p. 381).
- Escalonamento: short no L3 com stop largo (~4 pts num dia de 10), adiciona no L4; sai de tudo no preço da 1ª entrada ou no fundo do range (p. 381).
- Fade de L1 fraco no fundo: ordem limite para comprar na mínima da barra anterior, esperando L1 falhar (p. 381–382). Fade do rompimento da primeira perna de um range (legs se subdividem) com limite alguns ticks abaixo (p. 382).
- Nunca use martingale; nenhum ganho está "atrasado" (p. 382).
- Exemplos (Fig. PIV.1–PIV.9, p. 383–404): dias de range; meio do dia como ímã; dias de range costumam fechar no meio; fazer o oposto do dia de tendência (vender acima de H1/H2, comprar abaixo de L1/L2); última perna de range em mercado de alta costuma ser canal de baixa (= bandeira de alta); 3 clímax de venda consecutivos → correção de ≥10 barras e 2 pernas; 4–5 reversões na primeira hora → dia de range.

### Cap. 21 — Exemplo de como operar um trading range (p. 405–415)
- Regras gerais: "compre baixo, venda alto", pense em scalps, não espere rompimento (80% falham); recompensa ≥ risco para não precisar de 70%+ de acerto; aceite pullbacks; após 5–10 barras de alta só vendas; raramente entrar com stop no meio do range (limite pode) (p. 405).
- Setups com stop para iniciantes (p. 405–406): H2 no fundo / L2 no topo (fundo/topo duplo); compra no fundo após 2ª entrada depois de romper LTB; venda no topo após romper LTA; cunha de alta no fundo / cunha de baixa no topo; reversão após rompimento de swing low no fundo (final flag); pullback de rompimento perto do fundo/topo.
- Setups com limite/mercado para experientes (p. 406–407): comprar spike de baixa no/abaixo do swing low no fundo (stop largo); vender spike de alta no topo; comprar no fechamento ou abaixo da mínima de barra grande de baixa perto do fundo (clímax exaustivo); vender barra grande de alta perto do topo; comprar abaixo de L1/L2 fraco no fundo; vender acima de H1/H2 fraco no topo; comprar fechamento de baixa no início de swing forte de alta.
- Iniciantes não devem fazer scalp de 1 com risco 2; mínimo 60% para movimento equidistante, alvo ≥ risco → só comprar perto do fundo e vender perto do topo (p. 408).
- Reverter posição é difícil; preferir alvo fixo e depois buscar trade oposto (p. 409).
- Pistas precoces de dia de range: 1ª barra doji, sombras, sobreposição de ~50%, 4–5 reversões na 1ª hora, barra forte sem continuação parando na MME (p. 409).
- Spike + canal: o canal é a primeira perna de um range → esperar range por 10–20 barras (p. 409).
- Stop "monetário" ~ altura de uma barra média do dia (p. 410).
- Ordens limite que não são preenchidas (preço nem chega à mínima anterior) = sinal de urgência → entrar com stop acima (p. 413–414).
- Topos/fundos duplos, cunhas, triângulos descendentes e pullbacks de rompimento aparecem como os setups do dia; dia inteiro forma triângulo grande (p. 411–415).

### Cap. 22 — Trading ranges apertados (p. 416–447)
- Definição: canal lateral de 2+ barras com muita sobreposição, várias reversões, muitos dojis, sombras proeminentes, corpos de ambas as cores; pode durar 12+ barras. Com ADR 10–15, range ≤3 pts é apertado; 4–5 pts pode se comportar assim se as barras forem grandes (p. 416).
- Volume continua alto (HFT scalpando 1–4 ticks); pullbacks internos são micro-vácuos (p. 416–417).
- Entradas/saídas com stop perdem; ordens limite são difíceis; a maioria deve esperar o rompimento e julgar se vai falhar (p. 417–418).
- Probabilidade de rompimento a favor da tendência: 51–55% (nunca mais que ~55%); após clímax de reversão, ~50/50 (p. 418–419). Rompimento contra a tendência primeiro em 45–49% dos casos num TTR em tendência de alta (p. 431).
- "Um range apertado supera tudo": nenhum sinal interno vale (p. 419).
- Na maioria das vezes há falha em 1–2 barras após o rompimento; essa reversão costuma virar pullback do rompimento → entrar a favor do rompimento com stop acima da barra de pullback (após ela fechar); se a barra de pullback mergulha pelo lado oposto, vender 1 tick abaixo do range (p. 419–420).
- Após tendência forte de 1ª hora + TTR de horas, o rompimento a favor costuma gerar 2ª perna ~igual à 1ª (dia de retomada de tendência) (p. 420).
- Se entrou e o mercado virou TTR: sair no zero/1 tick de perda (p. 420, 423).
- Experientes/HFT: comprar abaixo da mínima da barra anterior no fundo, vender acima da máxima no topo, escalando; saídas no meio (p. 421).
- Sequências de 6–7 perdas consecutivas ao operar cada reversão são comuns; martingale é inviável (p. 421–423, 435–436: 10 perdas seguidas → 1.024 contratos dobrando).
- **Barbwire** (p. 423): 3+ barras que se sobrepõem bastante, com pelo menos um doji; critério: mais da metade da altura da barra do meio dentro da faixa das barras vizinhas. Geralmente barras grandes, perto da MME, no meio do dia e no meio da faixa do dia.
- Barbwire adjacente à MME tende a romper para longe dela; se atravessa a MME, segue a direção do movimento que a formou (p. 424). Em tendência, TTR frequentemente vira final flag e o rompimento volta para dentro (p. 424).
- Regra cardinal: nunca entrar no rompimento do barbwire. Esperar barra de tendência que rompe >2 ticks; ao fechar, ordem de venda 1 tick abaixo dela (fade); se o fade falhar, reverter 1 tick acima da barra de entrada (pullback de rompimento). Não fadear se o rompimento tem 2+ barras de tendência consecutivas (p. 425).
- Fade de barras pequenas nas bordas (barra de reversão pequena perto da máxima → venda 1 tick abaixo). Limites abaixo da barra anterior só se essa mínima estiver perto do fundo; funciona melhor se as barras forem ≥ média do dia (p. 425).
- Barbwire no fim de pullback à MME em tendência forte: pegue a 2ª entrada a favor (H2) (p. 426).
- Regra que "economiza muito dinheiro": range perto da MME — nunca comprar se a maioria das barras estiver abaixo da MME, nunca vender se a maioria estiver acima (p. 426).
- Exemplos: após 2 rompimentos falhos, o 3º tende a funcionar (p. 427); ioi em barbwire é armadilha (p. 439–440); TTR no extremo do dia após rompimento → continuação (p. 442); barbwire após sequência de quedas pode ser final flag/reversão, especialmente após 3 clímax (p. 443–445).

### Cap. 23 — Triângulos (p. 448–452)
- Triângulo = range com pelo menos 3 pushes em uma direção (e 2 na outra). Cunhas são triângulos inclinados. Expansivo: linhas divergentes (oo é um mini expansivo). Contrativo/simétrico, ascendente, descendente: mesmas implicações; ii é um triângulo em TF menor (p. 448, 451).
- Triângulo = modo de rompimento iminente; ruptura pode seguir, falhar ou virar range maior (p. 448).
- Rompe levemente mais a favor da tendência anterior, mas não o suficiente para operar só por isso; melhor esperar o rompimento; se for alto o bastante, fadear extremos (p. 450).
- Rompimento costuma falhar; se volta, testa o lado oposto. Se segue, alvo ≈ altura do triângulo; além disso, tendência (p. 450).
- 3 pushes = mais pressão contrária que H1/H2 → aparecem no fim de tendências, frequentemente final flags (p. 449). Mais de ~5 pushes → chamar de range.
- Cunha em canal apertado não reverte; não comprar a 1ª reversão de cunha de baixa íngreme; esperar rompimento forte e comprar o pullback (p. 449–450).
- Cunha de alta cujo rompimento para baixo apenas vai de lado → sinal de força (p. 452).
- Expansivos alternam reversão ↔ continuação, gerando expansivos maiores (p. 450, 452).

### Cap. 24 — Scalping, swing, trading e investimento (p. 454–472)
- Scalp: segurar 1–15 min, alvo ≈ risco, sair no zero se voltar. Swing intradiário: segura pullbacks, captura 2–4 swings do dia, alvo ≥2× risco (p. 454).
- Quem faz o lado oposto de um scalp de alta probabilidade precisa ser swing (R:R maior, prob. menor) ou escalar (p. 455–456).
- Emini com ADR 8–15: risco ~2 pts, alvo 1–3 pts; scalp de 1 com risco 2 exige >67% só para empatar. Regra: só operar com alvo ≥ risco e confiança ≥60%; stop de 2 pts é o mais confiável com ADR 10–15 (p. 456–457).
- Se é um dos melhores setups do dia, não saia com 1 pt: espere ≥2 e até 4 (ordem OCO 2/2 ou 2/4 e "vá dar uma volta") (p. 457).
- Scalpar implica achar que não há tendência ou que o trade é contra ela; pullback de 3–4 ticks após o sinal = grandes não acreditam em movimento longo (p. 458).
- Alvo de scalp ≈ metade do alvo mínimo de swing, mesmo risco → precisa ~70% (p. 458).
- Reduzir acerto necessário: parcial em 2 pts + stop no zero; mover stop da barra de sinal para barra de entrada após ela fechar, e para zero após +5 ticks (p. 458).
- Setup de altíssima probabilidade tende a ser scalp (desequilíbrio óbvio é corrigido em 1–2 barras) (p. 458).
- Com ADR 10–15: ≥1 swing de 4 pts em 90% dos dias; ~5 swings de 4 pts em ~10% dos dias; a maioria tem 1–3 (p. 460).
- Swings: 40–50% de chance de atingir o alvo; entram em reversões (topo/fundo duplo, reversão de abertura nas primeiras 2 h) (p. 460).
- Teste para manter um swing: "se estivesse zerado, entraria agora com esse stop?" Se não, saia (p. 461).
- Em range, swing traders saem do restante perto do extremo do range; em tendência deixam correr até sinal oposto (p. 463).
- Parciais em 2–4 pts com stop de 2; saída parcial em níveis (alvos de medida, swing highs, overshoots de linha de canal) (p. 463).
- Scalp de 1 pt só para quem acerta ≥80%; o alvo de 4 ticks exige o preço ir 6 ticks além da barra de sinal (entrada +1 tick, alvo +4, preenchimento +1) (p. 464).
- Swing com R:R ≥2 e prob. 40–50% é positivo como cesta → não pode escolher a dedo (cherry-pick) (p. 464). Iniciantes: buscar swings com chance de 2× risco (4 pts com risco 2) (p. 465).
- Saída 25–75% em 1–2× risco, resto com stop no zero (p. 466).
- Alvo tocado e preenchido no tick extremo = pressão a favor oculta, procurar reentrar; alvo tocado e NÃO preenchido = possível falha → stop no zero e considerar trade oposto 1 tick além da barra; falha de 5 ou 9 ticks é comum no fim de tendência (p. 466–467).

---

## 2. Regras codificáveis (OHLC apenas)

Notação: `ATRb` = média do range das barras (ex.: 20 barras); `ADR` = média da faixa diária; `EMA20`; `overlap(i)` = fração do range da barra i dentro do range da barra i−1.

### 2.1 Identificar trading range (TR)
- Janela N = 20–40 barras. Condições (combinar 3+):
  - |inclinação EMA20| em N barras < k·ATRb (ex.: deslocamento da EMA < 0,5·ATRb em 10 barras).
  - Preço cruzou a EMA20 ≥ 3 vezes na janela.
  - Fração de barras com `overlap ≥ 0,5` ≥ 50%.
  - Sequências de ≥3 barras da mesma cor raras (≤ 1–2 na janela).
  - Close da primeira e da última barra da janela no terço médio da faixa max–min da janela.
- Topo/fundo do TR = max/min da janela; "zona de topo" = terço superior; "zona de fundo" = terço inferior; meio = terço médio.

### 2.2 Identificar trading range apertado (TTR) / barbwire
- TTR: altura (max−min) das últimas M barras (M ≥ 5, tipicamente 5–20) ≤ ~0,25·ADR (Emini: 3 pts com ADR 10–15; até ~0,35·ADR se as barras forem grandes), **e** sobreposição alta (≥ 2/3 das barras com overlap ≥0,5), **e** ≥ 2–3 dojis (corpo ≤ 25–30% do range).
- Alternativa relativa a barras: altura do TTR ≤ ~2–3·ATRb com M ≥ 8.
- Barbwire: 3+ barras consecutivas em que a barra do meio tem >50% de sua altura dentro da faixa (união) das barras vizinhas, e ≥1 delas é doji; barras ≥ ATRb médio. Agravante: perto da EMA20 e no meio da faixa do dia.
- Sinal de entrada em TTR: "3 mudanças de direção em 5 barras" + 3 dojis seguidos.

### 2.3 Onde comprar/vender dentro do range
- Compra só no terço inferior; venda só no terço superior. Nunca entradas com stop no terço médio.
- Filtro de contexto: após 5–10 barras de queda, só compras; após 5–10 de alta, só vendas.
- H2 só vale no fundo; L2 só no topo. H1/H2 no topo e L1/L2 no fundo → fade com limite (vender na máxima da barra de sinal do H1/H2 fraco; comprar na mínima da barra de sinal do L1/L2 fraco).
- Fade de barra climática: na zona de borda, se surgir barra de tendência com range ≥ 1,5–2× ATRb, fechando perto do extremo e rompendo swing high/low anterior do range → entrada contrária no close (ou limite além do extremo), stop largo/escala.
- Versão conservadora: esperar reversão para dentro do range e entrar com stop 1 tick além da barra de sinal, desde que a barra de sinal seja ≤ ~1–1,5× ATRb (para entrar perto do extremo).
- Perna de teste em micro canal (ex.: 8–10 barras sem a mínima de uma barra abaixo da mínima anterior) → não fadear a primeira; esperar pullback (LH/DT/HH) e então entrar.
- Bônus: pressão nas últimas 10 barras (≥2–3 barras com sombra superior grande no topo, ou corpos de baixa) favorece o short.
- Filtro MME: range adjacente à EMA20 — não comprar se a maioria das barras do range está abaixo da EMA; não vender se a maioria está acima.

### 2.4 Stops e alvos
- Stop: além da barra de sinal (1 tick) ou "stop monetário" ≈ 1 barra média / ~15–20% do ADR (Emini 2 pts com ADR 10–15).
- Alvo scalp: ≥ risco (1:1); nunca alvo < risco. Para alvo de N ticks com entrada por stop, o preço precisa ir N+2 ticks além da barra de sinal.
- Alvo swing: ≥ 2× risco (~30–40% do ADR); parcial 25–75% em 1–2× risco e stop no zero no resto.
- Em range: alvo máximo = borda oposta (ou meio do range/meio do dia para fades nos extremos). Saída restante perto do extremo do range.
- Gestão: após fechar a barra de entrada, stop vai para além da barra de entrada; após +5 ticks (≈ 0,4·ATRb), stop no zero.
- Requisito de espaço: só entrar se distância até a borda oposta ≥ alvo exigido (≥ risco).
- Alvos de medida: rompimento de triângulo/range ≈ altura do padrão; spike ≈ do open da 1ª barra ao close da última.

### 2.5 Quando não operar
- Dentro de TTR/barbwire (todas as entradas com stop).
- Meio do dia + meio da faixa do dia.
- Range de altura < ~2× o risco necessário (sem espaço para alvo ≥ risco).
- Sinal que obriga a comprar no topo de 3+ barras grandes sobrepostas (ou vender no fundo).
- Se uma posição aberta entra num TTR: sair no zero / −1 tick.
- Após 2–3 perdas em 4–5 barras: assumir TTR e parar.
- Nunca aumentar tamanho após perdas (sem martingale).

### 2.6 Triângulo
- Definição: range com ≥3 pushes numa direção (3 mínimas ou 3 máximas de swing) e ≥2 na outra; contrativo se máximas descendentes e/ou mínimas ascendentes; expansivo se divergentes; >5 pushes → tratar como range.
- ii = mini triângulo; oo = mini expansivo.
- Operação: não antecipar; esperar rompimento. Se rompimento forte (barra de tendência grande, fecha perto do extremo, sem sobreposição) → entrar no pullback do rompimento (H1/L1 acima/abaixo da barra de pullback). Se rompimento falha e volta para dentro → entrada contrária com alvo no lado oposto do triângulo.
- Alvo após rompimento ≈ altura do triângulo; triângulo tardio em tendência = candidato a final flag.
- Após 2 rompimentos falhos para o mesmo lado, o 3º tem mais chance de funcionar (exemplo p. 427).

### 2.7 Barbwire — regra específica de rompimento
- Esperar barra de tendência que feche fora do barbwire por > 2 ticks (≈ >0,15·ATRb).
- Se o rompimento é uma única barra de tendência: ordem stop contrária 1 tick além do extremo oposto dessa barra (fade).
- Se o fade é acionado e falha: reverter 1 tick além da barra de entrada do fade (pullback de rompimento) — segundo o autor, raramente falha.
- Se o rompimento tem ≥2 barras de tendência consecutivas: não fadear; esperar pullback a favor.

### 2.8 Scalp vs swing
- Scalp (alvo ≈ risco): precisa >50% + custos; com alvo = 0,5× risco, precisa ~67–70%. Em forex com custo ~0,8 pip, o acerto exigido sobe — calcular `p_min = (risco + custo)/(alvo + risco)`.
- Swing (alvo ≥ 2× risco): funciona com 40–50% de acerto; não fazer cherry-picking (tomar todos os setups).
- Dimensionamento relativo (Emini): risco ≈ 2 pts ≈ 13–20% do ADR; scalp 1–3 pts (7–25% do ADR); swing ≥4 pts (≈30–40% do ADR); swing de 4 pts aparece em ~90% dos dias.
- Para converter: risco ≈ 0,15–0,2·ADR (ou ≈ 1–2× ATRb no TF de entrada); alvo scalp ≈ 1× risco; swing ≈ 2× risco; TTR se altura ≤ ~1,5× risco.

---

## 3. Números do autor (estimativas dele, não medidas)
- ~80% das tentativas de rompimento de um range falham (p. 364, 370, 383, 405).
- Chance de um rompimento específico funcionar: ~20%; de o range eventualmente romper a favor da tendência anterior: ~60% (p. 371).
- Prob. direcional equidistante: ~50% no meio do range; ≥60% de reversão perto da borda; 53–55% a favor da tendência anterior no meio se houve tendência forte; 70–80% de alta no fundo de range em mercado de alta; ~60% de queda no topo nesse caso (p. 371–372).
- Exemplo: ~70% de +20–30 ticks antes de −10 comprando reversão no fundo de range de 50 ticks após 2 pernas (p. 372).
- Range: trades parecem ≤55% certos (p. 363). Pullback se ≥60% de crença na retomada (p. 364).
- Spike em tendência forte: ≥70% de X ticks a favor antes de X contra (p. 371).
- Short abaixo de forte barra de baixa no topo de range ≥6 pts: ≥60% de +2 com −2 (p. 379).
- Parcial e risco de 5 ticks para alvo de 4 pts: basta 40% (p. 380).
- TTR: rompimento a favor da tendência 51–55% (nunca > ~55%); ~50% após clímax; TTR em alta rompe para baixo primeiro em 45–49% (p. 418–419, 431).
- Topo/fundo de TTR: ≥60% de reversão, mas inútil por falta de espaço (p. 418).
- "O que acabou de acontecer tende a continuar" ~70%+ (p. 422).
- 6–7 perdas consecutivas ao operar todas as reversões em TTR: quase diário/semanal (p. 422–423); exemplo de 10 perdas seguidas em barbwire (p. 435).
- Segunda entrada após fade falho em barbwire: "incomum falhar" (p. 425, 439).
- 3 clímax de venda consecutivos → correção ≥10 barras e 2 pernas (p. 399, 402, 445).
- Spike forte: 60–70% de medida igual à altura do spike (p. 403, 430).
- Scalp 1 pt com risco 2 pts: >67% para empatar (p. 456); scalp com alvo ≈ metade do swing: ~70% necessário (p. 458); scalp de 1 pt viável só com ≥80% (p. 464).
- Swings: 40–50% de atingir alvo (p. 460, 464); setups bons de swing 50–60% (p. 465).
- Com ADR 10–15: ≥1 swing de 4 pts em 90% dos dias; ~5 swings de 4 pts em ~10% dos dias; 99% dos dias têm faixa ≥5 pts (p. 460).
- Canal íngreme rompido a favor: falha em ~5 barras após 1–2 tentativas (p. 368).
- Após clímax de reversão/trading range: o range dura pelo menos 10–20 barras (p. 366, 409).
- Trader experiente amigo: setups de 70–80% em scalps de 1 pt (p. 408).

---

## 4. Hipóteses para testar (diferentes das já testadas)

Custo ~0,8 pip; TFs M5/M15/H1. Medir sempre `p_min = (R + custo)/(T + R)` vs acerto observado.

**H-C1 — Fade com ordem limite na borda do range após barra climática.**
Contexto: TR detectado (2.1, janela 30–40 barras, altura ≥ 3× risco). Gatilho: barra de tendência com range ≥ 1,8× ATRb, fechando no quartil extremo, que rompe a máxima/mínima do range por ≤ 0,5·ATRb. Entrada: limite no close dessa barra (ou 0,25·ATRb além do extremo). Stop: 1,0–1,5× ATRb além do extremo da barra. Alvo: meio do range (e variante: borda oposta). Diferença do já testado: entrada contra o movimento, sem esperar barra de sinal / ordem stop. Filtro opcional: proibir se a perna de teste for micro canal (≥6 barras sem violar mínima anterior).

**H-C2 — Fade de H1/H2 fraco no topo e L1/L2 fraco no fundo (ordem limite na barra de sinal).**
Contexto: TR; preço no terço superior; forma-se H1 ou H2 cuja barra de sinal é doji/pequena (corpo < 40% do range). Entrada: venda limite na máxima da barra de sinal (onde compradores entrariam por stop). Stop: 1× ATRb acima. Alvo: 1× risco ou meio do range. Simétrico no fundo. Testa a ideia de "fazer o oposto do dia de tendência" — distinta do pullback H2/L2 a favor da tendência já testado.

**H-C3 — Filtro anti-TTR/barbwire como meta-regra.**
Pegar as estratégias já testadas (mesmo as que falharam) e excluir sinais quando (a) as últimas 8–12 barras formam TTR (altura ≤ 2,5× ATRb e ≥60% de barras com overlap ≥0,5) ou barbwire (critério 2.2), e/ou (b) preço no meio da faixa do dia durante a sessão de menor volatilidade. Medir se a expectativa melhora. Também testar regra de "sair no zero se a posição entrar em TTR".

**H-C4 — Fade do rompimento de barbwire/TTR por barra única + reversão no 2º sinal.**
Detecta TTR/barbwire (≥5 barras). Rompimento: uma única barra de tendência fecha fora > 0,15·ATRb. Entrada A: stop 1 tick além do extremo oposto dessa barra (fade), alvo lado oposto do TTR ou 1× risco. Entrada B: se A é acionada e a barra de entrada de A é superada, reverter a favor do rompimento (pullback de rompimento), alvo = altura do TTR medida a partir do rompimento. Excluir quando o rompimento tem ≥2 barras de tendência seguidas. Diferente do "failed breakout de range de 20 barras" já testado por exigir TTR/barbwire e o par fade→reversão.

**H-C5 — Rompimento de triângulo com entrada no pullback e alvo = altura.**
Detecção: ≥3 swing highs descendentes e/ou ≥3 swing lows ascendentes (fractal de 2–3 barras) em 15–60 barras; altura ≥ 3× ATRb. Rompimento válido: barra de fechamento fora do triângulo com corpo ≥ 60% do range e range ≥ 1,2× ATRb. Entrada: primeiro pullback (H1/L1) após o rompimento, stop no extremo do pullback ou dentro do triângulo, alvo = altura do triângulo projetada do ponto de rompimento. Variante: filtro "a favor da tendência anterior" (EMA50 / direção da perna que entrou no triângulo) e "rompe para longe da EMA20".

**H-C6 — Dimensionamento de alvo/stop relativo ao ADR/ATR (scalp vs swing).**
Grade sistemática sobre os mesmos sinais de borda de range: risco ∈ {0,10; 0,15; 0,20}·ADR e alvo ∈ {0,5; 1; 2; 3}× risco, com parcial 50% em 1R + stop no zero. Hipótese do autor: alvo < risco é perdedor; 1:1 exige ≥60%; 2:1 funciona com 40–50%. Em forex o custo fixo (~0,8 pip) torna alvos pequenos (M5) inviáveis — verificar qual TF/ADR torna o custo < 5–10% do risco. Inclui teste do sinal "alvo tocado e não preenchido → stop no zero/trade oposto" (falha de 5/9 ticks em escala ATR).

(Extras se sobrar espaço: "range adjacente à EMA rompe para longe dela" como filtro direcional; "3 clímax consecutivos → correção ≥10 barras" como gatilho de reversão.)


---

# Notas D: Gestão de ordens e de trades (Brooks, *Trading Ranges*, Parte V, caps. 25–32)

Fonte: linhas 16410–21979 do texto extraído, págs. 473–626. As notas são paráfrases minhas. As probabilidades citadas são **estimativas subjetivas do autor**, não estatísticas medidas. Os exemplos do livro usam Emini, AAPL e outros, mas ele cita EUR/USD explicitamente na pág. 592.

---

## 1. Ideias-chave por capítulo

### Cap. 25: Matemática do trading / equação do trader (págs. 473–523)
- **Edge = três variáveis**: risco (distância até o stop), recompensa (distância até o alvo) e probabilidade de o alvo ser atingido antes do stop. Se uma das três é muito boa, as outras compensam para pior. Não existe trade de alta probabilidade com recompensa grande e risco pequeno, porque alguém do outro lado teria de aceitar uma aposta horrível (págs. 474, 482–483).
- **Equação**: P(acerto) × recompensa > P(erro) × risco. Quem fala só em "risco/retorno" esquece a probabilidade (pág. 479).
- **Probabilidade padrão**: sem confiança, use 50%. Setup que "parece bom", use 60%. Recompensa muitas vezes maior que o risco, use 40%. Abaixo disso quase ninguém opera (pág. 479).
- **Catálogo de setups por faixa de probabilidade** (págs. 475–478):
  - ≥70%: scalps. Mesmo assim, só operar se recompensa ≥ risco, porque quase ninguém escolhe trades de 70% de forma consistente.
  - ≥60% (precisa R:R ≥ 1): H2/L2 na média móvel em tendência; wedge flag em tendência; pullback de rompimento de flag; H1/L1 em spike forte (não após clímax); vender o topo / comprar o fundo de um trading range, sobretudo na segunda entrada; reversões depois de rompimento forte da LTA com bom candle de sinal; final flag forte; terceiro ou quarto empurrão em "stairs". Também várias entradas a limite para traders experientes.
  - ~50% (precisa R:R ≥ 1,5): primeira entrada de um scale-in em range; operar dentro de tight trading range esperando rompimento; LH/HL no meio do range (recompensa típica de 2×).
  - ≤40% (precisa R:R ≥ 2): reversões contra tendência com stop minúsculo junto a uma resistência clara.
  - 40–60%: comprar teste de rompimento a limite; comprar abaixo de L1/L2 em nova alta; fade em magnetos (measured move); comprar clímax de venda.
- **Ordem prática**: (1) defina o stop; (2) dimensione a posição pelo risco em dinheiro; (3) estime a probabilidade; (4) só entre se o alvo mínimo coerente for plausível. Com 50%, o alvo precisa ser ≥ 2R; com 60%, ≥ 1R (pág. 481).
- **Checklist rápido**: com risco R, existe 60% de chance de 1R, 70% de 0,5R ou 40% de 2R? Se nenhuma vale nem para compra nem para venda, o mercado está em range. Aí stop-entry não funciona, e quem tem experiência faz fade com limite (págs. 481–482).
- **Honestidade com o alvo**: calcular a equação com alvo grande e depois sair cedo com lucro pequeno transforma uma equação positiva em negativa. Se você sai quase sempre antes do alvo planejado, provavelmente perde dinheiro (págs. 496, 499–501).
- **Scalp de 1 ponto com stop de 2 (Emini)**: exige ~70% de acerto só para empatar com comissão e 80% para lucrar. Ele chama de estratégia perdedora para quase todos (pág. 494).
- **A equação muda a cada tick**: se o trade anda bem, a probabilidade sobe e o stop pode subir. Se o mercado entra em range apertado, a probabilidade cai para ~50%. Com 1R:1R, saia perto do zero a zero (pág. 494). Equação marginal: saia rápido. Negativa: saia já, mesmo no prejuízo (pág. 496).
- **Sistemas de baixa probabilidade** só funcionam tomando **todos** os sinais. Quem escolhe a dedo pega os perdedores e perde o grande vencedor. Sistemas de alta probabilidade (≥60% com R:R ≥ 1) têm equação positiva em cada trade e toleram seletividade (pág. 489).
- **Alerta sobre backtest**: testando muitas ideias, algumas dão "8 em 10" por puro acaso (distribuição). Muitos sistemas otimizados viram 50/50 ao vivo (págs. 502–503). Isso é diretamente relevante para o nosso simulador.
- **Swing é o melhor caminho para a maioria**: risco ~2 pts, alvo ≥4 pts (≥2R), 40–50% de acerto, ~5 setups por dia, pelo menos 3 trades por dia. Os não vencedores ficam perto do empate (pág. 503).
- **Iniciante**: alvo ≥ stop, depois aumentar a seletividade e o alvo (pág. 503).
- **Sinal fraco de reversão**: serve para realizar lucro, não para abrir posição contrária (pág. 504).
- **Probabilidade direcional de movimento equidistante**: quase sempre fica em torno de 50%. Sobe para ~60–70% em spikes fortes, nos extremos de range e em pullbacks de tendência. No meio do range volta a 50% (págs. 505–513).
- **Spike forte**: stop no fundo do spike, alvo = measured move do spike. Entrar cedo melhora a matemática conforme o spike cresce: o risco fica fixo e o alvo aumenta. Depois de 1–2 barras fortes, stop no zero a zero ou acima de uma dessas barras (págs. 511–512, 516).
- **Measured move funciona** porque é o mínimo de que as instituições precisam para ter equação positiva. Muitos alvos também falham justamente por serem o mínimo (pág. 515).
- **Aumentar o stop sem aumentar o alvo, num mercado 50/50, dá expectativa zero**. Ele mostra isso por iteração (págs. 514–515).
- **Com stop largo ou scale-in**, um setup de 60% pode virar 80–90% de acerto (por exemplo, 90% de chance de 4 pts arriscando 8). O risco médio muda junto (pág. 515).
- **Scalper com stop > alvo**: se o mercado recuou fundo antes de andar a favor, aumente o alvo para algo próximo do risco efetivamente suportado (pág. 520).

### Cap. 26: Duas razões para entrar (págs. 524–534)
- **Regra**: exija duas razões. Qualquer par serve (pág. 524).
- **Basta uma razão**: (a) pullback em tendência forte que não venha depois de clímax ou final flag, mesmo um H1/L1 em spike forte; (b) overshoot de LTA com bom candle de reversão; (c) segunda entrada, porque a primeira já conta como razão (pág. 524).
- **Proibição**: em tendência íngreme, nada contra a tendência sem antes um rompimento significativo da LTA (com momentum, não apenas um deslize lateral) ou um overshoot de canal. Contagem de barras (H2/L2) não é padrão de reversão (pág. 524).
- **Lista de razões** (págs. 525–526): bom candle de sinal (reversal bar, two-bar reversal, ii); pullback à MM, sobretudo em duas pernas; pullback de rompimento; pullback em mercado always-in; teste de suporte/resistência (LTA, canal, teste de rompimento, measured move); dueling lines; H2/L2 no contexto certo (DB = H2, DT = L2); micro DB/DT e final flags; wedge flag (H3/L3); H4/L4; candle de sinal fraco no extremo do range (para fade); falha de qualquer coisa (rompimento, flag, overshoot, alvo não atingido por 1 tick, como o "5 ticks" ou "9 ticks").
- **Range apertado** (barras sobrepostas): não entre até um trend bar romper por ≥3 ticks e você esperar ele falhar, ou até aparecer uma barra pequena no extremo para fade (pág. 529).
- **Timing**: rompimentos de 1 tick no começo da barra de entrada contra a tendência costumam falhar. Rompimentos no final da barra são mais confiáveis (pág. 530).
- **Vender abaixo de barra de baixa forte** é mais confiável. Contra canal íngreme, espere um LH/HL em vez de pegar o wedge direto (págs. 529, 532).
- **Exemplo de scale-in contra tendência** (pág. 533): meia posição a limite na mínima anterior e mais meia 2 pts abaixo. Alvo de 1 pt se só a primeira executar. Se as duas executarem, sai tudo no preço da primeira (zero a zero numa, +2 na outra). Ele diz que não é para iniciantes.

### Cap. 27: Entrar com stop (págs. 535–536)
- **A entrada mais confiável**: o momentum leva você para dentro do trade. Iniciantes devem usar só isso até serem lucrativos (pág. 535).
- **Mecânica**: entrada 1 tick além do candle de sinal. Stop inicial 1 tick além do lado oposto do candle de sinal. **Se a barra de entrada fechar com corpo forte a favor, aperte o stop para 1 tick além da barra de entrada**. Caso contrário, mantenha o stop no candle de sinal até o mercado andar com força a favor (pág. 535).
- **Custo de execução**: para um scalp de 4 ticks é preciso andar ~6 ticks além do candle de sinal; para 8 ticks, ~10 ticks. Isso porque a entrada fica 1 tick além e o limite de saída normalmente só executa se o preço o atravessar (págs. 536, 551).

### Cap. 28: Entrar com limite (págs. 537–566)
- **Fases do mercado**: em spike forte, entre por stop (ou a mercado no fechamento). Em canal com ~10+ barras, quem tem experiência passa a comprar a limite na mínima da barra anterior ou abaixo dela. Em canal com ~20 barras perto de resistência, para de comprar e passa a vender a limite acima das máximas, realizando lucro e fazendo scale-in em vendas (pág. 537).
- **Iniciantes só com stop**. Uma entrada a limite é uma aposta de que o movimento vai reverter. Quem usa limite costuma operar menor e adicionar se o preço for contra (pág. 537).
- **Frequência**: por dia há ~10 setups razoáveis de stop e 20+ de limite. A maioria dos rompimentos de barra falha, então entradas a limite bem escolhidas tendem a ser mais confiáveis, mas são mais difíceis. Fazer fade cego de todo sinal também perde (pág. 546).
- **Lista longa de situações para limite** (págs. 538–544). Destaques:
  - Comprar no fechamento de trend bar forte em spike forte, ou na mínima da barra anterior, ou 1–2 ticks abaixo da máxima corrente.
  - Comprar 1 tick acima do fundo de um ii em tendência forte, arriscando 2 ticks para ganhar ≥4 (~60%).
  - Comprar no breakout point esperando um measuring gap.
  - Fade de spike contrário que ainda precisa de follow-through para virar o always-in.
  - Comprar a mínima de L1/L2 fracos no fundo de range ou em nova alta, porque eles viram armadilha.
  - Fade de scalps contra a tendência forte: comprar ~4 ticks abaixo do candle de sinal vendedor, arriscando ~3, porque os vendidos raramente chegam aos 6 ticks de que precisam.
  - Comprar o teste do candle de sinal original mesmo dezenas de barras depois.
  - Comprar 60–70% de pullback de tendência, arriscando até a mínima mais baixa, com alvo na máxima nova (R:R ~2, ~60%).
  - Em trending trading range days, colocar limite no measured move para testar o range anterior.
  - Em stairs, colocar limite no teste do degrau anterior.
- **Em bull trend, L1/L2 "não existem"**: são armadilhas. Topos em tendência forte viram bull flags em ~80% dos casos (pág. 548).
- **Fibonacci/bandas**: comprar a limite num pullback de 62% enquanto o preço cai é operar contra a perna atual. Melhor esperar um candle com fechamento altista ali e entrar por stop acima dele (pág. 548).
- **Spike forte sozinho não justifica comprar o pullback a limite**: pode ter sido um clímax exaustivo. Na dúvida, não compre enquanto o preço cai (págs. 547, 554).
- **Reforço a limite**: depois de uma boa segunda entrada, se o preço testa a mínima da barra de entrada, dá para dobrar 1 tick acima dela, arriscando 2 ticks. O smart money defende esse fundo (pág. 547).
- **Fade de canais**: o canal mais seguro é um range bem testado. O stop vai longe o bastante para tolerar o falso rompimento. **Ao fazer scale-in contra a tendência, saia (ou vire) no segundo movimento contra**: por exemplo, se você está vendendo em bull e surge um H2 perto da MM, saia ou inverta (pág. 551). Isso não serve para as últimas 2 horas do pregão.
- **Teste de rompimento**: comprar a limite perto da máxima do candle de sinal original arriscando 4–6 ticks, com >50% de chance de 4+ pts (págs. 551–552).
- **Em tendência forte é seguro entrar a qualquer hora**. Comprar a limite na MM reduz o risco, aumenta a recompensa e mantém o acerto. O stop vai abaixo do higher low mais recente (pág. 552).
- **Ressalva**: na maioria dos casos de fade de LTA ou de canal, entrar por stop depois da reversão rende um pouco menos, mas com muito mais certeza, e costuma ter equação melhor (pág. 564). Comprar em linhas de canal num bear forte é estratégia perdedora (pág. 566).

### Cap. 29: Stops de proteção e trailing (págs. 567–589)
- **O stop deve estar no mercado**, não só na cabeça. Há dois tipos: money management (ticks fixos) e price action (além de uma barra ou nível). Escolha um como rotina (pág. 567).
- **Scalp em canal**: tolere pullbacks de 1–2 barras e mantenha o stop abaixo do último swing low do canal (pág. 568).
- **Trailing de swing**: depois que o mercado faz uma nova máxima de swing, suba o stop para 1 tick abaixo do swing low mais recente. Se o stop for testado de novo, muitos preferem movê-lo para o zero a zero (págs. 568, 579–580).
- **Quando se forma um range** (por exemplo, a segunda faixa de um trending trading range day), **não faça trailing abaixo do pullback**, porque ele vai ser atingido. Realize lucro em força (no fechamento de um bull bar perto do topo) (págs. 568–569, 581).
- **Tolerar além do candle de sinal**: dá para segurar abaixo do sinal de um H2 se ele puder virar H3 (wedge). Alternativas: sair e recomprar no H3, inclusive com posição maior, ou entrar com meia posição no sinal duvidoso e completar no segundo sinal (págs. 568–569).
- **Stop largo por faixa diária**: alguns consideram que a tendência continua até um recuo de 50–75% da faixa média diária. O exemplo é comprar um pullback arriscando ~5 pts com alvo na máxima, com equidistância ≥60% (pág. 569).
- **Regra de stop inicial** (pág. 570): 1 tick além do candle de sinal até a barra de entrada fechar. Se a barra de entrada for forte, aperte para 1–2 ticks além dela. **Se a barra de entrada for doji, mantenha o stop original**, porque um doji é um range de uma barra.
- **Barra de entrada contra você** (pág. 570): numa compra a favor de uma bull forte, mantenha o stop no candle de sinal. Numa compra de reversão contra uma bear forte, saia se o preço perder a barra de entrada (e talvez inverta).
- **Barras grandes**: use um stop de money management (por exemplo, 8 ticks no Emini 5m) ou um recuo de ~70% do candle de sinal, ou seja, um stop a ~30% da altura do sinal acima da mínima, proporcional ao tamanho da barra (pág. 571).
- **Zero a zero**: depois do primeiro alvo parcial, stop na entrada. Os melhores trades raramente recuam mais de ~4 ticks além da entrada (pág. 571).
- **Reversão forte com duas pernas prováveis**: depois de realizar o scalp, você pode segurar o swing com o stop original mesmo se o preço voltar alguns ticks abaixo da entrada. Caso contrário sai no zero a zero e recompra, mas perde pontos (pág. 571).
- **Pullback quieto, barras pequenas**: use o stop habitual em ticks (por exemplo, 8) mesmo que fique além do candle de sinal, porque rompimentos de canal apertado costumam ter pullback além do sinal (pág. 571).
- **Teste do "eu entraria agora?"**: se a resposta é não, saia (págs. 571–572, 593).
- **"O mercado devolve o que te obrigou a arriscar"**: se o recuo depois da entrada foi de N ticks, ajuste o stop para N+1 além desse recuo e ponha o alvo em ~N ticks. A pág. 583 mostra um exemplo em que ele bate exato (págs. 572, 583).
- **Stop de referência**: no Emini 5m, com faixa diária de 10–15 pts, 8 ticks funcionam na maioria dos dias. O **maior stop necessário na primeira hora** costuma servir para o resto do dia. Stops de 1 tick são comuns, então vale pagar o tick extra (págs. 572, 586).
- **Situações que exigem stop grande e posição menor**: (a) entrar no fechamento de barras de um spike forte, com o stop teórico no fundo do spike; na prática, scalp maior com stop menor quando a entrada é tardia. (b) Comprar o fechamento de uma barra de clímax de venda, arriscando ~a altura dessa barra (pág. 573). Fade de final flag em clímax: risco ≈ altura da barra (pág. 574). Fade de rompimento em stairs ou em trending trading range day: risco ~5 pts para ganhar 5, >60% (pág. 574).
- **Swing com alvo fixo**: quando o trade chega a **metade do caminho até o alvo**, mova o stop para o zero a zero (págs. 575, 582).
- **Se as barras exigem stop grande**, aumente o alvo e reduza a posição. Mantenha a equação positiva (pág. 575).
- **Não aperte o stop depois de dojis pequenos** nas primeiras barras depois da entrada. Aperte depois de um trend bar forte, colocando o stop abaixo dele (págs. 577, 588).
- **Não aperte para além da barra mais recente** até o trade andar ~4 ticks a favor ou fechar com um corpo forte. Dê tempo ao trade (pág. 577).
- **Use o stop do mesmo tempo gráfico da entrada** (5m), não o do 1m (pág. 577).
- **Reverter no stop**: só quando o stop foi atingido antes do lucro de scalp, num contexto de reversão real (por exemplo, um L2 que falhou virando bull). Num stop run dentro de range apertado, não (pág. 572). Um ii que falha costuma ser uma boa reversão (pág. 578).

### Cap. 30: Realização de lucro e alvos (págs. 590–597)
- **Toda correção começa com realização de lucro**. Saia em força (acima de máximas antigas, no fechamento ou acima de trend bars grandes) e reentre no pullback (pág. 590).
- **O stop fica sempre no mercado. O alvo pode ser mental**, por exemplo um runner até o sinal contrário. Mesmo assim ele recomenda manter o limite no mercado: o alvo protege você de você mesmo (págs. 591, 594).
- **Ideal**: ≥60% e R:R ~2. Isso aparece só algumas vezes por dia, então em geral você aceita R:R ~1 (págs. 591–593).
- **Exemplo forex** (pág. 592): **EUR/USD** com faixa diária de ~100 pips e vários movimentos de 20 pips por dia em que um stop de 10 não seria atingido. Entrar em pullbacks à MM com stop de ~10 e alvo de 20 pips, ~60%. Nos exemplos da pág. 596, o risco era o tamanho do candle de sinal + 2 ticks (10–16 ticks) e o alvo de 20 ticks.
- **Contra a tendência**: aceite que ~80% das tentativas de reversão falham. Vender por stop abaixo de um bear bar pequeno no topo de uma bull forte é ruim, porque os touros compram ali (pág. 592).
- **Swing em tendência forte** (pág. 593): **saia de metade em ~2× o stop inicial, faça trailing, tire mais 1/4 em 3× e deixe o último 1/4 correr** até um sinal contrário forte ou o fechamento do dia. Alternativa aceitável: sair de tudo em 2R.
- **Uma confluência de razões** explica onde os pullbacks terminam (pág. 595). O alvo costuma ser a resistência óbvia, e o preço chega a 10 ticks além do sinal, o que dá exatamente um lucro de 8 ticks (pág. 595).
- **Mudar o plano conforme a força**: se o rompimento sai muito forte, transforme o "tudo em 20 pips" em "1/2 em 20, 1/4 em +10–20 e o resto até o fechamento". Num range, faça scalp de tudo (pág. 597).

### Cap. 31: Scale-in e scale-out (págs. 598–622)
- **Scale-out** é comum: parte como scalp, parte como swing. **Scale-in** a favor do lucro chama-se "pressing", e é natural em spikes fortes e canais (pág. 598).
- **Scale-in contra o preço** só com o quadro geral claro. O melhor caso é um pullback crescente numa tendência com always-in claro, ou o fade dos extremos de um range. **Scale-in numa reversão potencial é muito arriscado**. Melhor sair e esperar a segunda entrada (págs. 598–599).
- **"Nunca aumente um perdedor"** vale para trades contra a tendência. As instituições fazem scale-in a favor da tendência ou de valor, algo parecido com preço médio programado (pág. 600). O exemplo de catástrofe é comprar mais e mais num spike de venda forte (pág. 600).
- **Variáveis que precisam ser planejadas antes**: número de entradas, tamanho de cada uma, espaçamento, risco até o stop final a partir do preço médio, alvo em relação ao preço médio. **O risco total precisa ficar dentro do habitual**. Comece com 1/2 ou 1/3 da posição (págs. 601–604).
- **Onde colocar a segunda entrada**: no ponto onde ficaria o seu stop normal, com o stop final a mais uma distância igual depois dele. Exemplo: stop de 30c vira compra extra a −30c e stop a −60c (pág. 603).
- **Saída típica do scale-in**: tudo no preço da primeira entrada (zero a zero na primeira, lucro na segunda) ou mais (págs. 551, 615, 620).
- **Regras de segurança** (págs. 602–603): saia no **segundo movimento contra** (L2 perto da MM quando comprado contra uma bear); não faça scale-in contra a tendência na última hora; nunca contra uma tendência forte ("se vai estar mais baixo logo, ainda é cedo para comprar").
- **Forma menos arriscada**: tratar cada novo sinal válido como um trade separado, com stop e alvo próprios (págs. 604–606). Mesmo assim, ele diz que a maioria não deveria fazer scale-in (pág. 604).
- **Exemplo de scale-out com 4 lotes** (págs. 608–609): stop de 14c, saídas em 2R, 4R e assim por diante (ou em intervalos fixos), trailing abaixo de cada swing low novo e o último lote até perto do fechamento.
- **Pressing em spike** (págs. 616–618): vender no fechamento de cada bear trend bar forte e parar quando aparece uma barra de pausa (tail grande ou corpo contrário). Recolocar o contrato de scalp no fechamento seguinte. Somar contratos com stop no zero a zero nos anteriores, mantendo o risco total igual ao normal.
- **Stops redondos** (2/3/4/5 pts) costumam ser atingidos exatamente no tick antes da reversão. Quem faz scale-in coloca a ordem extra 1 tick antes do stop óbvio (pág. 621).
- **Trending trading range day**: limite a 2/3/4 pts abaixo do breakout point para testá-lo (págs. 621–622).

### Cap. 32: Preso dentro ou fora do trade (págs. 623–626)
- Um stop de entrada pode prender você num trade ruim, e um stop de proteção pode tirar você de um trade bom. Não se trata de as instituições caçarem stops (págs. 575, 623).
- **Lucrar com as armadilhas** usando limites no sentido oposto: vender na máxima de H1 fraco (spike sem força, barras pequenas com tails); comprar na mínima de L1 depois de vários bull bars ou fora de um spike de venda forte; comprar a mínima de L2 fraco depois de clímaxes de venda consecutivos; vender na máxima de um H2 com doji grande no meio do range (págs. 624–626).
- Depois de um sell climax duplo, espere uma correção de ≥10 barras. Um L2 ali é fraco (pág. 625).

---

## 2. Regras codificáveis

### 2.1 Equação do trader (filtro de entrada)
- `EV = p·Alvo − (1−p)·Risco − custos > 0`.
- Combinações que o autor aceita (alvo/risco → p mínima para empatar sem custos): 0,5R → 67% (ele exige ~70–80%); 1R → 50% (ele exige ≥60%); 1,5R → 40% (usa com ~50%); 2R → 33% (usa com 40–50%); ≥3R → aceita 30–40%.
- **Regra padrão do autor**: só entrar se for plausível um alvo ≥ 1R com p ≥ 60%, ou ≥ 2R com p ≈ 50%. Alvo < 1R com entrada por stop é proibido para quem não é especialista.
- Regra de consistência: o alvo usado na equação = o alvo realmente executado. Medir no backtest a **% de saídas antes do alvo** e o R médio efetivo.
- Saída por deterioração: se o mercado entra em range apertado depois da entrada (equação ~50/50 com 1R:1R), sair perto do zero a zero.

### 2.2 Stop vs limite
- **Stop**: padrão. Usar em spike forte, nas primeiras barras de um canal e em pullbacks de tendência (H1/H2, L1/L2 no lado certo), em reversões depois de um rompimento de LTA e com a segunda entrada.
- **Limite** (só para experientes): canal com ≥10 barras (comprar na mínima da barra anterior ou abaixo dela); canal com ≥20 barras perto de resistência (vender acima das máximas); extremos de range bem testado; fade de sinais fracos contra a tendência (L1/L2 em bull, H1/H2 em bear); teste de breakout point ou do candle de sinal original; MM em tendência forte; measured move em trending trading range day.
- **Não usar limite** depois de um spike que pode ser clímax, nem em pullbacks de 62% ou bandas enquanto o preço ainda cai (melhor: candle de fechamento a favor + stop acima dele).
- **Range apertado / barbwire**: nada de stop-entry. Esperar trend bar romper ≥3 ticks e falhar, ou barra pequena no extremo.

### 2.3 Stop inicial
- Padrão: 1 tick além do extremo oposto do candle de sinal.
- Barra de sinal grande: stop de money management (ticks fixos proporcionais à barra) ou ~60–70% de recuo do sinal, com posição menor.
- Pullback quieto com barras pequenas: stop habitual em ticks, mesmo que fique além do sinal.
- Swing em tendência: abaixo do higher low mais recente (ou do fundo do spike).
- Ajuste empírico: o maior recuo necessário na primeira hora (ou na sessão) define o stop do dia. Somar 1 tick contra stop runs.

### 2.4 Apertar stop / trailing
- Ao fechar a barra de entrada: se for trend bar forte a favor, stop para 1–2 ticks além da barra de entrada. Se for doji, manter o stop original.
- Barra de entrada contra: a favor da tendência, manter. Em reversão contra tendência forte, sair se o preço perder a barra de entrada.
- Não apertar antes de ~4 ticks a favor (Emini; no forex, ~0,4–0,5R) ou de um corpo forte. Não apertar depois de dojis.
- Trailing de swing: depois de uma nova máxima de swing, stop 1 tick abaixo do último swing low (o inverso para vendas).
- Quando surge um range (clímax de compra, três empurrões, barras sobrepostas): parar o trailing e realizar em força.

### 2.5 Zero a zero
- Depois do primeiro parcial (scale-out): stop na entrada.
- Swing com alvo fixo: zero a zero ao atingir **50% do caminho até o alvo**.
- Spike forte: zero a zero depois de 1–2 trend bars grandes a favor.
- Exceção: reversão forte com duas pernas esperadas, em que se mantém o stop original no runner mesmo se o preço devolver alguns ticks.

### 2.6 Alvos
- Scalp: alvo ≥ risco (1R). O alvo de preço exige o movimento + 1 tick para executar a limite (6 ticks além do sinal = 4 de lucro, no Emini).
- Swing: ≥2R. Variante de scale-out: 1/2 em 2R, 1/4 em 3R, 1/4 runner até sinal contrário ou fechamento.
- Measured move: altura do spike (de preferência corpo a corpo, da abertura da primeira barra ao fechamento da última) projetada a partir do fim do spike. Altura do range projetada no rompimento. Leg1 = leg2.
- Alvos estruturais: teste da máxima ou mínima do swing, teste do breakout point, da MM, de topos de range anteriores.
- Alvo adaptativo: se o trade exigiu um recuo de N ticks, alvo ≈ N ticks a partir da entrada.
- Range: scalp de tudo. Tendência forte: segurar mais.

### 2.7 Scale-in / scale-out
- Scale-out: permitido e recomendado em swings fortes.
- Scale-in a favor (pressing): somar no fechamento de trend bars do spike e parar na barra de pausa. Stop no zero a zero nas entradas anteriores para manter o risco total ≤ normal.
- Scale-in contra o preço: só em pullback de tendência clara ou nos extremos de range. Posição inicial de 1/3 a 1/2. Segunda entrada onde estaria o stop normal, stop final a mais 1 stop. Saída no preço da primeira entrada. **Abortar no segundo movimento contra (H2/L2 contra perto da MM)**, nunca contra tendência forte e nunca na última hora.
- Alternativa segura: cada novo sinal válido é um trade independente.
- Riscos: risco efetivo maior do que o planejado; preço médio ruim; capitulação no clímax; complexidade operacional.

---

## 3. Números do autor (estimativas subjetivas, não estatísticas)
- 50% = incerto; 60% = setup bom; 40% = recompensa muito maior que o risco (pág. 479).
- Setups ≥60%: H2/L2 na MM, wedge flags, breakout pullbacks, H1/L1 em spike forte, extremos de range em segunda entrada (págs. 475–476).
- Comprar no topo de um pullback de duas pernas à MM em bull forte: ~70%. Comprar no topo de um range em bear forte: ~30% (pág. 494).
- Low 2 abaixo da MM em bear forte: ~70% para 2 pts contra 2 pts (págs. 492–493).
- Quase todos os trades ficam na faixa de 40–60% em ~90% do tempo. O edge vem dos ~10% restantes (págs. 512–513).
- Spike forte de 3 barras: ~70% de chance de continuar pela altura do spike. Depois de crescer: ≥60% (pág. 511).
- Rompimento de range: ~60/40 contra o sucesso. "A maioria dos rompimentos falha" (págs. 507, 578).
- Tentativas de reversão em tendência: ~80% falham e viram flags (págs. 515, 548, 592). Short contra a tendência na pág. 499: ~30%.
- Tight trading range: ~50/50 para o lado do rompimento, que costuma andar várias vezes a altura do range (pág. 510).
- Breakout de range apertado num trending trading range day: ~70% de testar o range acima (pág. 554). Trending trading range day depois de rompimento: ≥60% (pág. 621).
- ii em tendência forte comprado a limite: ~60%, risco 2 ticks, alvo ≥4 (pág. 538).
- Pullback de 60–70%: ~60% de nova máxima, R:R ~2 (pág. 544).
- Scalp de 1R contra 2R de stop: precisa de ~70% para empatar e ≥80% para lucrar (pág. 494).
- Swing: 40–50% de acerto, risco ~2 pts, alvo ≥4 pts, ~5 setups por dia (pág. 503).
- Emini: 6 ticks além do sinal para 4 de lucro, 10 para 8 (pág. 536). Stop típico de 8 ticks com faixa diária de 10–15 pts (pág. 572). Pullbacks em tendência raramente passam de 7 pts com faixa diária < 15 (pág. 569).
- EUR/USD: faixa diária de ~100 pips, stop de ~10 e alvo de ~20 pips em pullbacks à MM, ~60% (pág. 592).
- Tendência intacta enquanto o pullback for < 50–75% da faixa média diária (para quem usa stop largo) (pág. 569).
- Com stop largo ou scale-in, um setup de 60% pode passar a ganhar 80–90% das vezes (pág. 515).
- Clímax ou três empurrões: correção de ≥10 barras e duas pernas (págs. 581, 619, 625).
- Algoritmos institucionais perdem de 30% a 70% das vezes. HFT provavelmente acerta ≤55% (págs. 487, 490).

---

## 4. O que isso muda no nosso simulador

**Premissas atuais**: entrada por stop 1 tick além do candle de sinal, válida só na barra seguinte. Stop além do candle de sinal ou do extremo do pullback. Variantes de gestão: (A) 50% em 1R + resto no alvo com stop no zero a zero; (B) tudo em 2R; (C) tudo em 1R. Barras ambíguas contam como stop.

### Onde a gestão do Brooks difere
1. **Entrada**: o padrão do simulador (stop 1 tick além, validade de 1 barra) é exatamente o que ele recomenda para iniciantes (pág. 535). Ele, porém, (a) aceita a entrada vários barras depois quando o sinal é um bear trend bar forte no topo (pág. 532); (b) acha que a maior parte dos setups está em entradas a limite (2:1 frente às de stop), sobretudo no fade de sinais fracos em ranges e canais maduros. O simulador ignora essa família inteira. Uma ideia é testar o "trade inverso": comprar a limite na mínima de um L1/L2 fraco em bull.
2. **Filtro de contexto**: ele só aceita stop-entry quando há tendência ou extremo de range. Em range apertado ou barbwire não há stop-entry. Contra tendência só depois de rompimento de LTA. Exige duas razões, exceto em segunda entrada ou pullback de tendência forte.
3. **Stop**: o stop no sinal coincide com o dele, mas ele **troca para money management (ticks fixos ou % do sinal) quando a barra é grande**, usa stop mais largo que o sinal em pullbacks quietos, e no swing usa o higher low ou o fundo do spike. O simulador não adapta o stop ao tamanho da barra nem à volatilidade do dia.
4. **Apertar o stop**: ele aperta para além da **barra de entrada** se ela fechar forte, e não aperta se ela for doji. O simulador não tem esse passo intermediário.
5. **Zero a zero**: na variante A movemos o stop para a entrada logo depois de 1R. Ele faz isso depois do primeiro parcial (igual), **mas no swing com alvo fixo só em 50% do caminho**, e em reversões fortes mantém o stop original no runner. Mover para o zero a zero cedo demais em tendências com recuos alguns ticks além da entrada pode cortar vencedores.
6. **Parciais**: o esquema dele para swing em tendência forte é **1/2 em 2R, 1/4 em 3R e 1/4 runner com trailing por swing lows** (pág. 593), não 1/2 em 1R. O 1R parcial dele é coisa de scalp em range.
7. **Alvo dependente do contexto**: range pede scalp de 1R (tudo). Tendência forte ou spike pede 2R+ ou measured move. Os nossos alvos fixos ignoram o regime.
8. **Trailing estrutural**: stop abaixo do último swing low a cada nova máxima de swing, e parar o trailing quando um range se forma, realizando em força. Não testamos isso.
9. **Scale-in**: ele usa scale-in (pressing a favor e entradas extras em pullbacks de tendência ou extremos de range), mas desaconselha para a maioria. É um ponto de baixa prioridade.
10. **Custos e fill**: ele insiste que o alvo a limite só executa se o preço passar 1 tick do alvo. Precisamos conferir se o simulador já exige "atravessar o alvo" (spread no forex). Ele também diz que o custo destrói scalps pequenos (< 1R ou alvos pequenos em pips).
11. **Barras ambíguas = stop** é conservador e coerente com a postura dele. Ainda assim, vale medir a sensibilidade, porque ele observa que os melhores trades raramente recuam mais de alguns ticks além da entrada.
12. **Alerta de overfitting** (págs. 502–503): testar muitas variantes e escolher a melhor gera "80%" falsos. É preciso validar fora da amostra e corrigir para múltiplas comparações.

### Hipóteses de gestão para testar (até 6)
1. **H1, aperto pela barra de entrada**: depois que a barra de entrada fecha, se ela for trend bar forte a favor (corpo ≥ 50–60% da faixa, fechamento no terço favorável), o stop vai para 1 tick além da barra de entrada. Se for doji, fica o stop original. Comparar com o stop fixo atual.
2. **H2, escada de parciais do Brooks**: 1/2 em 2R, 1/4 em 3R e 1/4 runner com trailing por swing (abaixo do último swing low depois de cada nova máxima de swing) ou saída no fechamento da sessão. Comparar com A (1/2 em 1R + zero a zero) e B (tudo em 2R).
3. **H3, zero a zero tardio**: mover o stop para a entrada só quando o preço chegar a 50% do alvo (ou depois do primeiro parcial em 2R), em vez de depois de 1R. Medir a taxa de stops no zero a zero seguidos de alvo atingido.
4. **H4, alvo por regime**: em contexto de range (preço no extremo de um range definido, ou EMA plana), alvo de 1R para a posição toda. Em contexto de tendência ou spike (EMA inclinada, sinal a favor), alvo ≥2R ou measured move do spike (corpo a corpo). Comparar com um alvo único.
5. **H5, stop adaptativo à volatilidade**: quando o candle de sinal é maior que X × ATR (ou que a mediana recente), usar um stop de money management (por exemplo 1× ATR, ou ~60–70% do sinal) com alvo em R recalculado e posição normalizada pelo risco. Opcional: stop de pullback quieto em N pips fixos mesmo além do sinal. Comparar expectativa por R e drawdown.
6. **H6, entradas a limite de fade** (nova família): em tendência definida (always-in), comprar a limite na mínima de candles de sinal L1/L2 fracos (doji ou bear bar pequeno) contra a tendência, com stop de ~stop habitual e alvo no gatilho do H1/H2 ou na máxima do swing. Alternativa: no topo ou fundo de um range bem testado, entrar a limite no extremo da barra fraca. Comparar a expectativa com a entrada por stop no mesmo contexto. É preciso modelar o fill a limite de forma conservadora, exigindo que o preço atravesse 1 pip.

(Extra, de menor prioridade: o filtro "duas razões", ou seja, exigir dois fatores de confluência como H2 + toque na MM ou segunda entrada, e não fazer stop-entry quando as últimas N barras se sobrepõem mais de X%.)


---

# Notas de estudo: Al Brooks, "Trading Price Action: Trends" (resumo Bookey)

**Fonte:** um resumo de terceiros (Bookey), não o livro. Ele tem quatro partes: (a) resumos por capítulo, nas págs. 8-112; (b) "Best Quotes", com a paginação do livro original, nas págs. 114-151; (c) perguntas e respostas por capítulo, nas págs. 153-277; (d) um quiz, nas págs. 279-304.
**Limitações:** vários capítulos são cortados no meio pela marca "Install Bookey App" (caps. 3, 6, 9, 12, 15, 18, 21, 24 e 27). Por isso faltam detalhes numéricos que estão no livro. As seções "Critical Thinking" e "Example" foram escritas pelo resumidor. Elas aparecem aqui marcadas com **[Comentador]** e não representam o Brooks. As respostas do Q&A também são paráfrases do resumidor, às vezes imprecisas (ex.: pág. 200-201 confunde canais convergentes e paralelos). As "Best Quotes" são a fonte mais fiel ao Brooks.
Todas as referências "p." são páginas do PDF do resumo.

---

## 1. Notas por capítulo

### Cap. 1: Parte I, Price Action (p. 8-13)
- Price action é qualquer variação de preço, em qualquer gráfico ou timeframe. Nada deve ser descartado, porque um detalhe pequeno pode virar um ótimo trade (p. 9, 114).
- A pergunta central é se o mercado está em tendência ou em range (p. 9-10, 114).
- Na maior parte do tempo a chance de direção fica perto de 50/50. Raramente se chega a 60/40, e essa vantagem pode se inverter rápido. Sempre convém ter um plano para o cenário oposto (p. 10, 114-117).
- As instituições e os algoritmos (HFT) dominam o volume. O preço é a pegada delas, então a ideia é seguir o que elas fazem, não os comentaristas (p. 10-11, 115).
- No Q&A, o resumidor diz que a recompensa deve ser pelo menos 2x o risco (p. 156).
- **[Comentador]** Cita vieses comportamentais (Kahneman/Tversky) e lembra que interpretações diferentes levam a resultados diferentes (p. 13).

### Cap. 2: Espectro, da tendência extrema ao range extremo (p. 14-19)
- Num extremo, quase todo tick vai na mesma direção. No outro, cada tick é desfeito pelo seguinte. Nenhum dos extremos dura muito (p. 14, 115).
- **Inércia:** em tendência, a maioria das tentativas de reversão falha. Em range, a maioria das tentativas de rompimento falha (p. 15, 115).
- Toda tendência contém ranges menores, e todo range contém tendências menores (p. 15, 116).
- Brooks prefere contar pernas (High 1/2, Low 1/2) a usar ABC ou Elliott (p. 16, 158).
- Rompimentos falhos, inclusive os do meio do dia, podem gerar bons swings (p. 16-17).
- **[Comentador]** Fatores externos, como notícias e geopolítica, complicam essa classificação (p. 19).

### Cap. 3: Trend bars, dojis e clímax (p. 20-21; Q&A p. 161-165)
- Barra com corpo é uma trend bar. Barra sem corpo, ou com corpo pequeno, é doji, uma espécie de "range de uma barra" (p. 20-21, 116).
- Toda tendência começa com uma trend bar, às vezes só um pouco maior que as vizinhas (p. 116).
- Cada trend bar forte é tecnicamente um "clímax" pequeno, mas a maioria não vira a primeira perna de uma reversão climática (p. 117).
- Uma barra anormalmente grande no fim de uma tendência longa sugere exaustão (p. 21, 164).
- A pressão compradora e a vendedora se acumulam. Num bull trend, corpos bear cada vez mais frequentes indicam vendedores ganhando força (p. 21, 164-165).

### Cap. 4: Breakouts, ranges, testes e reversões (p. 23-28)
- A habilidade mais importante é separar o rompimento bem-sucedido do falho (p. 119).
- Breakout bem-sucedido tem trend bars consecutivas e sem sobreposição. O falho tem barras pequenas e sobrepostas, que voltam rápido (p. 167).
- Sequência típica: spike, depois pullbacks que formam um canal, e o canal fica mais largo e raso até virar range (p. 24, 119-120).
- No canal, os bears começam a vender em partes, mirando um teste da base do canal (p. 24).
- A maioria das reversões vira range, mas o movimento costuma bastar para um swing (p. 25, 119).
- Cada bull flag tende a ser maior que a anterior, porque os bulls realizam mais e os bears ficam mais agressivos (p. 119).
- **[Comentador]** Murphy como contraponto (p. 28).

### Cap. 5: Signal bars, entry bars, setups e candles (p. 29-33)
- Setup é qualquer padrão que justifique uma ordem. Toda barra é setup nas duas direções (p. 29-30, 120).
- A barra de sinal fica identificada quando a ordem é executada. Depois vêm a entry bar e a follow-through bar (p. 30, 172).
- A habilidade central é saber se há mais compradores ou mais vendedores acima ou abaixo da barra anterior (p. 120).
- **Regra-chave:** quanto mais forte a tendência, menos importa a aparência do sinal. Quanto mais contra a tendência, mais forte o sinal precisa ser. As tendências mais fortes costumam ter sinais "feios" (p. 120).
- Iniciantes devem operar só sinais a favor da tendência (p. 31).
- Os nomes de candles importam menos que o contexto (p. 31-32, 175).
- No Q&A, o resumidor sugere afastar a stop de entrada 1-2 ticks para evitar armadilhas de 1 tick (p. 174).
- **[Comentador]** Alerta para não depender demais dos sinais (p. 33).

### Cap. 6: Reversal bars (p. 34-35; Q&A p. 177-180)
- **Bull reversal bar**, pelo resumo (p. 34-35, 177-178):
  - fecha acima da abertura, ou pelo menos acima do ponto médio;
  - abre perto ou abaixo do fechamento anterior;
  - tem sombra inferior de cerca de 1/3 a 1/2 da amplitude;
  - sobrepõe pouco as barras anteriores;
  - é seguida por uma entry bar forte.
- No Q&A aparece também o fechamento acima do fechamento anterior (p. 177).
- **Bear reversal bar:** o espelho.
- Muita sobreposição com as barras anteriores sugere range, e o sinal vale menos (p. 34, 179).
- Doji logo depois do sinal indica pouca convicção (p. 180).
- Sombra grande com corpo pequeno indica indecisão (p. 180).
- Para operar contra a tendência, exige-se antes uma quebra de LTA/LTB (p. 34).
- Quando o mercado tenta algo duas vezes e falha, costuma tentar o oposto (p. 121).

### Cap. 7: Outros tipos de signal bar (p. 37-41; Q&A p. 182-186)
- Em range apertado, sinais valem pouco. Nem todo sinal disparado merece trade (p. 37, 123).
- Uma trend bar forte no spike é sinal por si só, com entrada no fechamento ou a mercado (p. 37-38).
- Two-bar reversal é um dos setups mais comuns. Three-bar reversal é uma variante (p. 38-39, 123).
- Inside bar, padrão ioi e micro double top/bottom antecipam rompimentos (p. 39-40).
- **Falha de reversal bar:** a barra seguinte rompe o lado oposto em vez de confirmar (p. 40).
- **Shaved bar** é uma barra sem sombra, sinal de força (p. 40).
- **Exhaustion bar** é uma trend bar anormalmente grande (p. 40).
- Um pullback "perfeito e fácil" costuma indicar tendência fraca. Sinais fracos fazem parte das tendências fortes (p. 123-124).
- Os shorts presos vão recomprando em partes enquanto a tendência sobe (p. 123).

### Cap. 8: Outside bars (p. 42-46; Q&A p. 186-191)
- Definição: máxima acima da máxima anterior e mínima abaixo da mínima anterior (p. 42).
- Pode funcionar como barra de range, de reversão ou de tendência, conforme o contexto (p. 42).
- Dentro de um range, a outside bar quase não traz informação (p. 43-44).
- Entrar logo no rompimento de uma outside bar grande é arriscado. Convém usar stop menor, posição menor, ou esperar (p. 42-43, 124).
- A outside bar é uma boa entry bar se a barra anterior era um bom signal bar (p. 43, 125).
- Depois dela pode aparecer o padrão ioi, inside-outside-inside (p. 43).
- Numa reversão forte, ela age como trend bar e prende o lado perdedor (p. 43).
- **Lição central:** na dúvida, esperar mais price action (p. 124).
- "Barbwire" é um range apertado de barras sobrepostas, onde rompimentos falham com frequência (p. 189).
- No Q&A, o resumidor fala em instituições "manipulando" falsos rompimentos. No Brooks, é a lógica de deixar o bear flag disparar para prender traders (p. 125, 190).

### Cap. 9: A importância do fechamento da barra (p. 47-48; Q&A p. 191-194)
- Entrar antes do fechamento rende 1 tick a mais às vezes, mas 1-2 vezes por dia o sinal some e custa cerca de 8 ticks (p. 125).
- Quem tenta pegar fundo em tendência forte é pego por quedas de último minuto (p. 47).
- Muitas saídas ruins acontecem antes do fechamento da entry bar. Seguir o plano e a stop inicial resolve (p. 48, 126).
- As instituições olham o fechamento, por exemplo em gráficos de linha (p. 48, 192).
- Brooks prefere o gráfico de 5 min ao de 3 min, que gera mais stops falsos, e prefere olhar um gráfico só (p. 48, 126).

### Cap. 10: ETFs e gráficos invertidos (p. 50-52; Q&A p. 196-199)
Não estava na lista do pedido, mas tem ideias úteis:
- Inverter o gráfico muda a percepção e ajuda a evitar viés (p. 50).
- **Segunda entrada** costuma ser melhor que a primeira (p. 50, 128).
- Um preço "bom demais" na segunda entrada pode ser armadilha: bom preço, trade ruim (p. 51, 128).
- Padrões confiáveis falham cerca de 40% das vezes e se transformam em padrões maiores (p. 128).
- **Com 4 ou mais trend bars consecutivas de tamanho normal (não climáticas), compre pelo menos uma posição pequena a mercado** (p. 128).
- Entrada atrasada: entrar com o mesmo risco que teria a entrada original, e depois usar trailing stop (p. 51, 198).

### Cap. 11: Parte II, linhas de tendência e canais (p. 53-54; Q&A p. 199-203)
- Num bull, a LTA fica abaixo das mínimas e a linha de canal acima das máximas. Num bear, o inverso (p. 53).
- O canal pode ser paralelo, convergente (cunha, triângulo) ou divergente (triângulo expandido) (p. 53).
- A LTA serve para trades a favor da tendência. A linha de canal serve para trades contra (p. 53).
- Num canal lateral, as linhas são suporte e resistência. Na resistência, a instituição tanto pode estar abrindo short quanto saindo do long (p. 54, 129).
- No triângulo simétrico há duas LTs e nenhuma linha de canal (p. 129).
- Exemplo do livro: entrar 1 tick acima ou abaixo do opening range, com alvo num measured move igual à altura do triângulo expandido (p. 54, 129, 202).
- Linhas curvas e bandas são subjetivas demais (p. 203).

### Cap. 12: Trend lines (p. 55-56; Q&A p. 203-207)
- A LTA liga mínimas de swing. A LTB liga máximas de swing (p. 55).
- A linha também pode ser uma regressão linear ou uma paralela a uma linha de canal (p. 56).
- Os melhores trades vão a favor da tendência até a LT ser rompida (p. 56).
- **A quebra da LT é o primeiro sinal de que um lado só não controla mais o mercado.** A partir daí, a negociação de dois lados fica mais provável (p. 56, 129).
- Cada rompimento falho vira o segundo ponto de uma nova LT, mais longa e mais rasa (p. 129). A tendência enfraquece a cada nova linha (p. 55).
- A maioria dos rompimentos falha (p. 129).
- Muitos testes sem quebra resolvem ou em rompimento forte ou em aceleração (p. 204).
- O iniciante vende quando o preço cai até a LTA. O experiente compra ali (p. 205).
- Se uma linha de canal muito íngreme é testada e não rompida, desenhe a linha de outro jeito (p. 130).

### Cap. 13: Trend channel lines (p. 58-60; Q&A p. 209-214)
- A linha de canal serve para "fadear" uma tendência que foi longe demais, rápido demais (p. 132).
- Construção: traçar a LT e depois uma paralela que encoste nos extremos do lado oposto (p. 58-59, 209).
- **Overshoot** (rompimento da linha de canal) pode dar em reversão, em range ou em aceleração (p. 59).
- Um rompimento acima do topo de um canal de alta costuma ser rali climático, que reverte para dentro do canal e muitas vezes atravessa a base (p. 132).
- **Um rompimento abaixo de um canal de baixa costuma falhar em cerca de 5 barras, mas pode ser o início de uma perna mais forte** (p. 132).
- O overshoot está ligado à cunha. Três empurrões se comportam como cunha (p. 59, 136).
- Redesenhar a linha de canal toda hora para achar topo é sinal de estar do lado errado (p. 211).
- Depois do overshoot, uma reversão rápida para dentro do canal é sinal de falha (p. 211).
- **[Comentador]** Na resposta sobre volume (p. 212), o resumidor fala de volume nos pontos de virada. Isso não aparece no resumo principal.

### Cap. 14: Canais (p. 61-64; Q&A p. 214-218)
- Tipos: canal de tendência (linhas diagonais), range (horizontal), triângulo e cunha (linhas convergentes) (p. 61-62).
- Num canal de alta, compra-se na metade inferior e evita-se comprar perto da resistência. Num canal de baixa, vende-se na parte de cima (p. 62).
- **Efeito vácuo:** o preço corre até a linha do canal porque os participantes esperam o toque para agir (p. 62, 133).
- **Depois de um rompimento de canal seguido de volta para dentro, o mercado tende a testar o outro lado do canal, e costuma rompê-lo pelo menos um pouco** (p. 133).
- Canais costumam terminar após cerca de três empurrões (p. 216).
- Measured move pela altura do canal (p. 63, 218).
- O conceito de "always-in": ficar comprado ou vendido conforme o lado que controla (p. 217).
- Opere o mercado que está na tela, não o que você espera que comece (p. 133).

### Cap. 15: Micro canais (p. 65-66; Q&A p. 218-222)
- **Definição:** uma LT desenhada sobre 2 a cerca de 10 barras, com quase todas encostadas na linha e pullbacks mínimos ou nulos (p. 65, 219).
- Força: mais barras, corpos maiores e sombras menores (p. 65).
- Num micro canal forte, o primeiro pullback, ou primeira quebra, tende a falhar (p. 65, 133).
- Um rompimento falho de micro canal dá trade na direção original (p. 134).
- Micro canal de baixa dentro de bull trend é bull flag: compra-se o rompimento para cima. Micro canal de alta dentro de bear trend é bear flag (p. 66, 220).
- No Q&A: num bull, comprar acima da máxima da barra que rompe a micro LT, ou seja, a falha do pullback (p. 220).
- Se a compra dispara mas surge bear reversal bar em 1-2 barras, forma-se um micro double top de venda (p. 134).
- Um canal muito apertado é, na prática, um spike (p. 134).
- Depois de um micro canal muito longo, a reversão fica mais provável. Opera-se o breakout pullback (p. 222).

### Cap. 16: Linhas horizontais, swing points e níveis (p. 68-70; Q&A p. 224-227)
- Em dias de range, as linhas nos swing highs e lows funcionam como barreira, e os rompimentos falham, gerando reversões de higher high ou lower low (p. 68, 136).
- **Segundos sinais são os melhores** (p. 68-69, 136).
- Em dias de tendência, as linhas horizontais servem só para entrar em pullback, como o breakout pullback no nível rompido (p. 69, 136).
- Para fadear um swing num dia de tendência, exige-se antes uma quebra de LT e uma reversal bar forte (p. 69-70).
- Três empurrões equivalem a uma cunha (p. 136).

### Cap. 17: Parte III, tendências (p. 71-76; Q&A p. 227-231)
- Tendência é uma série de mudanças de preço majoritariamente para cima ou para baixo. Hierarquia: trend, swing, pullback, leg (p. 71).
- Fases: spike, depois canal com momentum menor, depois range (p. 72).
- Brooks estima que **cerca de 80% das tentativas de reverter uma tendência falham** (p. 137, 229).
- Se você sente urgência e torce por um pullback, provavelmente o mercado está em tendência (p. 136).
- A melhor relação risco/retorno aparece depois da quebra da LT ou no primeiro pullback (p. 72).
- Em bull trend, procure compras na última hora (p. 137).
- **[Comentador]** Schwager e Murphy como contraponto (p. 76).

### Cap. 18: Exemplo de como operar uma tendência (p. 77-78; Q&A p. 231-235)
- A simples existência de uma tendência já justifica uma posição pequena a mercado (p. 77, 138).
- Entradas num bull (p. 77):
  - H2 na média móvel;
  - pullback de bull flag em cunha;
  - breakout pullback;
  - H1 num spike forte;
  - acima de um swing high anterior quando a tendência é forte.
- Num bear, o espelho (p. 78).
- Ordens limitadas, para quem tem experiência: comprar na mínima da barra anterior num bull forte, vender na máxima da barra anterior num bear forte (p. 78, 234).
- Trailing stop sob o último swing low (p. 232).
- O swing acerta menos de 50%, então depende de ganhos grandes (p. 138).
- As tendências fazem de tudo para deixar o trader de fora (p. 138).

### Cap. 19: Sinais de força na tendência (p. 80-86; Q&A p. 237-240)
- Lista do resumo (p. 80-82, 237):
  - o movimento vai de um canto do gráfico ao outro;
  - topos e fundos em sequência na mesma direção;
  - muitas trend bars a favor da tendência;
  - pouca sobreposição de corpos;
  - sombras pequenas;
  - gaps entre barras e breakout gaps;
  - gap de abertura;
  - pullbacks pequenos e raros;
  - ausência de clímax e de barras gigantes;
  - reversões fracas que falham.
- Quanto mais sinais desses, mais o foco deve ser só a favor da tendência. Os setups contrários devem ser vistos como entradas a favor, colocando a stop onde os contra-tendência serão obrigados a sair (p. 140).
- Numa tendência forte não é preciso setup para entrar (p. 140).
- **20 barras ou mais longe da média móvel indicam tendência muito forte, e é provável encontrar compradores na MM** (p. 140). O projeto já testou isso.
- Sinais de enfraquecimento: pullbacks maiores, mais realização de lucro, mais estruturas de range (p. 82).
- **[Comentador]** Malkiel ("Random Walk") como contraponto (p. 86).

### Cap. 20: Duas pernas (p. 87-89; Q&A p. 240-244)
- O mercado tenta tudo duas vezes, por isso os movimentos se dividem em duas pernas (p. 87, 140).
- Uma correção típica tem uma perna contra, um pequeno repique a favor e uma segunda perna contra, que muitas vezes vai além da primeira (p. 87).
- Brooks prefere tratar a primeira perna forte como o início do momentum, o equivalente à onda 3 de Elliott (p. 87).
- Depois de um pullback, a tendência costuma fazer mais dois empurrões para testar o extremo (p. 87).
- Cada quebra de LT e cada pullback é uma perna, e as pernas maiores são feitas de menores (p. 141).
- Se não estiver confiante na leitura, não opere (p. 141).

### Cap. 21: Parte IV, padrões comuns de tendência (p. 90-91; Q&A p. 244-247)
- Em dia de tendência, pegue toda entrada a favor, mesmo a fraca. Contra a tendência, só com quebra de LT e reversal bar forte, no máximo 2-3 por dia, e só como scalp (p. 91, 141-142).
- Se estiver perdendo entradas a favor, pare de operar contra (p. 141).
- Opening range pequeno sugere rompimento. Médio sugere trending trading range. Grande sugere spike and channel (p. 91, 246).
- O padrão costuma ser reconhecível nos primeiros 30-60 minutos (p. 142).
- Um único swing num dia de tendência pode render tanto quanto 10 scalps (p. 142).

### Cap. 22: Spike and channel (p. 93-96; Q&A p. 249-253)
- O spike é uma ou mais trend bars com urgência, normalmente na primeira hora (p. 93, 144).
- Quanto mais forte o rompimento, maior a chance de follow-through em forma de canal (p. 144).
- Depois do spike vem um pullback, que pode durar de 1 barra a algumas dezenas, e então o canal começa (p. 93, 144).
- O canal tem barras sobrepostas e negociação de dois lados. Deve ser operado como trending trading range: num canal de alta, comprar abaixo da mínima de barras anteriores e vender acima de swing highs (p. 94, 144).
- O canal termina num measured move ou numa falha do terceiro empurrão (p. 94).
- **Alvo de correção: o mercado costuma corrigir até o início do canal, o que funciona como teste do gap** (p. 95, 144). Topos duplos ou fundos duplos ali sinalizam a reversão (p. 251).
- A correção costuma ter pelo menos duas pernas e pelo menos 10 barras (p. 145).
- Um terceiro spike, maior, no extremo aumenta a chance de correção em duas pernas (p. 144).
- Quase toda tendência começa com um spike, mesmo que seja uma barra só (p. 144).
- O alvo também pode ser projetado pela altura do spike (p. 250, Q&A).
- Num canal apertado, opere só a favor (p. 251).
- **[Comentador]** Exemplo hipotético de comprar abaixo das mínimas no canal (p. 96).

### Cap. 23: Trending trading range days (p. 97-100; Q&A p. 253-258)
- O opening range tem cerca de 1/3 a 1/2 do range diário médio. Em 1-2 horas vem o rompimento e se forma um novo range (p. 97, 145).
- Regra de Brooks: **se o opening range tem 1/3 a 1/2 do range médio diário, espere um rompimento e mais ou menos a duplicação do range do dia** (p. 145).
- O pullback costuma testar o range anterior. Se não o perder, confirma a tendência (p. 97).
- Opera-se scalp nos dois lados. Não seguir stop sob swing lows; realizar na força, no topo do range (p. 98, 255-256).
- Experientes vendem trend bars fortes na região do measured move, esperando o teste do breakout gap (p. 146).
- Tendência que começa depois da primeira hora deve ser tratada como trending trading range (p. 145).
- Muitos reversal days começam como trending trading range (p. 99, 146).

### Cap. 24: Trend from the open e small pullback trends (p. 101-102; Q&A p. 258-262)
- O extremo do dia (a mínima num bull, a máxima num bear) se forma nas primeiras barras (p. 101-102).
- Opening range abaixo de 25% do range médio diário: possível double bottom ou top. Perto de 50%: trending trading range (p. 101-102).
- Gap grande favorece tendência na direção do gap, com cerca de 60% de viés segundo o resumo (p. 102). Nesses dias, a chance de a primeira barra ser o extremo do dia passa de 50% (p. 261).
- **O tipo mais forte de dia:** opening range pequeno e depois tendência implacável com pullbacks pequenos o dia todo (p. 146).
- Small pullback trend é mais raro que trend from the open, que acontece cerca de 1-2 vezes por semana no ES (p. 101).
- Nessas tendências não se deve colocar stop no breakeven cedo demais. A stop segue os swing lows (p. 147, 260).
- Se os pullbacks passarem a perder higher lows anteriores, trocar para o modo range (p. 147).
- Nas tendências fortes, alguns experientes vendem a mercado ou com limit acima da máxima da barra anterior. Nos pullbacks, outros saem dos longs esperando 3-5 pontos de pullback (p. 146-147).
- Cautela com entradas logo após dados econômicos (p. 261).

### Cap. 25: Reversal day (p. 104-107; Q&A p. 264-268)
- O dia tende numa direção e reverte para a outra antes do fechamento. Normalmente começa como trending trading range (p. 104, 146).
- Uma reversão forte nas últimas horas costuma ter follow-through no dia seguinte e às vezes por vários dias (p. 104, 149).
- É preciso entrar rápido, mesmo que pareça climático, e carregar a maior parte como swing (p. 104, 149).
- Um pullback que começa com spike forte contra a tendência pode ser reversão (p. 104, 149).
- Se você perde em todos os scalps de um lado, o mercado está em tendência do outro (p. 149).
- **[Comentador]** Cita Fama (hipótese de mercado eficiente) contra a ideia de entrar mesmo quando parece esticado (p. 107).

### Cap. 26: Trend resumption day (p. 108-110; Q&A p. 266-273)
- A sequência é tendência forte na primeira hora, range apertado por horas e retomada nas últimas 1-2 horas. A segunda perna costuma ter tamanho parecido com a primeira (p. 108).
- Rompimentos contra a tendência dentro do range viram armadilha. Aparece breakout pullback para quem perdeu a entrada (p. 108).
- Quanto mais apertado o range do meio do dia, maior a chance de ser trend resumption (p. 150).
- As melhores versões aparecem só algumas vezes por mês (p. 150).
- Durante o range, os traders atingem posição máxima dos dois lados. No rompimento, um lado é forçado a sair (p. 109).

### Cap. 27: Stairs, ou broad channel trend (p. 111-112; Q&A p. 273-277)
- É um trending trading range com pelo menos 3 ranges e swings largos, com topos e fundos em tendência (p. 111, 150).
- Opera-se nos dois lados, mas o swing deve ser carregado a favor (p. 150).
- Cada rompimento é seguido de um teste que sobrepõe o swing anterior. Num bear, cada nova mínima tem rali de volta acima do ponto de rompimento (p. 111).
- **Shrinking stairs:** cada rompimento é menor que o anterior, o momentum está acabando e vem correção maior ou reversão. Muitas reversões de três empurrões são stairs que falharam (p. 112, 151).
- Os stairs podem acelerar para uma tendência forte, com measured move pela altura do canal (p. 151, 274-275).
- Iniciantes devem usar stop entries. Experientes usam limit perto das linhas do canal (p. 112).
- Nos stairs, fadear rompimentos com trend bar forte funciona (p. 112).

---

## 2. Regras codificáveis (só OHLC)

Notação: barra i com O, H, L e C; `rng = H-L`; `body = |C-O|`; `ADR` = range médio diário (ex.: 20 dias); `ATR` em barras.

### 2.1 Qualidade da signal bar, para reversão comprada (espelhar na vendida)
- `C > O`, ou pelo menos `C > (H+L)/2` (mínimo, p. 121).
- `O <= C[i-1] + tol` (abre perto ou abaixo do fechamento anterior).
- Sombra inferior `(min(O,C) - L) / rng` entre 0,33 e 0,5.
- Sombra superior pequena, ex.: `(H - max(O,C)) / rng < 0,2`.
- Sobreposição pequena: `overlap(i, i-1) / rng < 0,5`, onde `overlap = min(H,H[i-1]) - max(L,L[i-1])`.
- Bônus: `C > C[i-1]` e `C > H[i-1]`.
- Corpo maior que a mediana dos corpos das últimas N barras.
- Rejeitar se a barra seguinte for doji (`body/rng < 0,25`) ou se ela romper a mínima do sinal antes da máxima (falha da reversal bar).
- **Escala por contexto:** a favor da tendência, aceitar sinais fracos. Contra a tendência, exigir o pacote completo mais quebra prévia de LT (p. 120).

### 2.2 Outside bar
- Definição: `H > H[i-1] && L < L[i-1]`.
- Se estiver dentro de um range (ex.: as últimas 10 barras com sobreposição média acima de 50%, ou ADX baixo), ignorar.
- Se `rng > 2*ATR`: não entrar no rompimento imediato. Esperar a barra seguinte ou usar stop no meio da barra.
- Usar como entry bar válida só se a barra i-1 passou no teste de signal bar (2.1).
- **ioi:** inside, depois outside, depois inside. Operar o rompimento da última inside bar.

### 2.3 Linha de tendência
- Pivôs de swing: uma mínima de swing é `L[k] = min(L[k-n..k+n])`, com n entre 2 e 3. Confirmar com n barras de atraso para evitar lookahead.
- LTA = reta pelas duas últimas mínimas de swing ascendentes. Alternativa: regressão linear das mínimas.
- **Quebra:** fechamento abaixo da LTA projetada, com margem de 0,1 a 0,25 ATR.
- Depois de uma quebra falha, redesenhar a LT usando o ponto da falha como segundo ponto. A nova linha é mais rasa (p. 129).
- Contar o número de redesenhos como medida de enfraquecimento.

### 2.4 Linha de canal e overshoot
- Pegar a LTA, que passa pelas mínimas A e B. A linha de canal é a paralela pela máxima mais alta entre A e B.
- **Overshoot:** `H > linha_canal + k*ATR`, com k entre 0 e 0,3.
- **Reversão por overshoot:** fechamento de volta abaixo da linha de canal em até 1-2 barras, mais uma bear reversal bar ou two-bar reversal. Entrada 1 tick abaixo da mínima do sinal.
- Alvo 1: a LTA, o outro lado do canal (p. 132-133). Alvo 2: atravessar a LTA.
- **Variante bear:** um rompimento abaixo da linha de canal de baixa que volta em até 5 barras (p. 132).
- Cunha, ou três empurrões: três extremos sucessivos, cada um com avanço menor. A reversão vem no terceiro.

### 2.5 Micro canal
- Bull micro canal com N entre 3 e 10 barras: em cada barra, `L[j] >= L[j-1]`, ou seja, nenhuma barra perde a mínima da anterior. Versão estrita: também `H[j] > H[j-1]`.
- Força: N, fração de barras com `C > O`, corpo médio sobre range médio, sombras.
- **Primeira quebra:** a primeira barra com `L < L[i-1]`.
- **Setup de falha da primeira quebra, a favor:** comprar 1 tick acima da máxima dessa barra (ou da seguinte) se isso ocorrer em até 1-3 barras.
- **Contra-setup:** se a compra dispara e em 1-2 barras aparece uma bear reversal bar, forma-se um micro double top e entra-se vendido (p. 134). Só vale depois de micro canal longo ou em contexto de range.
- Micro canal contra a tendência maior (bear micro canal num bull): é flag, comprar o rompimento para cima.

### 2.6 Spike and channel
- **Spike:** ≥ 3 trend bars consecutivas na mesma direção (ou ≥ 2 com corpo > 1,5x a mediana), com sobreposição pequena e deslocamento total ≥ 2 ATR.
- **Pullback:** de 1 a cerca de 20 barras, sem atravessar o início do spike.
- **Canal:** depois do pullback, a regressão das máximas e mínimas tem inclinação a favor, mas menor que a do spike. As barras se sobrepõem mais, por exemplo com sobreposição média acima de 40%.
- **Alvos:**
  - measured move: altura do spike projetada a partir do fim do spike ou do início do canal;
  - fim do canal: terceiro empurrão;
  - **correção: retorno ao início do canal**, ou seja, à mínima do pullback inicial num bull, em pelo menos 2 pernas e pelo menos 10 barras (p. 144-145).
- Gatilho de reversão: quebra da LT do canal, depois um lower high (2ª entrada), entrada vendida, alvo no início do canal.

### 2.7 Detecção de small pullback trend / trend from the open
- No dia (ou sessão), opening range = as primeiras k barras (ex.: a primeira hora). Testar `OR/ADR < 0,25`.
- **SPT bull:**
  - desde a mínima, a correção máxima (drawdown a partir da máxima corrente) fica abaixo de x% do range acumulado, ex.: 25-35%, ou abaixo de 0,5 a 0,75 ADR em média;
  - o preço fica acima da EMA20 em mais de 80% das barras;
  - a mínima do dia ficou nas primeiras barras.
- **Manejo:** sem stop no breakeven cedo. Trailing sob o último swing low confirmado.
- **Saída:** quando um pullback perder um higher low anterior (p. 147).

### 2.8 Trending trading range e duplicação do range
- Se `OR/ADR` estiver entre 0,33 e 0,5, esperar rompimento do OR.
- Alvo: range do dia ≈ 2x OR, ou measured move igual à altura do OR.
- Num dia desses, realizar no alvo em vez de seguir com trailing stop.

### 2.9 Stairs
- Sequência de pelo menos 3 swings ascendentes (HH e HL) em que cada pullback sobrepõe o pico anterior (`L_pullback < H_swing_anterior`).
- **Shrinking stairs:** a extensão de cada novo rompimento, `H_novo - H_anterior`, é decrescente. Ex.: 3 rompimentos com razão abaixo de 0,7. É sinal de reversão.
- Em stairs normais, comprar o pullback que testa o swing high rompido.
- Alternativa: fadear o rompimento com trend bar forte, com alvo no teste do breakout.

### 2.10 Outras regras objetivas citadas
- 4 ou mais trend bars consecutivas, não climáticas (corpo < 2x a mediana), indicam entrar a favor a mercado (p. 128).
- Quebra de canal com retorno: alvo no outro lado do canal (p. 133).
- Tendência que começa depois da primeira hora: tratar como trending trading range e realizar em alvos fixos (p. 145).
- Trend resumption: range do meio do dia apertado (range das últimas N barras < 0,3 ADR após uma 1ª hora com tendência > 0,5 ADR). O rompimento a favor tem alvo numa segunda perna igual à primeira (p. 108).

---

## 3. Hipóteses para testar (diferentes das já testadas)

Já testado e reprovado: H1/H2/L1/L2 na EMA20, primeiro toque na EMA após 20+ barras de gap, falha de rompimento do range de 20 barras, primeiro pullback em tendência forte com score de força, e segunda tentativa no limite do range. O custo é de cerca de 0,8 pip, em H1/M15/M5.

**H-E1: Spike and channel com retorno ao início do canal (fade do fim do canal).**
- Detectar spike (2.6), pullback e canal com pelo menos 3 empurrões ou pelo menos 15 barras.
- Gatilho: quebra da LT do canal por fechamento, depois um lower high (segunda entrada) com signal bar válido (2.1).
- Alvo: a mínima do pullback que iniciou o canal. Stop: acima do extremo do canal.
- Medir: a taxa de chegada ao alvo e o R médio, comparados a uma entrada aleatória depois da quebra da LT.
- Lógica do Brooks: correção de pelo menos 2 pernas e pelo menos 10 barras (p. 144-145).
- Bom para M15/H1, porque o alvo grande dilui o custo.

**H-E2: Reversão após overshoot da linha de canal.**
- Linha de canal paralela à LT (2.4).
- Gatilho: máxima ultrapassa a linha em pelo menos 0,1 ATR e fecha de volta para dentro em até 2 barras, com reversal bar.
- Entrada no rompimento da barra de sinal. Alvo 1 na LT, alvo 2 no measured move.
- Variante: exigir também um terceiro empurrão (cunha).
- Comparar com o mesmo gatilho sem overshoot, para isolar o efeito.

**H-E3: Falha da primeira quebra de micro canal (continuação).**
- Micro canal com N ≥ 5 barras sem perder a mínima anterior (2.5), na direção da EMA50 ou da tendência maior.
- A primeira barra que quebra a mínima vira o setup. Comprar acima da máxima dela em até 3 barras.
- Stop: abaixo da mínima do pullback. Alvo: 1-2R ou novo extremo do micro canal.
- É diferente do H1 na EMA testado antes, porque não exige proximidade da média e o gatilho é estrutural.

**H-E4: Small pullback trend em carry com trailing (não scalp).**
- Ainda na mesma sessão: o extremo da sessão (Londres ou NY) se formou nas primeiras 3-4 barras de M15, e o opening range ficou abaixo de 25% do ADR.
- Na hora H+2, a correção máxima desde o extremo está abaixo de 30% do movimento.
- Entrar a mercado a favor e seguir com trailing sob o swing low confirmado (n=3). Sem alvo e sem breakeven precoce.
- Fechar no fim da sessão ou quando um pullback perder o higher low.
- Hipótese: a cauda direita (dias de tendência) compensa os stops. Medir o payoff e a assimetria, não a taxa de acerto.

**H-E5: Trend from the open com gap ou impulso inicial.**
- Em forex, a "abertura" pode ser o início de Londres (07:00 UTC) ou de NY (12:00-13:30 UTC).
- Se as primeiras 2-3 barras de M15 da sessão formarem um spike (≥ 2 trend bars, deslocamento ≥ 0,3 ADR), entrar no primeiro pullback de 1-3 barras (H1/L1 dentro do spike). Stop no extremo da sessão.
- Variante "gap": abertura de domingo ou segunda com gap ≥ 0,3 ADR, operar na direção do gap.
- Medir: P(o extremo da sessão fica nas primeiras barras) e o R médio até o fim da sessão.

**H-E6: Shrinking stairs como gatilho de reversão.**
- Pelo menos 3 rompimentos sucessivos de swing high, com extensões decrescentes (razão < 0,7 em cada um) (2.9).
- Entrar vendido no rompimento da mínima da barra que falha no último novo extremo. Alvo: o início do último degrau ou a LT do broad channel.
- Comparar com a mesma estrutura em que as extensões crescem.

**Observações para o teste:**
- Todos os conceitos foram pensados no Emini de 5 min, com sessão definida. Em forex, é preciso definir "dia" ou "sessão" e "opening range" por horário.
- Em H-E1, H-E2 e H-E6, use a primeira entrada contra a "segunda entrada" como variável (p. 128, 136).
- Com custo de cerca de 0,8 pip, prefira H1/M15 e alvos ≥ 1 ATR. O M5 tende a ser corroído.
